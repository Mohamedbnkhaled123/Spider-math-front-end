import imageCompression from 'browser-image-compression';

/**
 * Browser-only image compression (Web Worker via `browser-image-compression`),
 * rotation, strict <= 150KB WebP budget enforcement, video-frame capture,
 * and preview-URL cleanup utilities.
 */

export const MAX_COMPRESSED_IMAGE_KB = 150;
export const MAX_COMPRESSED_IMAGE_BYTES = MAX_COMPRESSED_IMAGE_KB * 1024;
export const DEFAULT_IMAGE_COMPRESSION_LIB_URL = '/assets/libs/browser-image-compression.js';

export interface IImageCompressionOptions {
  readonly maxDimensionPx: number;
  readonly maxSizeBytes?: number;
  readonly rotationDeg?: number;
  readonly webpQuality?: number;
  readonly jpegFallbackQuality?: number;
  readonly useWebWorker?: boolean;
  readonly libURL?: string;
}

/**
 * Explicit allowlist of safe raster image MIME types permitted for upload/compression.
 * Excludes vector/active formats such as `image/svg+xml` and non-image MIME types.
 */
export const ALLOWED_RASTER_IMAGE_MIME_TYPES: ReadonlySet<string> = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/gif',
  'image/bmp',
  'image/avif',
  'image/heic',
  'image/heif'
]);

const DISALLOWED_IMAGE_EXTENSION_RE = /\.(?:svgz?|html?|xhtml|xml|js|mjs|cjs|pdf)$/i;
const HEIC_FAMILY_MIME_TYPES: ReadonlySet<string> = new Set(['image/heic', 'image/heif']);
const ACTIVE_MARKUP_SIGNATURE_RE = /^\s*(?:<\?xml\b|<!doctype\b|<svg\b|<html\b|<script\b)/i;
const MIN_FALLBACK_DIMENSION_PX = 160;
const MAX_DIMENSION_REDUCTION_ROUNDS = 6;
const MAX_COMPRESSION_ITERATIONS = 15;

function normalizeMimeType(rawType: string | null | undefined): string {
  return (rawType || '').split(';', 1)[0].trim().toLowerCase();
}

function normalizeRotationDeg(rotationDeg: number | undefined): number {
  const numeric = Number(rotationDeg);
  if (!Number.isFinite(numeric)) return 0;
  return ((Math.round(numeric) % 360) + 360) % 360;
}

function resolveMaxSizeBytes(rawMaxBytes: number | undefined): number {
  return typeof rawMaxBytes === 'number' && Number.isFinite(rawMaxBytes) && rawMaxBytes > 0
    ? Math.floor(rawMaxBytes)
    : MAX_COMPRESSED_IMAGE_BYTES;
}

export function resolveImageCompressionLibUrl(customLibUrl?: string): string {
  const trimmed = (customLibUrl || '').trim();
  if (trimmed) return trimmed;
  if (typeof window !== 'undefined' && window.location?.origin) {
    return `${window.location.origin}${DEFAULT_IMAGE_COMPRESSION_LIB_URL}`;
  }
  return DEFAULT_IMAGE_COMPRESSION_LIB_URL;
}

/**
 * Returns the positive integer KB size of a non-empty binary payload using ceiling
 * rounding so tiny images are >= 1 KB (matching backend `.positive()`) and blobs
 * at or below 150 * 1024 bytes never exceed 150 KB.
 */
export function calculateImageSizeKb(byteSize: number): number {
  if (!Number.isFinite(byteSize) || byteSize <= 0) return 0;
  return Math.max(1, Math.ceil(byteSize / 1024));
}

/**
 * Validates that a candidate image `File` has an allowlisted raster image MIME type
 * and does not carry an SVG or active-document filename extension.
 */
export function isAllowedRasterImageFile(
  file: Pick<File, 'type' | 'name'> | null | undefined
): boolean {
  if (!file) return false;
  const normalizedType = normalizeMimeType(file.type);
  const normalizedName = (file.name || '').trim().toLowerCase();

  if (
    !normalizedType ||
    normalizedType === 'image/svg+xml' ||
    DISALLOWED_IMAGE_EXTENSION_RE.test(normalizedName)
  ) {
    return false;
  }

  return ALLOWED_RASTER_IMAGE_MIME_TYPES.has(normalizedType);
}

function canvasToBlob(canvas: HTMLCanvasElement, mimeType: string, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), mimeType, quality);
  });
}

function releaseCanvas(canvas: HTMLCanvasElement): void {
  canvas.width = 0;
  canvas.height = 0;
}

function normalizeMaxDimensionPx(rawMaxDimension: number): number {
  return Number.isFinite(rawMaxDimension) && rawMaxDimension > 0
    ? Math.max(1, Math.round(rawMaxDimension))
    : 1280;
}

function computeFittedDimensions(
  naturalWidth: number,
  naturalHeight: number,
  maxDimensionPx: number
): { width: number; height: number } {
  const safeMax = normalizeMaxDimensionPx(maxDimensionPx);
  let width = naturalWidth;
  let height = naturalHeight;
  if (width > safeMax || height > safeMax) {
    if (width > height) {
      height = Math.max(1, Math.round((height * safeMax) / width));
      width = safeMax;
    } else {
      width = Math.max(1, Math.round((width * safeMax) / height));
      height = safeMax;
    }
  }
  return { width: Math.max(1, width), height: Math.max(1, height) };
}

function loadImageElement(blob: Blob): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(blob);
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Image element failed to decode blob.'));
    };
    img.src = url;
  });
}

async function handleUndecodableImageError(file: File, maxSizeBytes: number): Promise<Blob> {
  const normalizedType = normalizeMimeType(file.type);
  if (file.size <= 0) {
    throw new Error(`Invalid or empty raster image file: ${normalizedType || 'unknown'}`);
  }
  if (HEIC_FAMILY_MIME_TYPES.has(normalizedType) && typeof file.slice === 'function') {
    let headText: string;
    try {
      headText = await file.slice(0, 256).text();
    } catch {
      throw new Error('Failed to verify HEIC/HEIF image payload.');
    }
    if (ACTIVE_MARKUP_SIGNATURE_RE.test(headText)) {
      throw new Error('Disguised SVG or active markup payload rejected.');
    }
    if (file.size > maxSizeBytes) {
      throw new Error(
        `Image exceeds maximum allowed size of ${Math.round(maxSizeBytes / 1024)}KB after compression.`
      );
    }
    return file;
  }
  throw new Error(`Invalid or undecodable raster image file: ${normalizedType || 'unknown'}`);
}

function replaceExtensionWithImageExt(filename: string, mimeType: string): string {
  const ext = mimeType === 'image/jpeg' ? 'jpg' : 'webp';
  const base = (filename || 'image').replace(/\.[^.]+$/, '');
  return `${base || 'image'}.${ext}`;
}

async function rotateRasterFileOnCanvas(
  file: File,
  maxDimensionPx: number,
  normalizedRot: number
): Promise<File> {
  const img = await loadImageElement(file);
  const { width, height } = computeFittedDimensions(
    img.naturalWidth || img.width,
    img.naturalHeight || img.height,
    maxDimensionPx
  );

  const canvas = document.createElement('canvas');
  const isRotated90or270 = normalizedRot === 90 || normalizedRot === 270;
  canvas.width = isRotated90or270 ? height : width;
  canvas.height = isRotated90or270 ? width : height;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    releaseCanvas(canvas);
    throw new Error('Canvas 2D context unavailable for image rotation.');
  }

  try {
    ctx.translate(canvas.width / 2, canvas.height / 2);
    ctx.rotate((normalizedRot * Math.PI) / 180);
    ctx.drawImage(img, -width / 2, -height / 2, width, height);

    let rotatedBlob = await canvasToBlob(canvas, 'image/webp', 0.92);
    if (!rotatedBlob || rotatedBlob.size === 0 || rotatedBlob.type !== 'image/webp') {
      rotatedBlob = await canvasToBlob(canvas, 'image/jpeg', 0.92);
    }
    if (!rotatedBlob || rotatedBlob.size === 0) {
      throw new Error('Failed to encode rotated image.');
    }
    const outputType = rotatedBlob.type || 'image/webp';
    return new File([rotatedBlob], replaceExtensionWithImageExt(file.name, outputType), {
      type: outputType,
      lastModified: file.lastModified
    });
  } finally {
    releaseCanvas(canvas);
  }
}

async function enforceMaxImageSize(
  sourceBlob: Blob,
  maxDimensionPx: number,
  maxSizeBytes: number,
  webpQuality: number,
  jpegFallbackQuality: number
): Promise<Blob> {
  const img = await loadImageElement(sourceBlob);
  let { width, height } = computeFittedDimensions(
    img.naturalWidth || img.width,
    img.naturalHeight || img.height,
    maxDimensionPx
  );
  const webpQualities = [Math.min(webpQuality, 0.7), 0.55, 0.4, 0.28];
  const jpegQualities = [Math.min(jpegFallbackQuality, 0.72), 0.55, 0.4, 0.28];

  const canvas = document.createElement('canvas');
  try {
    for (let round = 0; round <= MAX_DIMENSION_REDUCTION_ROUNDS; round++) {
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        throw new Error('Canvas 2D context unavailable for image compression.');
      }
      ctx.clearRect(0, 0, width, height);
      ctx.drawImage(img, 0, 0, width, height);

      for (const quality of webpQualities) {
        const blob = await canvasToBlob(canvas, 'image/webp', quality);
        if (blob && blob.type === 'image/webp' && blob.size > 0 && blob.size <= maxSizeBytes) {
          return blob;
        }
      }

      for (const quality of jpegQualities) {
        const jpegBlob = await canvasToBlob(canvas, 'image/jpeg', quality);
        if (jpegBlob && jpegBlob.size > 0 && jpegBlob.size <= maxSizeBytes) {
          return jpegBlob;
        }
      }

      if (Math.max(width, height) <= MIN_FALLBACK_DIMENSION_PX) {
        break;
      }
      width = Math.max(1, Math.round(width * 0.8));
      height = Math.max(1, Math.round(height * 0.8));
    }
  } finally {
    releaseCanvas(canvas);
  }

  throw new Error(
    `Image exceeds maximum allowed size of ${Math.round(maxSizeBytes / 1024)}KB after compression.`
  );
}

/**
 * Compresses and optionally rotates a raster image `File` to WebP using
 * `browser-image-compression` inside a Web Worker (loaded from a self-hosted
 * same-origin script to satisfy strict CSP without external CDN calls),
 * enforcing a strict `<= 150KB` (`150 * 1024` bytes) output budget.
 * Rejects `image/svg+xml`, non-raster MIME types, and undecodable payloads up front.
 */
export async function compressImageFileToWebP(
  file: File,
  options: IImageCompressionOptions
): Promise<Blob> {
  if (!isAllowedRasterImageFile(file)) {
    throw new Error(`Unsupported or non-raster image type: ${file?.type || 'unknown'}`);
  }

  if (file.size <= 0) {
    throw new Error(`Invalid or empty raster image file: ${normalizeMimeType(file.type) || 'unknown'}`);
  }

  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return file;
  }

  const maxDimensionPx = normalizeMaxDimensionPx(options.maxDimensionPx);
  const maxSizeBytes = resolveMaxSizeBytes(options.maxSizeBytes);
  const webpQuality = options.webpQuality ?? 0.8;
  const jpegFallbackQuality = options.jpegFallbackQuality ?? 0.82;
  const normalizedRot = normalizeRotationDeg(options.rotationDeg);

  let sourceFile: File = file;
  if (normalizedRot !== 0) {
    try {
      sourceFile = await rotateRasterFileOnCanvas(file, maxDimensionPx, normalizedRot);
    } catch {
      return handleUndecodableImageError(file, maxSizeBytes);
    }
  }

  let compressed: Blob;
  try {
    compressed = await imageCompression(sourceFile, {
      maxSizeMB: maxSizeBytes / (1024 * 1024),
      maxWidthOrHeight: maxDimensionPx,
      useWebWorker: options.useWebWorker !== false,
      fileType: 'image/webp',
      initialQuality: webpQuality,
      maxIteration: MAX_COMPRESSION_ITERATIONS,
      libURL: resolveImageCompressionLibUrl(options.libURL)
    });
  } catch {
    return handleUndecodableImageError(file, maxSizeBytes);
  }

  if (!compressed || compressed.size === 0) {
    throw new Error('Image compression produced an empty result.');
  }

  if (compressed.size > maxSizeBytes) {
    return enforceMaxImageSize(
      compressed,
      maxDimensionPx,
      maxSizeBytes,
      webpQuality,
      jpegFallbackQuality
    );
  }

  return compressed;
}

/**
 * Captures a JPEG `File` frame from a live `<video>` element.
 */
export function captureVideoFrameToFile(videoEl: HTMLVideoElement): Promise<File | null> {
  return new Promise((resolve) => {
    if (typeof document === 'undefined' || !videoEl || videoEl.videoWidth === 0) {
      resolve(null);
      return;
    }
    const canvas = document.createElement('canvas');
    canvas.width = videoEl.videoWidth;
    canvas.height = videoEl.videoHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      resolve(null);
      return;
    }

    ctx.drawImage(videoEl, 0, 0, canvas.width, canvas.height);
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          resolve(null);
          return;
        }
        resolve(new File([blob], `captured_${Date.now()}.jpg`, { type: 'image/jpeg' }));
      },
      'image/jpeg',
      0.92
    );
  });
}

/**
 * Revokes any `blob:` preview URLs to prevent browser memory leaks.
 */
export function revokeBlobPreviewUrls(items: ReadonlyArray<{ previewUrl?: string }>): void {
  if (typeof URL === 'undefined') return;
  for (const item of items) {
    if (item.previewUrl && item.previewUrl.startsWith('blob:')) {
      URL.revokeObjectURL(item.previewUrl);
    }
  }
}
