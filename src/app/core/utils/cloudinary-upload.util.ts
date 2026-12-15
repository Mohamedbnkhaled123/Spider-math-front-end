import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { optimizeCloudinaryUrl } from './cloudinary-url.util';

export type CloudinaryUploadTarget = 'question' | 'homework';

export interface ICloudinarySignatureData {
  readonly signature: string;
  readonly timestamp: number;
  readonly folder: string;
  readonly apiKey: string;
  readonly cloudName: string;
  readonly uploadUrl: string;
  readonly resourceType?: 'image' | 'raw';
  readonly allowedFormats?: string;
  readonly allowed_formats?: string;
}

export interface ICloudinarySignatureResponse {
  readonly success: boolean;
  readonly data: ICloudinarySignatureData;
}

export interface ISignedCloudinaryUploadOptions {
  readonly blob: Blob;
  readonly filename?: string;
  readonly signatureData: ICloudinarySignatureData;
  readonly http: HttpClient;
  readonly maxWidth?: number;
}

/**
 * Requests a short-lived signed Cloudinary upload payload from the backend.
 */
export async function fetchCloudinaryUploadSignature(
  http: HttpClient,
  target: CloudinaryUploadTarget,
  signatureUrl?: string
): Promise<ICloudinarySignatureData> {
  const resolvedUrl = signatureUrl || `/api/v1/assessments/upload-signature?target=${target}`;
  const response = await firstValueFrom(http.get<ICloudinarySignatureResponse>(resolvedUrl));
  return response.data;
}

/**
 * Uploads a single Blob directly to Cloudinary using a pre-fetched signature.
 * Uses native `fetch` first (to avoid Angular Authorization interceptors) and falls back
 * to `HttpClient` for unit test harnesses or restrictive WebViews.
 */
export async function uploadBlobWithCloudinarySignature(
  options: ISignedCloudinaryUploadOptions
): Promise<string> {
  const { blob, signatureData, http, maxWidth = 960 } = options;
  const filename = options.filename || `upload_${Date.now()}.webp`;

  const formData = new FormData();
  formData.append('file', blob, filename);
  formData.append('api_key', signatureData.apiKey);
  formData.append('timestamp', signatureData.timestamp.toString());
  formData.append('signature', signatureData.signature);
  formData.append('folder', signatureData.folder);
  const allowedFormats = signatureData.allowedFormats || signatureData.allowed_formats;
  if (allowedFormats) {
    formData.append('allowed_formats', allowedFormats);
  }

  try {
    const res = await fetch(signatureData.uploadUrl, {
      method: 'POST',
      body: formData
    });

    if (!res.ok) {
      const errorText = await res.text();
      throw new Error(`Cloudinary upload failed (HTTP ${res.status}): ${errorText}`);
    }

    const result: { secure_url: string } = await res.json();
    return optimizeCloudinaryUrl(result.secure_url, maxWidth);
  } catch (fetchErr) {
    try {
      const httpResult = await firstValueFrom(
        http.post<{ secure_url: string }>(signatureData.uploadUrl, formData)
      );
      return optimizeCloudinaryUrl(httpResult.secure_url, maxWidth);
    } catch {
      throw fetchErr;
    }
  }
}

/**
 * Convenience helper that fetches a signed upload token for `target` and uploads a Blob directly to Cloudinary.
 */
export async function uploadSignedBlobToCloudinary(
  blob: Blob,
  target: CloudinaryUploadTarget,
  http: HttpClient,
  options?: { readonly filename?: string; readonly signatureUrl?: string; readonly maxWidth?: number }
): Promise<string> {
  const signatureData = await fetchCloudinaryUploadSignature(http, target, options?.signatureUrl);
  const defaultMaxW = target === 'question' ? 960 : 1200;
  return uploadBlobWithCloudinarySignature({
    blob,
    filename: options?.filename || `crop_${Date.now()}.webp`,
    signatureData,
    http,
    maxWidth: options?.maxWidth ?? defaultMaxW
  });
}
