import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import {
  CloudinaryUploadTarget,
  ICloudinarySignatureData,
  fetchCloudinaryUploadSignature,
  uploadBlobWithCloudinarySignature,
  uploadSignedBlobToCloudinary
} from '../utils/cloudinary-upload.util';

/**
 * Injectable facade for direct client-to-Cloudinary signed uploads.
 * Keeps `HttpClient` out of upload UI components (`ImageCompressorUploaderComponent`,
 * `ManualImageSlicerModalComponent`, etc.).
 */
@Injectable({ providedIn: 'root' })
export class CloudinaryUploadService {
  private readonly http = inject(HttpClient);

  fetchSignature(
    target: CloudinaryUploadTarget,
    signatureUrl?: string
  ): Promise<ICloudinarySignatureData> {
    return fetchCloudinaryUploadSignature(this.http, target, signatureUrl);
  }

  uploadWithSignature(options: {
    readonly blob: Blob;
    readonly filename?: string;
    readonly signatureData: ICloudinarySignatureData;
    readonly maxWidth?: number;
  }): Promise<string> {
    return uploadBlobWithCloudinarySignature({
      ...options,
      http: this.http
    });
  }

  uploadSignedBlob(
    blob: Blob,
    target: CloudinaryUploadTarget,
    options?: {
      readonly filename?: string;
      readonly signatureUrl?: string;
      readonly maxWidth?: number;
    }
  ): Promise<string> {
    return uploadSignedBlobToCloudinary(blob, target, this.http, options);
  }
}
