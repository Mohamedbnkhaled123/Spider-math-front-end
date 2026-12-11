import { Injectable, inject, PLATFORM_ID } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { spiderMathDb } from './spider-math-db';
import {
  IAiExtractionSessionRecord,
  IAssessmentExtractionSource,
  ICachedFileSession,
  IStagedQuestion,
  IStagedQuestionOriginalSnapshot
} from '@core/models';

/**
 * Persists uploaded extraction files (PDF/image binary ArrayBuffer + Blob), current page,
 * selected range, cloud Cloudinary metadata, and staged extracted questions in IndexedDB +
 * in-memory mirror, strictly isolated per assessmentId.
 */
@Injectable({
  providedIn: 'root'
})
export class AiExtractionSessionService {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly memoryCache = new Map<string, IAiExtractionSessionRecord>();
  private readonly saveSeqByAssessment = new Map<string, number>();

  private cloneOriginalSnapshot(
    snap: IStagedQuestionOriginalSnapshot | undefined,
    stripBlobs = false
  ): IStagedQuestionOriginalSnapshot | undefined {
    if (!snap) return undefined;
    return {
      ...snap,
      options: Array.isArray(snap.options) ? [...snap.options] : ['', '', '', ''],
      acceptedAnswers: Array.isArray(snap.acceptedAnswers) ? [...snap.acceptedAnswers] : undefined,
      box_2d: Array.isArray(snap.box_2d)
        ? ([...snap.box_2d] as [number, number, number, number])
        : undefined,
      localCropBlob: stripBlobs ? null : (snap.localCropBlob ?? null),
      moduleIndex: snap.moduleIndex === 2 ? 2 : 1
    };
  }

  private cloneStagedQuestions(list: IStagedQuestion[] | undefined, stripBlobs = false): IStagedQuestion[] {
    if (!Array.isArray(list)) return [];
    return list.map((q) => ({
      ...q,
      localCropBlob: stripBlobs ? null : q.localCropBlob,
      options: Array.isArray(q.options) ? [...q.options] : ['', '', '', ''],
      acceptedAnswers: Array.isArray(q.acceptedAnswers) ? [...q.acceptedAnswers] : undefined,
      accepted_answers: Array.isArray(q.accepted_answers) ? [...q.accepted_answers] : undefined,
      box_2d: Array.isArray(q.box_2d) ? ([...q.box_2d] as [number, number, number, number]) : undefined,
      moduleIndex: q.moduleIndex === 2 ? 2 : 1,
      ...(q.originalSnapshot
        ? { originalSnapshot: this.cloneOriginalSnapshot(q.originalSnapshot, stripBlobs) }
        : {})
    }));
  }

  private extractArrayBuffer(value: unknown): ArrayBuffer | null {
    if (!value) return null;
    if (value instanceof ArrayBuffer) {
      return value.byteLength > 0 ? value : null;
    }
    if (ArrayBuffer.isView(value) && value.byteLength > 0) {
      const copy = new Uint8Array(value.byteLength);
      copy.set(new Uint8Array(value.buffer, value.byteOffset, value.byteLength));
      return copy.buffer;
    }
    return null;
  }

  private async blobToArrayBuffer(blob: Blob): Promise<ArrayBuffer | null> {
    try {
      if (typeof blob.arrayBuffer === 'function') {
        const buf = await blob.arrayBuffer();
        return buf && buf.byteLength > 0 ? buf : null;
      }
      return await new Promise<ArrayBuffer | null>((resolve) => {
        const reader = new FileReader();
        reader.onload = () => {
          resolve(reader.result instanceof ArrayBuffer && reader.result.byteLength > 0 ? reader.result : null);
        };
        reader.onerror = () => resolve(null);
        reader.readAsArrayBuffer(blob);
      });
    } catch {
      return null;
    }
  }

  private sanitizeRecord(record: IAiExtractionSessionRecord): IAiExtractionSessionRecord {
    const fileType: 'pdf' | 'image' = record.fileType === 'image' ? 'image' : 'pdf';
    const rawBlob = record.fileBlob instanceof Blob && record.fileBlob.size > 0 ? record.fileBlob : null;
    const rawBytes = this.extractArrayBuffer(record.fileBytes);

    return {
      assessmentId: (record.assessmentId || '').trim(),
      fileName: record.fileName || '',
      fileType,
      fileBlob: rawBlob,
      fileBytes: rawBytes,
      fileMimeType:
        record.fileMimeType ||
        rawBlob?.type ||
        (fileType === 'pdf' ? 'application/pdf' : 'image/webp'),
      uploadedImages: Array.isArray(record.uploadedImages)
        ? record.uploadedImages.map((img) => ({
            fileName: img.fileName || '',
            dataUrl: img.dataUrl || '',
            ...(img.remoteUrl ? { remoteUrl: img.remoteUrl } : {}),
            ...(img.publicId ? { publicId: img.publicId } : {})
          }))
        : [],
      pageNumber: Math.max(1, Number(record.pageNumber) || 1),
      totalPages: Math.max(1, Number(record.totalPages) || 1),
      currentDataUrl: record.currentDataUrl || null,
      lastSelectedRange: record.lastSelectedRange
        ? {
            startPage: Math.max(1, Number(record.lastSelectedRange.startPage) || 1),
            endPage: Math.max(1, Number(record.lastSelectedRange.endPage) || 1)
          }
        : undefined,
      pageScopeMode: record.pageScopeMode === 'PAGE_RANGE' ? 'PAGE_RANGE' : 'CURRENT_PAGE',
      extractionMode: record.extractionMode || 'SMART_HYBRID',
      stagedQuestions: this.cloneStagedQuestions(record.stagedQuestions),
      targetModuleIndex: record.targetModuleIndex === 2 ? 2 : 1,
      currentStep: record.currentStep || 'UPLOAD_AND_SELECT',
      remoteFileUrl: record.remoteFileUrl || null,
      remoteFileUrls: Array.isArray(record.remoteFileUrls) ? [...record.remoteFileUrls] : undefined,
      remoteFileNames: Array.isArray(record.remoteFileNames) ? [...record.remoteFileNames] : undefined,
      remotePublicId: record.remotePublicId ?? null,
      remotePublicIds: Array.isArray(record.remotePublicIds) ? [...record.remotePublicIds] : undefined,
      remoteResourceType: record.remoteResourceType,
      remoteUpdatedAt: record.remoteUpdatedAt ?? null,
      updatedAt: record.updatedAt || Date.now()
    };
  }

  private reconstructFile(record: IAiExtractionSessionRecord): File | Blob | null {
    const fallbackType =
      record.fileMimeType || (record.fileType === 'pdf' ? 'application/pdf' : 'image/png');
    const fallbackName =
      record.fileName || (record.fileType === 'pdf' ? 'document.pdf' : 'image.png');

    // Prefer raw ArrayBuffer bytes when available (immune to Safari/Android IndexedDB File serialization issues)
    const bytes = this.extractArrayBuffer(record.fileBytes);
    if (bytes && bytes.byteLength > 0) {
      if (typeof File !== 'undefined') {
        try {
          return new File([bytes], fallbackName, { type: fallbackType });
        } catch {
          return new Blob([bytes], { type: fallbackType });
        }
      }
      return new Blob([bytes], { type: fallbackType });
    }

    const blob = record.fileBlob;
    if (!blob || (blob instanceof Blob && blob.size === 0)) return null;
    if (typeof File !== 'undefined' && blob instanceof File) {
      return blob;
    }
    if (typeof File !== 'undefined' && blob instanceof Blob) {
      try {
        return new File([blob], fallbackName, {
          type: blob.type || fallbackType
        });
      } catch {
        return blob;
      }
    }
    return blob;
  }

  getSessionSync(assessmentId: string): IAiExtractionSessionRecord | null {
    const cleanId = (assessmentId || '').trim();
    if (!cleanId) return null;
    return this.memoryCache.get(cleanId) || null;
  }

  async saveSession(record: IAiExtractionSessionRecord): Promise<void> {
    const cleanId = (record.assessmentId || '').trim();
    if (!cleanId) return;

    const seq = (this.saveSeqByAssessment.get(cleanId) || 0) + 1;
    this.saveSeqByAssessment.set(cleanId, seq);

    const prevCached = this.memoryCache.get(cleanId);
    const clean = this.sanitizeRecord({ ...record, assessmentId: cleanId, updatedAt: Date.now() });

    // Reuse already-materialized ArrayBuffer bytes when saving page/state updates for the exact same file
    let fileBytes = clean.fileBytes || null;
    if (
      !fileBytes &&
      prevCached?.fileBytes &&
      prevCached.fileName === clean.fileName &&
      prevCached.fileType === clean.fileType &&
      (!clean.fileBlob || clean.fileBlob.size === prevCached.fileBytes.byteLength)
    ) {
      fileBytes = prevCached.fileBytes;
    }

    this.memoryCache.set(cleanId, fileBytes ? { ...clean, fileBytes } : clean);

    if (!isPlatformBrowser(this.platformId) || typeof indexedDB === 'undefined') {
      return;
    }

    // Materialize binary bytes into an ArrayBuffer so IndexedDB persists ALL PDF pages reliably
    // across desktop and mobile browsers (Chrome, Safari/iOS, Android WebView).
    if (!fileBytes && clean.fileBlob instanceof Blob && clean.fileBlob.size > 0) {
      fileBytes = await this.blobToArrayBuffer(clean.fileBlob);
      // Abort if a newer saveSession() or deleteSession() superseded this call while reading bytes
      if (this.saveSeqByAssessment.get(cleanId) !== seq) {
        return;
      }
      if (fileBytes) {
        const cachedLatest = this.memoryCache.get(cleanId);
        if (cachedLatest && cachedLatest.updatedAt === clean.updatedAt) {
          this.memoryCache.set(cleanId, { ...cachedLatest, fileBytes });
        }
      }
    }

    if (this.saveSeqByAssessment.get(cleanId) !== seq) {
      return;
    }

    // Store ArrayBuffer bytes (universally cloneable) and omit fragile File/Blob handles in IndexedDB
    const idbPayload: IAiExtractionSessionRecord = {
      ...clean,
      fileBlob: null,
      fileBytes,
      stagedQuestions: this.cloneStagedQuestions(clean.stagedQuestions, true)
    };

    try {
      await spiderMathDb.aiExtractionSessions.put(idbPayload);
    } catch (err) {
      if (this.saveSeqByAssessment.get(cleanId) !== seq) {
        return;
      }
      // Fallback 1: Drop heavy base64 preview strings while keeping full multi-page PDF bytes + remote URLs
      try {
        await spiderMathDb.aiExtractionSessions.put({
          ...idbPayload,
          currentDataUrl: null,
          stagedQuestions: idbPayload.stagedQuestions.map((q) => ({
            ...q,
            pageDataUrl: null,
            localCropPreviewUrl: null,
            ...(q.originalSnapshot
              ? {
                  originalSnapshot: {
                    ...q.originalSnapshot,
                    localCropPreviewUrl: null
                  }
                }
              : {})
          }))
        });
      } catch {
        if (this.saveSeqByAssessment.get(cleanId) !== seq) {
          return;
        }
        // Last-resort quota fallback: keep remote URLs + page position + metadata
        try {
          await spiderMathDb.aiExtractionSessions.put({
            ...idbPayload,
            fileBytes: null,
            fileBlob: null
          });
        } catch {
          console.warn('Failed to persist AI extraction session to IndexedDB:', err);
        }
      }
    }
  }

  async getSession(assessmentId: string): Promise<IAiExtractionSessionRecord | null> {
    const cleanId = (assessmentId || '').trim();
    if (!cleanId) return null;

    const cached = this.memoryCache.get(cleanId);
    if (cached) return cached;

    if (!isPlatformBrowser(this.platformId) || typeof indexedDB === 'undefined') {
      return null;
    }

    try {
      const stored = await spiderMathDb.aiExtractionSessions.get(cleanId);
      if (stored) {
        const clean = this.sanitizeRecord(stored);
        this.memoryCache.set(cleanId, clean);
        return clean;
      }
    } catch (err) {
      console.warn('Failed to load AI extraction session from IndexedDB:', err);
    }
    return null;
  }

  async deleteSession(assessmentId: string): Promise<void> {
    const cleanId = (assessmentId || '').trim();
    if (!cleanId) return;

    this.saveSeqByAssessment.set(cleanId, (this.saveSeqByAssessment.get(cleanId) || 0) + 1);
    this.memoryCache.delete(cleanId);
    if (!isPlatformBrowser(this.platformId) || typeof indexedDB === 'undefined') {
      return;
    }

    try {
      await spiderMathDb.aiExtractionSessions.delete(cleanId);
    } catch (err) {
      console.warn('Failed to delete AI extraction session from IndexedDB:', err);
    }
  }

  clearMemoryCache(): void {
    this.memoryCache.clear();
  }

  toCachedFileSession(record: IAiExtractionSessionRecord): ICachedFileSession {
    return {
      fileName: record.fileName,
      fileType: record.fileType,
      file: this.reconstructFile(record),
      pageNumber: Math.max(1, Number(record.pageNumber) || 1),
      canvas: null,
      dataUrl: record.currentDataUrl || null,
      totalPages: Math.max(1, Number(record.totalPages) || 1),
      lastSelectedRange: record.lastSelectedRange
        ? { ...record.lastSelectedRange }
        : undefined,
      uploadedImages: record.uploadedImages?.length ? [...record.uploadedImages] : undefined,
      pageScopeMode: record.pageScopeMode,
      extractionMode: record.extractionMode,
      stagedQuestions: this.cloneStagedQuestions(record.stagedQuestions),
      targetModuleIndex: record.targetModuleIndex === 2 ? 2 : 1,
      remoteFileUrl: record.remoteFileUrl || null,
      remoteFileUrls: record.remoteFileUrls?.length ? [...record.remoteFileUrls] : undefined,
      remoteFileNames: record.remoteFileNames?.length ? [...record.remoteFileNames] : undefined,
      remotePublicId: record.remotePublicId ?? null,
      remotePublicIds: record.remotePublicIds?.length ? [...record.remotePublicIds] : undefined,
      remoteResourceType: record.remoteResourceType,
      remoteUpdatedAt: record.remoteUpdatedAt ?? null
    };
  }

  fromExtractionSource(source: IAssessmentExtractionSource): ICachedFileSession {
    const fileType: 'pdf' | 'image' = source.fileType === 'image' ? 'image' : 'pdf';
    const remoteFileUrls =
      fileType === 'image'
        ? (source.fileUrls && source.fileUrls.length > 0 ? [...source.fileUrls] : [source.fileUrl])
        : undefined;
    const totalPages = Math.max(
      1,
      Number(source.totalPages) || (remoteFileUrls ? remoteFileUrls.length : 1)
    );
    const pageNumber = Math.max(1, Math.min(totalPages, Number(source.pageNumber) || 1));

    return {
      fileName: source.fileName || (fileType === 'pdf' ? 'document.pdf' : 'image.webp'),
      fileType,
      file: null,
      pageNumber,
      canvas: null,
      dataUrl: null,
      totalPages,
      remoteFileUrl: source.fileUrl,
      remoteFileUrls,
      remoteFileNames: source.fileNames?.length ? [...source.fileNames] : undefined,
      remotePublicId: source.publicId ?? null,
      remotePublicIds: source.publicIds?.length ? [...source.publicIds] : undefined,
      remoteResourceType: source.resourceType || (fileType === 'image' ? 'image' : 'raw'),
      remoteUpdatedAt: source.updatedAt ?? null
    };
  }

  /**
   * Merges a device-local IndexedDB session with the backend cloud extractionSource.
   * Ensures:
   * - Other devices with no local session automatically hydrate from Cloudinary.
   * - Same device that lost its local PDF binary automatically re-hydrates all pages from Cloudinary.
   * - Same device with intact local binary keeps instant 0ms load while picking up newer remote updates.
   */
  mergeLocalAndRemoteSession(
    local: ICachedFileSession | null,
    remote: IAssessmentExtractionSource | null | undefined
  ): ICachedFileSession | null {
    if (!remote || !remote.fileUrl) {
      return local;
    }
    if (!local) {
      return this.fromExtractionSource(remote);
    }

    const remoteSession = this.fromExtractionSource(remote);
    const sameRemoteUrl = Boolean(local.remoteFileUrl && local.remoteFileUrl === remote.fileUrl);
    const hasDistinctRemoteUrls = Boolean(local.remoteFileUrl && local.remoteFileUrl !== remote.fileUrl);
    const sameFileName = Boolean(local.fileName && local.fileName === remote.fileName && local.fileType === remote.fileType);
    const localHasBinary =
      local.fileType === 'pdf'
        ? Boolean(local.file)
        : Boolean(local.canvas || (local.uploadedImages && local.uploadedImages.length > 0));

    const parsedLocalTs = local.remoteUpdatedAt ? Date.parse(local.remoteUpdatedAt) : 0;
    const localTs = Number.isFinite(parsedLocalTs) ? parsedLocalTs : 0;
    const parsedRemoteTs = remote.updatedAt ? Date.parse(remote.updatedAt) : Date.now();
    const remoteTs = Number.isFinite(parsedRemoteTs) ? parsedRemoteTs : Date.now();

    // If another device uploaded a different cloud file (even if it shares the same filename), prefer the remote source
    if (hasDistinctRemoteUrls || (!sameRemoteUrl && !sameFileName)) {
      if (!localHasBinary || remoteTs >= localTs) {
        return {
          ...remoteSession,
          stagedQuestions: local.stagedQuestions
        };
      }
    }

    // Same file: keep instant local binary/canvases if present, enrich with cloud URLs,
    // and pick up newer cross-device page progress when remote timestamp is strictly newer.
    const mergedTotalPages = Math.max(local.totalPages || 1, remoteSession.totalPages || 1);
    const remoteIsStrictlyNewer = Boolean(localTs > 0 && remoteTs > localTs);
    const rawPage = !localHasBinary || remoteIsStrictlyNewer
      ? remoteSession.pageNumber
      : Math.max(1, local.pageNumber || remoteSession.pageNumber);
    const mergedPageNumber = Math.max(1, Math.min(mergedTotalPages, rawPage));

    return {
      ...local,
      fileName: local.fileName || remoteSession.fileName,
      totalPages: mergedTotalPages,
      pageNumber: mergedPageNumber,
      remoteFileUrl: remoteSession.remoteFileUrl,
      remoteFileUrls: remoteSession.remoteFileUrls,
      remoteFileNames: remoteSession.remoteFileNames,
      remotePublicId: remoteSession.remotePublicId,
      remotePublicIds: remoteSession.remotePublicIds,
      remoteResourceType: remoteSession.remoteResourceType,
      remoteUpdatedAt: remoteSession.remoteUpdatedAt
    };
  }
}
