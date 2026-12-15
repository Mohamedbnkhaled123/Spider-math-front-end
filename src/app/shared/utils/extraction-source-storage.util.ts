import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { CloudinarySignatureResponse } from '../components/image-compressor-uploader/image-compressor-uploader.models';

export const MAX_CLOUD_EXTRACTION_PDF_BYTES = 10 * 1024 * 1024; // 10 MB Cloudinary raw upload tier limit

export interface ICloudExtractionUploadResult {
  fileUrl: string;
  publicId: string | null;
  resourceType: 'raw' | 'image';
}

export function isValidMongoObjectId(id: string | null | undefined): boolean {
  return Boolean(id && /^[0-9a-fA-F]{24}$/.test(id.trim()));
}

export function hasPdfMagicHeader(bytes: Uint8Array): boolean {
  if (!bytes || bytes.length < 4) return false;
  const limit = Math.min(bytes.length - 4, 1024);
  for (let i = 0; i <= limit; i++) {
    if (
      bytes[i] === 0x25 && // %
      bytes[i + 1] === 0x50 && // P
      bytes[i + 2] === 0x44 && // D
      bytes[i + 3] === 0x46 // F
    ) {
      return true;
    }
  }
  return false;
}

async function readBlobToArrayBuffer(blob: Blob): Promise<ArrayBuffer> {
  if (typeof blob.arrayBuffer === 'function') {
    try {
      return await blob.arrayBuffer();
    } catch {
      // Fall through to FileReader
    }
  }
  return new Promise<ArrayBuffer>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (reader.result instanceof ArrayBuffer) {
        resolve(reader.result);
      } else {
        reject(new Error('Failed to read blob as ArrayBuffer'));
      }
    };
    reader.onerror = () => reject(reader.error || new Error('FileReader error'));
    reader.readAsArrayBuffer(blob);
  });
}

async function postFormDataToCloudinary(
  uploadUrl: string,
  formData: FormData,
  http: HttpClient
): Promise<{ secure_url: string; public_id?: string }> {
  let receivedHttpError = false;
  try {
    const res = await fetch(uploadUrl, {
      method: 'POST',
      body: formData
    });

    if (!res.ok) {
      receivedHttpError = true;
      const errorText = await res.text();
      throw new Error(`Cloudinary upload failed (HTTP ${res.status}): ${errorText}`);
    }

    return (await res.json()) as { secure_url: string; public_id?: string };
  } catch (fetchErr) {
    if (receivedHttpError) {
      throw fetchErr;
    }
    try {
      return await firstValueFrom(
        http.post<{ secure_url: string; public_id?: string }>(uploadUrl, formData)
      );
    } catch {
      throw fetchErr;
    }
  }
}

/**
 * Uploads a full multi-page PDF directly from the teacher's browser to Cloudinary (/raw/upload)
 * as an opaque binary (.bin) payload so ALL pages are preserved verbatim across devices
 * without storing any binary data in MongoDB and without hitting Cloudinary's free-tier .pdf delivery block.
 */
export async function uploadExtractionPdfToCloudinary(
  file: File | Blob,
  http: HttpClient
): Promise<ICloudExtractionUploadResult> {
  if (!file || file.size === 0) {
    throw new Error('EMPTY_PDF_FILE');
  }
  if (file.size > MAX_CLOUD_EXTRACTION_PDF_BYTES) {
    throw new Error('PDF_EXCEEDS_CLOUD_LIMIT');
  }

  const buffer = await readBlobToArrayBuffer(file);
  if (!buffer || buffer.byteLength === 0) {
    throw new Error('EMPTY_PDF_FILE');
  }

  const sigResponse = await firstValueFrom(
    http.get<CloudinarySignatureResponse>(
      '/api/v1/assessments/upload-signature?target=extraction_pdf'
    )
  );
  const sigData = sigResponse.data;

  // Upload as opaque binary (.bin) to avoid Cloudinary free-tier .pdf delivery restrictions
  const opaqueBlob = new Blob([buffer], { type: 'application/octet-stream' });
  const formData = new FormData();
  formData.append('file', opaqueBlob, `source_${Date.now()}.bin`);
  formData.append('api_key', sigData.apiKey);
  formData.append('timestamp', sigData.timestamp.toString());
  formData.append('signature', sigData.signature);
  formData.append('folder', sigData.folder);
  const allowedFormats = sigData.allowedFormats || sigData.allowed_formats;
  if (allowedFormats) {
    formData.append('allowed_formats', allowedFormats);
  }

  const result = await postFormDataToCloudinary(sigData.uploadUrl, formData, http);
  if (!result?.secure_url) {
    throw new Error('Cloudinary did not return a secure_url for PDF upload');
  }

  return {
    fileUrl: result.secure_url,
    publicId: result.public_id || null,
    resourceType: 'raw'
  };
}

/**
 * Compresses an extraction source image canvas to crisp WebP (<= 450KB, max 1800px)
 * and uploads it directly to Cloudinary (/image/upload) in 'spider-math-extraction-sources/'.
 */
export async function uploadExtractionImageToCloudinary(
  sourceCanvas: HTMLCanvasElement,
  http: HttpClient
): Promise<ICloudExtractionUploadResult> {
  const maxDim = 1800;
  let targetCanvas = sourceCanvas;

  if (sourceCanvas.width > maxDim || sourceCanvas.height > maxDim) {
    const scale = Math.min(maxDim / sourceCanvas.width, maxDim / sourceCanvas.height);
    const scaled = document.createElement('canvas');
    scaled.setAttribute('dir', 'ltr');
    scaled.style.direction = 'ltr';
    scaled.width = Math.max(1, Math.round(sourceCanvas.width * scale));
    scaled.height = Math.max(1, Math.round(sourceCanvas.height * scale));
    const ctx = scaled.getContext('2d');
    if (ctx) {
      (ctx as CanvasRenderingContext2D).direction = 'ltr';
      ctx.drawImage(sourceCanvas, 0, 0, scaled.width, scaled.height);
      targetCanvas = scaled;
    }
  }

  let quality = 0.84;
  let blob: Blob | null = null;
  for (let attempt = 0; attempt < 3; attempt++) {
    blob = await new Promise<Blob | null>((resolve) => {
      targetCanvas.toBlob((b) => resolve(b), 'image/webp', quality);
    });
    if (blob && blob.size <= 450 * 1024) {
      break;
    }
    quality -= 0.14;
  }

  if (!blob) {
    blob = await new Promise<Blob | null>((resolve) => {
      targetCanvas.toBlob((b) => resolve(b), 'image/jpeg', 0.82);
    });
  }

  if (!blob || blob.size === 0) {
    throw new Error('Failed to encode extraction image for cloud upload');
  }

  const sigResponse = await firstValueFrom(
    http.get<CloudinarySignatureResponse>(
      '/api/v1/assessments/upload-signature?target=extraction_image'
    )
  );
  const sigData = sigResponse.data;

  const formData = new FormData();
  formData.append('file', blob, `source_img_${Date.now()}.webp`);
  formData.append('api_key', sigData.apiKey);
  formData.append('timestamp', sigData.timestamp.toString());
  formData.append('signature', sigData.signature);
  formData.append('folder', sigData.folder);
  const allowedFormats = sigData.allowedFormats || sigData.allowed_formats;
  if (allowedFormats) {
    formData.append('allowed_formats', allowedFormats);
  }

  const result = await postFormDataToCloudinary(sigData.uploadUrl, formData, http);
  if (!result?.secure_url) {
    throw new Error('Cloudinary did not return a secure_url for image upload');
  }

  return {
    fileUrl: result.secure_url,
    publicId: result.public_id || null,
    resourceType: 'image'
  };
}

async function fetchPdfBufferFromUrl(url: string): Promise<ArrayBuffer> {
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} fetching remote PDF`);
  }
  const buffer = await res.arrayBuffer();
  if (!buffer || buffer.byteLength === 0) {
    throw new Error('Remote PDF response was empty');
  }
  if (!hasPdfMagicHeader(new Uint8Array(buffer))) {
    throw new Error('Remote response did not contain a valid PDF header');
  }
  return buffer;
}

/**
 * Downloads a saved multi-page PDF from Cloudinary into an in-memory File object.
 * Automatically falls back to a short-lived signed Cloudinary raw download URL if direct CDN delivery is restricted.
 */
export async function downloadRemotePdfFile(
  fileUrl: string,
  fileName: string,
  publicId: string | null | undefined,
  http: HttpClient
): Promise<File> {
  let buffer: ArrayBuffer | null = null;
  let lastErr: unknown = null;

  try {
    buffer = await fetchPdfBufferFromUrl(fileUrl);
  } catch (err) {
    lastErr = err;
  }

  if (!buffer && publicId) {
    try {
      const signedRes = await firstValueFrom(
        http.get<{ success: boolean; data: { downloadUrl: string } }>(
          `/api/v1/assessments/extraction-source-download?publicId=${encodeURIComponent(publicId)}`
        )
      );
      if (signedRes?.data?.downloadUrl) {
        buffer = await fetchPdfBufferFromUrl(signedRes.data.downloadUrl);
      }
    } catch (fallbackErr) {
      lastErr = fallbackErr;
    }
  }

  // Fallback 2: CORS-proof authenticated backend stream if api.cloudinary.com/raw/download rejects browser CORS
  if (!buffer && publicId) {
    try {
      const streamedBuf = await firstValueFrom(
        http.get(
          `/api/v1/assessments/extraction-source-download?publicId=${encodeURIComponent(publicId)}&stream=1`,
          { responseType: 'arraybuffer' }
        )
      );
      if (streamedBuf && streamedBuf.byteLength > 0 && hasPdfMagicHeader(new Uint8Array(streamedBuf))) {
        buffer = streamedBuf;
      }
    } catch (streamErr) {
      lastErr = streamErr;
    }
  }

  if (!buffer) {
    throw lastErr || new Error('Failed to download remote PDF');
  }

  const safeName = (fileName || 'document.pdf').toLowerCase().endsWith('.pdf')
    ? fileName || 'document.pdf'
    : `${fileName || 'document'}.pdf`;

  return new File([buffer], safeName, { type: 'application/pdf' });
}

/**
 * Loads a remote Cloudinary image URL into a clean CORS-safe HTMLCanvasElement + WebP dataUrl
 * so cropping and AI extraction never hit tainted-canvas SecurityErrors.
 */
export async function loadRemoteImageToCanvas(
  imageUrl: string,
  fileName: string
): Promise<{ fileName: string; canvas: HTMLCanvasElement; dataUrl: string }> {
  const drawImgToCanvas = (img: HTMLImageElement) => {
    const canvas = document.createElement('canvas');
    canvas.setAttribute('dir', 'ltr');
    canvas.style.direction = 'ltr';
    canvas.width = img.naturalWidth || img.width || 1;
    canvas.height = img.naturalHeight || img.height || 1;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      (ctx as CanvasRenderingContext2D).direction = 'ltr';
      ctx.drawImage(img, 0, 0);
    }
    return {
      fileName: fileName || 'image.webp',
      canvas,
      dataUrl: canvas.toDataURL('image/webp', 0.85)
    };
  };

  try {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error('Direct CORS image load failed'));
      img.src = imageUrl;
    });
    return drawImgToCanvas(img);
  } catch {
    const res = await fetch(imageUrl);
    if (!res.ok) {
      throw new Error(`HTTP ${res.status} fetching remote image`);
    }
    const blob = await res.blob();
    const objUrl = URL.createObjectURL(blob);
    try {
      const img = new Image();
      await new Promise<void>((resolve, reject) => {
        img.onload = () => resolve();
        img.onerror = () => reject(new Error('Blob image decode failed'));
        img.src = objUrl;
      });
      return drawImgToCanvas(img);
    } finally {
      URL.revokeObjectURL(objUrl);
    }
  }
}
