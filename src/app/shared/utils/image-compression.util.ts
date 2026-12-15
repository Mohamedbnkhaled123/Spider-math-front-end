/**
 * Browser-only image compression, rotation, video-frame capture, and preview-URL cleanup utilities.
 */

export interface IImageCompressionOptions {
  readonly maxDimensionPx: number;
  readonly rotationDeg?: number;
  readonly webpQuality?: number;
  readonly jpegFallbackQuality?: number;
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

function normalizeMimeType(rawType: string | null | undefined): string {
  return (rawType || '').split(';', 1)[0].trim().toLowerCase();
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

/**
 * Downscales and rotates a raster image `File` on an offscreen Canvas and encodes to WebP
 * (falling back to JPEG or the original raster file if canvas/WebP is unavailable).
 * Rejects `image/svg+xml` and all non-raster MIME types up front.
 */
export function compressImageFileToWebP(
  file: File,
  options: IImageCompressionOptions
): Promise<Blob> {
  if (!isAllowedRasterImageFile(file)) {
    return Promise.reject(
      new Error(`Unsupported or non-raster image type: ${file?.type || 'unknown'}`)
    );
  }

  const {
    maxDimensionPx,
    rotationDeg = 0,
    webpQuality = 0.8,
    jpegFallbackQuality = 0.82
  } = options;

  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined' || typeof document === 'undefined') {
      resolve(file);
      return;
    }

    const img = new Image();
    const url = URL.createObjectURL(file);

    img.onload = () => {
      try {
        let width = img.naturalWidth || img.width;
        let height = img.naturalHeight || img.height;

        if (width > maxDimensionPx || height > maxDimensionPx) {
          if (width > height) {
            height = Math.round((height * maxDimensionPx) / width);
            width = maxDimensionPx;
          } else {
            width = Math.round((width * maxDimensionPx) / height);
            height = maxDimensionPx;
          }
        }

        const canvas = document.createElement('canvas');
        const normalizedRot = ((rotationDeg % 360) + 360) % 360;
        const isRotated90or270 = normalizedRot === 90 || normalizedRot === 270;
        canvas.width = isRotated90or270 ? height : width;
        canvas.height = isRotated90or270 ? width : height;

        const ctx = canvas.getContext('2d');
        if (!ctx) {
          URL.revokeObjectURL(url);
          resolve(file);
          return;
        }

        if (normalizedRot !== 0) {
          ctx.translate(canvas.width / 2, canvas.height / 2);
          ctx.rotate((normalizedRot * Math.PI) / 180);
          ctx.drawImage(img, -width / 2, -height / 2, width, height);
        } else {
          ctx.drawImage(img, 0, 0, width, height);
        }

        URL.revokeObjectURL(url);

        canvas.toBlob(
          (blob) => {
            if (blob && blob.size > 0) {
              resolve(blob);
            } else {
              canvas.toBlob(
                (jpegBlob) => resolve(jpegBlob || file),
                'image/jpeg',
                jpegFallbackQuality
              );
            }
          },
          'image/webp',
          webpQuality
        );
      } catch (canvasErr) {
        console.warn('Canvas transform error:', canvasErr);
        URL.revokeObjectURL(url);
        resolve(file);
      }
    };

    img.onerror = () => {
      URL.revokeObjectURL(url);
      const normalizedType = normalizeMimeType(file.type);
      if (HEIC_FAMILY_MIME_TYPES.has(normalizedType) && typeof file.slice === 'function') {
        file
          .slice(0, 256)
          .text()
          .then((headText) => {
            if (ACTIVE_MARKUP_SIGNATURE_RE.test(headText)) {
              reject(new Error('Disguised SVG or active markup payload rejected.'));
              return;
            }
            resolve(file);
          })
          .catch(() => reject(new Error('Failed to verify HEIC/HEIF image payload.')));
        return;
      }
      reject(new Error(`Invalid or undecodable raster image file: ${normalizedType || 'unknown'}`));
    };

    img.src = url;
  });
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
