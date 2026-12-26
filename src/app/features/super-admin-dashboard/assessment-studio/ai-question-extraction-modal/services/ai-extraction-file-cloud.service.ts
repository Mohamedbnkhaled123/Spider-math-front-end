import { Injectable, PLATFORM_ID, inject } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import {
  AiExtractionMode,
  IAiExtractionSessionRecord,
  IAssessmentExtractionSource,
  ICachedFileSession,
  IStagedQuestion,
  PageScopeMode,
  toBackendExtractionSourcePayload
} from '@core/models';
import { AiExtractionSessionService } from '../../../../../core/offline-db/ai-extraction-session.service';
import {
  MAX_CLOUD_EXTRACTION_PDF_BYTES,
  downloadRemotePdfFile,
  isValidMongoObjectId,
  loadRemoteImageToCanvas,
  uploadExtractionImageToCloudinary,
  uploadExtractionPdfToCloudinary
} from '../../../../../shared/utils/extraction-source-storage.util';
import {
  IResolvedExtractionPage,
  resolveExtractionSessionPageImage
} from '../../../../../shared/utils/extraction-page-renderer.util';

export interface RenderedImageEntry {
  fileName: string;
  canvas: HTMLCanvasElement;
  dataUrl: string;
}

export interface DetectedFileKind {
  kind: 'pdf' | 'image' | 'unknown';
  mime?: string;
  ext?: string;
}

export interface PersistedExtractionSnapshot {
  assessmentId: string;
  fileName: string;
  fileType: 'pdf' | 'image' | null;
  uploadedFile: File | null;
  uploadedImages: RenderedImageEntry[];
  pageNumber: number;
  totalPages: number;
  currentDataUrl: string | null;
  rangeStartPage: number;
  rangeEndPage: number;
  pageScopeMode: PageScopeMode;
  extractionMode: AiExtractionMode;
  stagedQuestions: IStagedQuestion[];
  targetModuleIndex: 1 | 2;
  currentStep: 'UPLOAD_AND_SELECT' | 'PREVIEW_AND_PAGE' | 'STAGING_REVIEW';
  remoteFileUrl: string | null;
  remoteFileUrls: string[];
  remoteFileNames: string[];
  remotePublicId: string | null;
  remotePublicIds: string[];
  remoteResourceType: 'raw' | 'image' | undefined;
  remoteUpdatedAt: string | null;
}

@Injectable({ providedIn: 'root' })
export class AiExtractionFileCloudService {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly http = inject(HttpClient);
  private readonly sessionService = inject(AiExtractionSessionService);

  readonly maxCloudPdfBytes = MAX_CLOUD_EXTRACTION_PDF_BYTES;

  get isBrowser(): boolean {
    return isPlatformBrowser(this.platformId);
  }

  isValidAssessmentObjectId(assessmentId: string): boolean {
    return isValidMongoObjectId(assessmentId);
  }

  getSessionSync(assessmentId: string): IAiExtractionSessionRecord | null {
    return this.sessionService.getSessionSync(assessmentId);
  }

  getSession(assessmentId: string): Promise<IAiExtractionSessionRecord | null> {
    return this.sessionService.getSession(assessmentId);
  }

  toCachedFileSession(record: IAiExtractionSessionRecord): ICachedFileSession {
    return this.sessionService.toCachedFileSession(record);
  }

  private getStorageKey(assessmentId: string, fileName: string, fallbackDraftId: string): string {
    const aid = (assessmentId || '').trim() || fallbackDraftId;
    const cleanFile = (fileName || '').replace(/[^a-zA-Z0-9_-]/g, '_');
    return `spider_math_pdf_page_${aid}_${cleanFile}`;
  }

  persistPageToSessionStorage(
    assessmentId: string,
    fileName: string,
    page: number,
    fallbackDraftId: string
  ): void {
    if (!this.isBrowser || !fileName) return;
    try {
      const key = this.getStorageKey(assessmentId, fileName, fallbackDraftId);
      sessionStorage.setItem(
        key,
        JSON.stringify({
          assessmentId: (assessmentId || '').trim() || fallbackDraftId,
          fileName,
          lastPage: page,
          updatedAt: Date.now()
        })
      );
    } catch {
      // Ignore storage write errors
    }
  }

  getStoredPageFromSessionStorage(
    assessmentId: string,
    fileName: string,
    fallbackDraftId: string
  ): number | null {
    if (!this.isBrowser || !fileName) return null;
    try {
      const key = this.getStorageKey(assessmentId, fileName, fallbackDraftId);
      const raw = sessionStorage.getItem(key);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed.lastPage === 'number' && parsed.lastPage >= 1) {
        return parsed.lastPage;
      }
    } catch {
      // Ignore storage read errors
    }
    return null;
  }

  cloneStagedQuestions(questions: IStagedQuestion[]): IStagedQuestion[] {
    return questions.map((q) => ({
      ...q,
      options: Array.isArray(q.options) ? [...q.options] : ['', '', '', ''],
      acceptedAnswers: Array.isArray(q.acceptedAnswers) ? [...q.acceptedAnswers] : undefined,
      accepted_answers: Array.isArray(q.accepted_answers) ? [...q.accepted_answers] : undefined,
      box_2d: Array.isArray(q.box_2d)
        ? ([...q.box_2d] as [number, number, number, number])
        : undefined,
      ...(q.originalSnapshot
        ? {
            originalSnapshot: {
              ...q.originalSnapshot,
              options: Array.isArray(q.originalSnapshot.options)
                ? [...q.originalSnapshot.options]
                : ['', '', '', ''],
              acceptedAnswers: Array.isArray(q.originalSnapshot.acceptedAnswers)
                ? [...q.originalSnapshot.acceptedAnswers]
                : undefined,
              box_2d: Array.isArray(q.originalSnapshot.box_2d)
                ? ([...q.originalSnapshot.box_2d] as [number, number, number, number])
                : undefined
            }
          }
        : {})
    }));
  }

  saveExtractionState(snapshot: PersistedExtractionSnapshot): void {
    const {
      assessmentId,
      fileName,
      uploadedFile,
      currentDataUrl,
      uploadedImages,
      remoteFileUrl,
      remoteFileUrls,
      stagedQuestions
    } = snapshot;

    if (
      !assessmentId ||
      (!fileName &&
        !uploadedFile &&
        !currentDataUrl &&
        uploadedImages.length === 0 &&
        !remoteFileUrl &&
        remoteFileUrls.length === 0 &&
        stagedQuestions.length === 0)
    ) {
      return;
    }

    void this.sessionService.saveSession({
      assessmentId,
      fileName,
      fileType: snapshot.fileType || 'pdf',
      fileBlob: uploadedFile,
      fileMimeType:
        uploadedFile?.type || (snapshot.fileType === 'image' ? 'image/webp' : 'application/pdf'),
      uploadedImages: uploadedImages.map((img) => ({
        fileName: img.fileName,
        dataUrl: img.dataUrl
      })),
      pageNumber: snapshot.pageNumber,
      totalPages: snapshot.totalPages,
      currentDataUrl,
      lastSelectedRange: {
        startPage: snapshot.rangeStartPage,
        endPage: snapshot.rangeEndPage
      },
      pageScopeMode: snapshot.pageScopeMode,
      extractionMode: snapshot.extractionMode,
      stagedQuestions,
      targetModuleIndex: snapshot.targetModuleIndex,
      currentStep: snapshot.currentStep,
      remoteFileUrl,
      remoteFileUrls: remoteFileUrls.length > 0 ? [...remoteFileUrls] : undefined,
      remoteFileNames:
        snapshot.remoteFileNames.length > 0 ? [...snapshot.remoteFileNames] : undefined,
      remotePublicId: snapshot.remotePublicId,
      remotePublicIds:
        snapshot.remotePublicIds.length > 0 ? [...snapshot.remotePublicIds] : undefined,
      remoteResourceType: snapshot.remoteResourceType,
      remoteUpdatedAt: snapshot.remoteUpdatedAt,
      updatedAt: Date.now()
    });
  }

  patchExtractionSourceToBackend(
    assessmentId: string,
    source: IAssessmentExtractionSource,
    onError?: () => void,
    onSuccess?: (updatedAt: string | null) => void
  ): boolean {
    if (!isValidMongoObjectId(assessmentId) || !source?.fileUrl) return false;
    const payload = toBackendExtractionSourcePayload(source);
    if (!payload) return false;

    this.http
      .patch<{ success: boolean; data: any }>(
        `/api/v1/admin/assessments/${assessmentId}/extraction-source`,
        { extraction_source: payload }
      )
      .subscribe({
        next: (res) => {
          const updatedAt = res?.data?.updatedAt
            ? new Date(res.data.updatedAt).toISOString()
            : null;
          onSuccess?.(updatedAt);
        },
        error: () => {
          onError?.();
        }
      });
    return true;
  }

  async syncCompletedUploadForBackgroundAssessment(
    assessmentId: string,
    fallbackSource: IAssessmentExtractionSource
  ): Promise<IAssessmentExtractionSource> {
    let finalSource = fallbackSource;
    try {
      const existingRecord = await this.sessionService.getSession(assessmentId);
      if (existingRecord) {
        const mergedTotal = Math.max(
          1,
          existingRecord.totalPages || fallbackSource.totalPages || 1
        );
        const mergedPage = Math.max(
          1,
          Math.min(mergedTotal, existingRecord.pageNumber || fallbackSource.pageNumber || 1)
        );
        finalSource = {
          ...fallbackSource,
          fileName: existingRecord.fileName || fallbackSource.fileName,
          pageNumber: mergedPage,
          totalPages: mergedTotal
        };
        await this.sessionService.saveSession({
          ...existingRecord,
          remoteFileUrl: finalSource.fileUrl,
          remoteFileUrls: finalSource.fileUrls,
          remoteFileNames: finalSource.fileNames,
          remotePublicId: finalSource.publicId ?? null,
          remotePublicIds: finalSource.publicIds,
          remoteResourceType: finalSource.resourceType,
          remoteUpdatedAt: finalSource.updatedAt ?? new Date().toISOString()
        });
      }
    } catch {
      // Proceed with fallback metadata patch even if IndexedDB read fails
    }
    return finalSource;
  }

  uploadPdfToCloud(file: File): Promise<{ fileUrl: string; publicId: string | null }> {
    return uploadExtractionPdfToCloudinary(file, this.http);
  }

  uploadImageCanvasToCloud(
    canvas: HTMLCanvasElement
  ): Promise<{ fileUrl: string; publicId: string | null }> {
    return uploadExtractionImageToCloudinary(canvas, this.http);
  }

  downloadRemotePdf(
    primaryUrl: string,
    fileName: string,
    publicId: string | null
  ): Promise<File> {
    return downloadRemotePdfFile(primaryUrl, fileName, publicId, this.http);
  }

  loadRemoteImage(url: string, fileName: string): Promise<RenderedImageEntry> {
    return loadRemoteImageToCanvas(url, fileName);
  }

  resolveExtractionSessionPage(
    session: ICachedFileSession,
    pageNumber: number
  ): Promise<IResolvedExtractionPage> {
    return resolveExtractionSessionPageImage({ session, pageNumber, http: this.http });
  }

  detectFileKindFromBytes(bytes: Uint8Array): DetectedFileKind {
    if (!bytes || bytes.length < 4) {
      return { kind: 'unknown' };
    }

    const scanLimit = Math.min(bytes.length - 4, 1024);
    for (let i = 0; i <= scanLimit; i++) {
      if (
        bytes[i] === 0x25 &&
        bytes[i + 1] === 0x50 &&
        bytes[i + 2] === 0x44 &&
        bytes[i + 3] === 0x46
      ) {
        return { kind: 'pdf', mime: 'application/pdf', ext: '.pdf' };
      }
    }

    if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) {
      return { kind: 'image', mime: 'image/png', ext: '.png' };
    }
    if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
      return { kind: 'image', mime: 'image/jpeg', ext: '.jpg' };
    }
    if (
      bytes.length >= 12 &&
      bytes[0] === 0x52 &&
      bytes[1] === 0x49 &&
      bytes[2] === 0x46 &&
      bytes[3] === 0x46 &&
      bytes[8] === 0x57 &&
      bytes[9] === 0x45 &&
      bytes[10] === 0x42 &&
      bytes[11] === 0x50
    ) {
      return { kind: 'image', mime: 'image/webp', ext: '.webp' };
    }
    if (bytes[0] === 0x42 && bytes[1] === 0x4d) {
      return { kind: 'image', mime: 'image/bmp', ext: '.bmp' };
    }
    if (bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x38) {
      return { kind: 'image', mime: 'image/gif', ext: '.gif' };
    }

    return { kind: 'unknown' };
  }

  private readBlobViaFileReader(blob: Blob): Promise<ArrayBuffer> {
    return new Promise<ArrayBuffer>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        if (reader.result instanceof ArrayBuffer) {
          resolve(reader.result);
        } else {
          reject(new Error('Failed to read file as ArrayBuffer'));
        }
      };
      reader.onerror = () => reject(reader.error || new Error('FileReader error'));
      reader.readAsArrayBuffer(blob);
    });
  }

  private readFileToArrayBuffer(file: Blob): Promise<ArrayBuffer> {
    if (typeof file.arrayBuffer === 'function') {
      return file.arrayBuffer().catch(() => this.readBlobViaFileReader(file));
    }
    return this.readBlobViaFileReader(file);
  }

  /**
   * Immediately materializes selected files (including Android/iOS Google Drive content:// URIs)
   * into in-memory File objects and sniffs magic bytes when cloud providers omit MIME types or extensions.
   */
  async materializeUserFiles(files: File[]): Promise<File[]> {
    const materialized: File[] = [];
    for (const rawFile of files) {
      const buffer = await this.readFileToArrayBuffer(rawFile);
      if (!buffer || buffer.byteLength === 0) {
        throw new Error('EMPTY_CLOUD_FILE');
      }

      const sniffed = this.detectFileKindFromBytes(new Uint8Array(buffer));
      const rawMime = (rawFile.type || '').toLowerCase();
      const isAmbiguousMime =
        !rawMime || rawMime === 'application/octet-stream' || rawMime === 'binary/octet-stream';

      let resolvedMime = rawFile.type;
      let resolvedName = rawFile.name || 'document';

      if (sniffed.kind === 'pdf') {
        resolvedMime = 'application/pdf';
        if (!resolvedName.toLowerCase().endsWith('.pdf')) {
          resolvedName = `${resolvedName}.pdf`;
        }
      } else if (sniffed.kind === 'image') {
        if (isAmbiguousMime && sniffed.mime) {
          resolvedMime = sniffed.mime;
        }
        if (!/\.(png|jpe?g|webp|bmp|gif)$/i.test(resolvedName) && sniffed.ext) {
          resolvedName = `${resolvedName}${sniffed.ext}`;
        }
      }

      materialized.push(
        new File([buffer], resolvedName, {
          type: resolvedMime,
          lastModified: rawFile.lastModified || Date.now()
        })
      );
    }
    return materialized;
  }

  async createCanvasFromDataUrl(dataUrl: string): Promise<HTMLCanvasElement | null> {
    if (!this.isBrowser || !dataUrl || !dataUrl.startsWith('data:image/')) {
      return null;
    }
    try {
      const img = new Image();
      await new Promise<void>((resolve, reject) => {
        img.onload = () => resolve();
        img.onerror = reject;
        img.src = dataUrl;
      });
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
      return canvas;
    } catch {
      return null;
    }
  }

  readBlobAsDataUrl(blob: Blob): Promise<string> {
    return new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
      reader.onerror = () => reject(reader.error || new Error('FileReader error'));
      reader.readAsDataURL(blob);
    });
  }

  async loadImageFileToCanvas(file: File): Promise<RenderedImageEntry> {
    const rawDataUrl = await this.readBlobAsDataUrl(file);

    const img = new Image();
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = reject;
      img.src = rawDataUrl;
    });

    const canvas = document.createElement('canvas');
    canvas.setAttribute('dir', 'ltr');
    canvas.style.direction = 'ltr';
    canvas.width = img.naturalWidth || img.width;
    canvas.height = img.naturalHeight || img.height;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      (ctx as CanvasRenderingContext2D).direction = 'ltr';
      ctx.drawImage(img, 0, 0);
    }

    return {
      fileName: file.name,
      canvas,
      dataUrl: canvas.toDataURL('image/webp', 0.85)
    };
  }
}
