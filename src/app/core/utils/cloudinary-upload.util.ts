import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { optimizeCloudinaryUrl } from './cloudinary-url.util';

export type CloudinaryUploadTarget =
  | 'question'
  | 'homework'
  | 'extraction_pdf'
  | 'extraction_image';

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

export interface ICloudinaryRawUploadResponse {
  readonly secure_url: string;
  readonly public_id?: string;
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
 * Builds the multipart FormData payload required by Cloudinary's signed upload API.
 */
export function buildSignedCloudinaryFormData(
  blob: Blob,
  filename: string,
  signatureData: ICloudinarySignatureData
): FormData {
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
  return formData;
}

/**
 * Posts a signed FormData payload directly to Cloudinary.
 * Uses native `fetch` first (to avoid Angular Authorization interceptors) and falls back
 * to `HttpClient` for unit test harnesses or restrictive WebViews.
 */
export async function postFormDataToCloudinary(
  uploadUrl: string,
  formData: FormData,
  http: HttpClient
): Promise<ICloudinaryRawUploadResponse> {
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

    return (await res.json()) as ICloudinaryRawUploadResponse;
  } catch (fetchErr) {
    if (receivedHttpError) {
      throw fetchErr;
    }
    try {
      return await firstValueFrom(
        http.post<ICloudinaryRawUploadResponse>(uploadUrl, formData)
      );
    } catch {
      throw fetchErr;
    }
  }
}

/**
 * Uploads a single Blob directly to Cloudinary using a pre-fetched signature,
 * returning the raw Cloudinary `{ secure_url, public_id }` payload.
 */
export async function uploadRawBlobWithCloudinarySignature(
  options: Omit<ISignedCloudinaryUploadOptions, 'maxWidth'>
): Promise<ICloudinaryRawUploadResponse> {
  const { blob, signatureData, http } = options;
  const filename = options.filename || `upload_${Date.now()}.webp`;
  const formData = buildSignedCloudinaryFormData(blob, filename, signatureData);
  return postFormDataToCloudinary(signatureData.uploadUrl, formData, http);
}

/**
 * Uploads a single Blob directly to Cloudinary using a pre-fetched signature
 * and returns the delivery-optimized HTTPS URL.
 */
export async function uploadBlobWithCloudinarySignature(
  options: ISignedCloudinaryUploadOptions
): Promise<string> {
  const { maxWidth = 960 } = options;
  const result = await uploadRawBlobWithCloudinarySignature(options);
  return optimizeCloudinaryUrl(result.secure_url, maxWidth);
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
