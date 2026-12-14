import { CropAspectRatio } from './manual-image-slicer-modal.models';

export interface SlicerCanvasBox {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface SlicerCropRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export function convertCanvasToObjectUrl(canvas: HTMLCanvasElement): Promise<string> {
  return new Promise<string>((resolve) => {
    if (typeof canvas.toBlob !== 'function') {
      resolve(canvas.toDataURL('image/png'));
      return;
    }
    canvas.toBlob(
      (blob) => {
        if (blob) {
          resolve(URL.createObjectURL(blob));
        } else {
          resolve(canvas.toDataURL('image/png'));
        }
      },
      'image/png'
    );
  });
}

export function convertBlobToDataUrl(blob: Blob): Promise<string> {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(reader.error || new Error('Failed to read cropped blob'));
    reader.readAsDataURL(blob);
  });
}

export function computeBreathingRoomCanvasBox(
  containerData: { width: number; height: number } | null | undefined,
  canvasData: { naturalWidth: number; naturalHeight: number } | null | undefined,
  fitRatio = 0.88
): SlicerCanvasBox | null {
  if (
    !containerData ||
    !canvasData ||
    !containerData.width ||
    !containerData.height ||
    !canvasData.naturalWidth ||
    !canvasData.naturalHeight
  ) {
    return null;
  }

  const maxWidth = containerData.width * fitRatio;
  const maxHeight = containerData.height * fitRatio;
  const scale = Math.min(maxWidth / canvasData.naturalWidth, maxHeight / canvasData.naturalHeight);
  const width = canvasData.naturalWidth * scale;
  const height = canvasData.naturalHeight * scale;
  const left = (containerData.width - width) / 2;
  const top = (containerData.height - height) / 2;

  return { left, top, width, height };
}

export function computeInitialBox2dRect(
  box: [number, number, number, number],
  naturalWidth: number,
  naturalHeight: number
): SlicerCropRect {
  const [ymin, xmin, ymax, xmax] = box;
  const normYmin = Math.min(ymin, ymax);
  const normYmax = Math.max(ymin, ymax);
  const normXmin = Math.min(xmin, xmax);
  const normXmax = Math.max(xmin, xmax);

  const x = Math.max(0, Math.round((normXmin / 1000) * naturalWidth));
  const y = Math.max(0, Math.round((normYmin / 1000) * naturalHeight));
  const width = Math.max(
    10,
    Math.min(naturalWidth - x, Math.round(((normXmax - normXmin) / 1000) * naturalWidth))
  );
  const height = Math.max(
    10,
    Math.min(naturalHeight - y, Math.round(((normYmax - normYmin) / 1000) * naturalHeight))
  );

  return { x, y, width, height };
}

export function computeClampedCropRect(
  rawData: { x: number; y: number; width: number; height: number; rotate?: number },
  naturalWidth: number,
  naturalHeight: number
): SlicerCropRect | null {
  if (naturalWidth <= 0 || naturalHeight <= 0 || (rawData.rotate || 0) % 360 !== 0) {
    return null;
  }

  const clampedX = Math.max(0, Math.min(naturalWidth - 1, rawData.x));
  const clampedY = Math.max(0, Math.min(naturalHeight - 1, rawData.y));
  const maxW = Math.max(1, naturalWidth - clampedX);
  const maxH = Math.max(1, naturalHeight - clampedY);
  const clampedW = Math.max(1, Math.min(maxW, rawData.width + Math.min(0, rawData.x)));
  const clampedH = Math.max(1, Math.min(maxH, rawData.height + Math.min(0, rawData.y)));

  if (
    clampedX === rawData.x &&
    clampedY === rawData.y &&
    clampedW === rawData.width &&
    clampedH === rawData.height
  ) {
    return null;
  }

  return { x: clampedX, y: clampedY, width: clampedW, height: clampedH };
}

export function computeNormalizedBox2d(
  cropData: { x: number; y: number; width: number; height: number } | null,
  imgData: { naturalWidth: number; naturalHeight: number } | null
): [number, number, number, number] | undefined {
  if (!imgData || imgData.naturalWidth <= 0 || imgData.naturalHeight <= 0 || !cropData) {
    return undefined;
  }
  const ymin = Math.max(0, Math.min(1000, Math.round((cropData.y / imgData.naturalHeight) * 1000)));
  const xmin = Math.max(0, Math.min(1000, Math.round((cropData.x / imgData.naturalWidth) * 1000)));
  const ymax = Math.max(
    0,
    Math.min(1000, Math.round(((cropData.y + cropData.height) / imgData.naturalHeight) * 1000))
  );
  const xmax = Math.max(
    0,
    Math.min(1000, Math.round(((cropData.x + cropData.width) / imgData.naturalWidth) * 1000))
  );
  return [ymin, xmin, ymax, xmax];
}

export function cropFromRawSourceCanvas(
  rawSourceCanvas: HTMLCanvasElement,
  cropData: { x: number; y: number; width: number; height: number; rotate?: number; scaleX?: number; scaleY?: number },
  maxDim = 1600
): HTMLCanvasElement | null {
  if (
    (cropData.rotate || 0) % 360 !== 0 ||
    (cropData.scaleX ?? 1) !== 1 ||
    (cropData.scaleY ?? 1) !== 1 ||
    cropData.width <= 0 ||
    cropData.height <= 0
  ) {
    return null;
  }

  const sx = Math.max(0, Math.min(rawSourceCanvas.width - 1, Math.round(cropData.x)));
  const sy = Math.max(0, Math.min(rawSourceCanvas.height - 1, Math.round(cropData.y)));
  const sw = Math.max(1, Math.min(rawSourceCanvas.width - sx, Math.round(cropData.width)));
  const sh = Math.max(1, Math.min(rawSourceCanvas.height - sy, Math.round(cropData.height)));

  let tw = sw;
  let th = sh;
  if (Math.max(sw, sh) > maxDim) {
    const scale = maxDim / Math.max(sw, sh);
    tw = Math.max(1, Math.round(sw * scale));
    th = Math.max(1, Math.round(sh * scale));
  }

  const offscreen = document.createElement('canvas');
  offscreen.setAttribute('dir', 'ltr');
  offscreen.style.direction = 'ltr';
  offscreen.width = tw;
  offscreen.height = th;
  const offCtx = offscreen.getContext('2d');
  if (!offCtx) return null;

  (offCtx as CanvasRenderingContext2D).direction = 'ltr';
  offCtx.fillStyle = '#ffffff';
  offCtx.fillRect(0, 0, tw, th);
  offCtx.imageSmoothingEnabled = true;
  offCtx.imageSmoothingQuality = 'high';
  offCtx.drawImage(rawSourceCanvas, sx, sy, sw, sh, 0, 0, tw, th);
  return offscreen;
}

export async function compressCroppedCanvasToBlob(croppedCanvas: HTMLCanvasElement): Promise<Blob> {
  // Iterative WebP compression matching box2d-cropper.util.ts (0.85 -> 0.70 -> 0.55, <= 150KB budget)
  let quality = 0.85;
  let blob: Blob | null = null;
  for (let attempt = 0; attempt < 3; attempt++) {
    blob = await new Promise<Blob | null>((resolve) => {
      croppedCanvas.toBlob((b) => resolve(b), 'image/webp', quality);
    });
    if (blob && blob.size <= 150 * 1024) {
      break;
    }
    quality = Number((quality - 0.15).toFixed(2));
  }

  if (!blob) {
    blob = await new Promise<Blob | null>((resolve) => {
      croppedCanvas.toBlob((b) => resolve(b), 'image/jpeg', 0.8);
    });
  }

  if (!blob) {
    throw new Error('Failed to create image blob');
  }
  return blob;
}

export function resolveCropAspectRatioValue(ratio: CropAspectRatio): number {
  switch (ratio) {
    case '16:9':
      return 16 / 9;
    case '4:3':
      return 4 / 3;
    case '1:1':
      return 1;
    case 'FREE':
    default:
      return NaN;
  }
}

export function ensureCropperCssLoaded(): Promise<void> {
  if (typeof document === 'undefined') return Promise.resolve();
  const existing = document.getElementById('spider-cropper-css') as HTMLLinkElement | null;
  if (existing) {
    if (existing.sheet || existing.dataset['settled'] === '1') return Promise.resolve();
    return new Promise<void>((resolve) => {
      const settle = () => {
        clearTimeout(timer);
        existing.dataset['settled'] = '1';
        resolve();
      };
      const timer = setTimeout(settle, 600);
      existing.addEventListener('load', settle, { once: true });
      existing.addEventListener('error', settle, { once: true });
    });
  }

  return new Promise<void>((resolve) => {
    const link = document.createElement('link');
    link.id = 'spider-cropper-css';
    link.rel = 'stylesheet';
    link.href = '/cropper.min.css';
    const settle = () => {
      clearTimeout(timer);
      link.dataset['settled'] = '1';
      resolve();
    };
    const timer = setTimeout(settle, 800);
    link.onload = settle;
    link.onerror = settle;
    document.head.appendChild(link);
  });
}
