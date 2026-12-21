import {
  DEFAULT_IMAGE_COMPRESSION_LIB_URL,
  MAX_COMPRESSED_IMAGE_BYTES,
  MAX_COMPRESSED_IMAGE_KB,
  calculateImageSizeKb,
  compressImageFileToWebP,
  isAllowedRasterImageFile,
  resolveImageCompressionLibUrl
} from './image-compression.util';

async function createNoisyPngFile(width: number, height: number, name = 'noisy.png'): Promise<File> {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('2D context unavailable');

  const imageData = ctx.createImageData(width, height);
  const data = imageData.data;
  // Deterministic PRNG for reproducible high-entropy image payload
  let seed = 1337;
  for (let i = 0; i < data.length; i += 4) {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    data[i] = (seed >>> 24) & 0xff;
    data[i + 1] = (seed >>> 16) & 0xff;
    data[i + 2] = (seed >>> 8) & 0xff;
    data[i + 3] = 255;
  }
  ctx.putImageData(imageData, 0, 0);

  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
  if (!blob) throw new Error('Failed to generate PNG blob');
  return new File([blob], name, { type: 'image/png' });
}

async function readBlobDimensions(blob: Blob): Promise<{ width: number; height: number }> {
  const url = URL.createObjectURL(blob);
  try {
    return await new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve({ width: img.naturalWidth, height: img.naturalHeight });
      img.onerror = () => reject(new Error('Failed to decode compressed blob'));
      img.src = url;
    });
  } finally {
    URL.revokeObjectURL(url);
  }
}

describe('image-compression.util (Web Worker <= 150KB WebP)', () => {
  it('computes ceiling integer KB values cleanly at boundaries', () => {
    expect(calculateImageSizeKb(0)).toBe(0);
    expect(calculateImageSizeKb(-512)).toBe(0);
    expect(calculateImageSizeKb(Number.NaN)).toBe(0);
    expect(calculateImageSizeKb(1)).toBe(1);
    expect(calculateImageSizeKb(400)).toBe(1);
    expect(calculateImageSizeKb(1024)).toBe(1);
    expect(calculateImageSizeKb(1025)).toBe(2);
    expect(calculateImageSizeKb(MAX_COMPRESSED_IMAGE_BYTES)).toBe(MAX_COMPRESSED_IMAGE_KB);
  });

  it('resolves a self-origin worker library URL without third-party CDN hosts', () => {
    const resolved = resolveImageCompressionLibUrl();
    expect(resolved).toBe(`${window.location.origin}${DEFAULT_IMAGE_COMPRESSION_LIB_URL}`);
    expect(resolved).not.toContain('cdn.jsdelivr.net');
    expect(resolveImageCompressionLibUrl('https://example.com/custom.js')).toBe(
      'https://example.com/custom.js'
    );
  });

  it('serves the self-hosted browser-image-compression worker bundle in the test environment', async () => {
    const res = await fetch(DEFAULT_IMAGE_COMPRESSION_LIB_URL);
    expect(res.ok).toBeTrue();
    const text = await res.text();
    expect(text).toContain('imageCompression');
  });

  it('compresses a >1MB high-entropy PNG down to <= 150KB WebP strictly inside Web Worker (zero fallback)', async () => {
    const NativeWorker = window.Worker;
    const workerMessages: Array<{ hasError: boolean; error?: string; hasFile: boolean; fileType?: string }> = [];
    const workerErrors: string[] = [];
    const workerUrls: string[] = [];
    let workerCallCount = 0;

    function TrackingWorker(url: string | URL, opts?: WorkerOptions): Worker {
      workerCallCount += 1;
      workerUrls.push(String(url));
      const worker = opts ? new NativeWorker(url, opts) : new NativeWorker(url);
      worker.addEventListener('message', (event: MessageEvent) => {
        if (event.data && event.data.progress !== undefined) return;
        workerMessages.push({
          hasError: Boolean(event.data?.error),
          error: event.data?.error,
          hasFile: Boolean(event.data?.file),
          fileType: event.data?.file?.type
        });
      });
      worker.addEventListener('error', (event: ErrorEvent) => {
        workerErrors.push(event.message || 'worker error event');
      });
      return worker;
    }

    window.Worker = TrackingWorker as unknown as typeof Worker;
    let result: Blob;
    try {
      const largePng = await createNoisyPngFile(1400, 1000, 'photo.png');
      expect(largePng.size).toBeGreaterThan(1024 * 1024);

      result = await compressImageFileToWebP(largePng, {
        maxDimensionPx: 1280,
        useWebWorker: true
      });
    } finally {
      window.Worker = NativeWorker;
    }

    expect(workerCallCount).toBeGreaterThan(0);
    expect(workerErrors).toEqual([]);
    expect(workerMessages).withContext(`urls=${workerUrls.join(',')} errors=${workerErrors.join(',')}`).not.toEqual([]);
    expect(workerMessages.every((m) => !m.hasError && m.hasFile)).withContext(JSON.stringify(workerMessages)).toBeTrue();
    expect(result.size).toBeGreaterThan(0);
    expect(result.size).toBeLessThanOrEqual(MAX_COMPRESSED_IMAGE_BYTES);
    expect(calculateImageSizeKb(result.size)).toBeGreaterThanOrEqual(1);
    expect(calculateImageSizeKb(result.size)).toBeLessThanOrEqual(MAX_COMPRESSED_IMAGE_KB);
    expect(result.type).toBe('image/webp');

    const dims = await readBlobDimensions(result);
    expect(Math.max(dims.width, dims.height)).toBeLessThanOrEqual(1280);
  });

  it('rejects 0-byte HEIC/PNG files and safely handles non-finite maxDimensionPx', async () => {
    const emptyHeic = new File([], 'empty.heic', { type: 'image/heic' });
    await expectAsync(
      compressImageFileToWebP(emptyHeic, { maxDimensionPx: 1280 })
    ).toBeRejectedWithError(/empty/i);

    const emptyPng = new File([], 'empty.png', { type: 'image/png' });
    await expectAsync(
      compressImageFileToWebP(emptyPng, { maxDimensionPx: 1280 })
    ).toBeRejectedWithError(/empty/i);

    const smallPng = await createNoisyPngFile(200, 100, 'small.png');
    const result = await compressImageFileToWebP(smallPng, { maxDimensionPx: Number.NaN });
    expect(result.size).toBeGreaterThan(0);
    expect(result.size).toBeLessThanOrEqual(MAX_COMPRESSED_IMAGE_BYTES);
    const dims = await readBlobDimensions(result);
    expect(dims.width).toBe(200);
    expect(dims.height).toBe(100);
  });

  it('rejects when an image cannot fit within an impossibly small maxSizeBytes budget', async () => {
    const noisyPng = await createNoisyPngFile(800, 800, 'impossible.png');
    await expectAsync(
      compressImageFileToWebP(noisyPng, {
        maxDimensionPx: 800,
        maxSizeBytes: 100,
        useWebWorker: true
      })
    ).toBeRejectedWithError(/exceeds maximum allowed size/i);
  });

  it('rotates rectangular images by 90/270 degrees (swapping orientation) and stays <= 150KB', async () => {
    const rectPng = await createNoisyPngFile(800, 400, 'rect.png');

    const rotated90 = await compressImageFileToWebP(rectPng, {
      maxDimensionPx: 1280,
      rotationDeg: 90,
      useWebWorker: true
    });
    expect(rotated90.size).toBeLessThanOrEqual(MAX_COMPRESSED_IMAGE_BYTES);
    const dims90 = await readBlobDimensions(rotated90);
    expect(dims90.height).toBeGreaterThan(dims90.width);

    const rotated270 = await compressImageFileToWebP(rectPng, {
      maxDimensionPx: 1280,
      rotationDeg: -90,
      useWebWorker: true
    });
    expect(rotated270.size).toBeLessThanOrEqual(MAX_COMPRESSED_IMAGE_BYTES);
    const dims270 = await readBlobDimensions(rotated270);
    expect(dims270.height).toBeGreaterThan(dims270.width);

    const rotated180 = await compressImageFileToWebP(rectPng, {
      maxDimensionPx: 1280,
      rotationDeg: 180,
      useWebWorker: true
    });
    expect(rotated180.size).toBeLessThanOrEqual(MAX_COMPRESSED_IMAGE_BYTES);
    const dims180 = await readBlobDimensions(rotated180);
    expect(dims180.width).toBeGreaterThan(dims180.height);
  });

  it('enforces oversized HEIC rejection and rejects disguised SVG markup in HEIC/PNG', async () => {
    const oversizedHeic = new File([new Uint8Array(MAX_COMPRESSED_IMAGE_BYTES + 1024)], 'big.heic', {
      type: 'image/heic'
    });
    await expectAsync(
      compressImageFileToWebP(oversizedHeic, { maxDimensionPx: 1280 })
    ).toBeRejectedWithError(/exceeds maximum allowed size/i);

    const disguisedHeic = new File(['<?xml version="1.0"?><svg></svg>'], 'fake.heic', {
      type: 'image/heic'
    });
    await expectAsync(
      compressImageFileToWebP(disguisedHeic, { maxDimensionPx: 1280 })
    ).toBeRejectedWithError(/Disguised SVG or active markup payload rejected/i);

    const svgFile = new File(['<svg/>'], 'bad.svg', { type: 'image/svg+xml' });
    expect(isAllowedRasterImageFile(svgFile)).toBeFalse();
    await expectAsync(
      compressImageFileToWebP(svgFile, { maxDimensionPx: 1280 })
    ).toBeRejectedWithError(/Unsupported or non-raster image type/i);
  });
});
