import { Injectable, computed, inject, signal } from '@angular/core';
import {
  AiExtractionMode,
  IAssessmentExtractionSource,
  ICachedFileSession,
  IStagedQuestion,
  PageScopeMode
} from '@core/models';
import { LangService } from '../../../../../core/seo-theme-i18n/lang.service';
import {
  AiExtractionFileCloudService,
  RenderedImageEntry
} from './ai-extraction-file-cloud.service';

export interface AiExtractionStoreCallbacks {
  getAssessmentId: () => string;
  isMultiModule: () => boolean;
  onSessionChanged: () => void;
  onExtractionSourceUpdated: (source: IAssessmentExtractionSource | null) => void;
  onServerUpdatedAtSynced?: (assessmentId: string, updatedAt: string) => void;
  onMarkForCheck: () => void;
  onPersistState: () => void;
}

@Injectable()
export class AiExtractionWizardStore {
  private readonly langService = inject(LangService);
  readonly fileCloud = inject(AiExtractionFileCloudService);

  readonly fallbackDraftId = 'draft_asm_' + Math.random().toString(36).substring(2, 9);
  readonly maxExtractablePages = 3;

  readonly stagedByAssessment = new Map<string, IStagedQuestion[]>();
  private readonly uploadTokenByAssessment = new Map<string, number>();
  private activeCloudDownloadToken = 0;
  private pageSyncTimer: ReturnType<typeof setTimeout> | null = null;
  lastSyncedPageKey = '';

  private callbacks: AiExtractionStoreCallbacks | null = null;

  // Wizard & File Signals
  readonly targetModuleIndex = signal<1 | 2>(1);
  readonly currentStep = signal<'UPLOAD_AND_SELECT' | 'PREVIEW_AND_PAGE' | 'STAGING_REVIEW'>('UPLOAD_AND_SELECT');
  readonly extractionMode = signal<AiExtractionMode>('SMART_HYBRID');
  readonly uploadedFile = signal<File | null>(null);
  readonly uploadedImages = signal<RenderedImageEntry[]>([]);
  readonly fileType = signal<'pdf' | 'image' | null>(null);
  readonly fileName = signal<string>('');
  readonly isDragging = signal<boolean>(false);

  // Cloud Sync Signals
  readonly remoteFileUrl = signal<string | null>(null);
  readonly remoteFileUrls = signal<string[]>([]);
  readonly remoteFileNames = signal<string[]>([]);
  readonly remotePublicId = signal<string | null>(null);
  readonly remotePublicIds = signal<string[]>([]);
  readonly remoteResourceType = signal<'raw' | 'image' | undefined>(undefined);
  readonly remoteUpdatedAt = signal<string | null>(null);
  readonly isUploadingRemoteFile = signal<boolean>(false);
  readonly isDownloadingRemoteFile = signal<boolean>(false);
  readonly remoteSyncWarning = signal<string | null>(null);
  readonly remoteDownloadError = signal<string | null>(null);

  // Page & Range Signals
  readonly currentPageNumber = signal<number>(1);
  readonly totalPages = signal<number>(1);
  readonly currentDataUrl = signal<string | null>(null);
  currentCanvas: HTMLCanvasElement | null = null;
  readonly pageScopeMode = signal<PageScopeMode>('CURRENT_PAGE');
  readonly rangeStartPage = signal<number>(1);
  readonly rangeEndPage = signal<number>(1);

  // Extraction, Staging & Keyboard Signals
  readonly isProcessing = signal<boolean>(false);
  readonly processingMessage = signal<string>('');
  readonly errorMessage = signal<string | null>(null);
  readonly stagedQuestions = signal<IStagedQuestion[]>([]);
  readonly isInserting = signal<boolean>(false);
  readonly isApiKeyCollapsed = signal<boolean>(true);
  readonly customApiKey = signal<string>('');
  readonly isMathKeyboardOpen = signal<boolean>(false);

  // Computed
  readonly selectedPageCount = computed(() =>
    this.pageScopeMode() === 'CURRENT_PAGE' ? 1 : Math.max(1, this.rangeEndPage() - this.rangeStartPage() + 1)
  );
  readonly minRangeEndPage = computed(() =>
    Math.max(1, Math.min(Math.max(1, this.totalPages()), this.rangeStartPage()))
  );
  readonly maxRangeEndPage = computed(() =>
    Math.min(Math.max(1, this.totalPages()), this.minRangeEndPage() + this.maxExtractablePages - 1)
  );
  readonly isRangeValid = computed(() => {
    if (this.pageScopeMode() === 'CURRENT_PAGE') return true;
    const total = Math.max(1, this.totalPages());
    const start = this.rangeStartPage();
    const end = this.rangeEndPage();
    return start >= 1 && start <= total && end >= start && end <= total && end - start + 1 <= this.maxExtractablePages;
  });
  readonly rangeValidationError = computed(() => {
    if (this.pageScopeMode() === 'CURRENT_PAGE') return null;
    const total = Math.max(1, this.totalPages());
    const start = this.rangeStartPage();
    const end = this.rangeEndPage();
    const isAr = this.langService.isArabic();
    if (start < 1 || start > total || end < start || end > total) {
      return isAr ? `(النطاق من 1 إلى ${total})` : `(Range must be 1 - ${total})`;
    }
    if (end - start + 1 > this.maxExtractablePages) {
      return isAr ? `(أقصى حد ${this.maxExtractablePages} صفحات)` : `(Max ${this.maxExtractablePages} pages)`;
    }
    return null;
  });
  readonly selectedCount = computed(() => this.stagedQuestions().filter((q) => q.checked).length);
  readonly allChecked = computed(() => {
    const list = this.stagedQuestions();
    return list.length > 0 && list.every((q) => q.checked);
  });

  bindCallbacks(cb: AiExtractionStoreCallbacks): void {
    this.callbacks = cb;
  }

  getEffectiveAssessmentId(): string {
    return (this.callbacks?.getAssessmentId() || '').trim() || this.fallbackDraftId;
  }

  canPreviewPage(): boolean {
    return Boolean(
      this.uploadedFile() ||
        this.currentCanvas ||
        this.currentDataUrl() ||
        this.uploadedImages().length > 0 ||
        this.remoteFileUrl() ||
        this.remoteFileUrls().length > 0
    );
  }

  clearPendingPageSync(): void {
    if (this.pageSyncTimer) {
      clearTimeout(this.pageSyncTimer);
      this.pageSyncTimer = null;
    }
  }

  bumpCloudDownloadToken(): void {
    this.activeCloudDownloadToken++;
  }

  nextUploadTokenFor(asmId: string): number {
    const cleanId = (asmId || '').trim() || this.getEffectiveAssessmentId();
    const next = (this.uploadTokenByAssessment.get(cleanId) || 0) + 1;
    this.uploadTokenByAssessment.set(cleanId, next);
    return next;
  }

  resetCloudState(resourceType?: 'raw' | 'image'): void {
    this.remoteFileUrl.set(null);
    this.remoteFileUrls.set([]);
    this.remoteFileNames.set([]);
    this.remotePublicId.set(null);
    this.remotePublicIds.set([]);
    this.remoteResourceType.set(resourceType);
    this.remoteUpdatedAt.set(null);
    this.remoteSyncWarning.set(null);
    this.remoteDownloadError.set(null);
    this.lastSyncedPageKey = '';
  }

  resetFileAndCloudState(): void {
    this.uploadedFile.set(null);
    this.uploadedImages.set([]);
    this.fileType.set(null);
    this.fileName.set('');
    this.currentPageNumber.set(1);
    this.totalPages.set(1);
    this.currentDataUrl.set(null);
    this.currentCanvas = null;
    this.errorMessage.set(null);
    this.isUploadingRemoteFile.set(false);
    this.isDownloadingRemoteFile.set(false);
    this.pageScopeMode.set('CURRENT_PAGE');
    this.rangeStartPage.set(1);
    this.rangeEndPage.set(1);
    this.resetCloudState(undefined);
  }

  buildCurrentExtractionSource(): IAssessmentExtractionSource | null {
    const primaryUrl = this.remoteFileUrl() || this.remoteFileUrls()[0] || '';
    if (!primaryUrl) return null;

    const fType: 'pdf' | 'image' = this.fileType() === 'image' ? 'image' : 'pdf';
    const fUrls = this.remoteFileUrls();
    const total = Math.max(1, this.totalPages(), fType === 'image' ? fUrls.length : 1);
    const page = Math.max(1, Math.min(total, this.currentPageNumber()));

    return {
      fileUrl: primaryUrl,
      ...(fType === 'image' && fUrls.length > 0 ? { fileUrls: [...fUrls] } : {}),
      ...(fType === 'image' && this.remoteFileNames().length > 0
        ? { fileNames: [...this.remoteFileNames()] }
        : {}),
      publicId: this.remotePublicId() ?? (this.remotePublicIds()[0] || null),
      ...(this.remotePublicIds().length > 0 ? { publicIds: [...this.remotePublicIds()] } : {}),
      resourceType: this.remoteResourceType() || (fType === 'image' ? 'image' : 'raw'),
      fileName: this.fileName() || (fType === 'image' ? 'image.webp' : 'document.pdf'),
      fileType: fType,
      pageNumber: page,
      totalPages: total,
      updatedAt: this.remoteUpdatedAt() || new Date().toISOString()
    };
  }

  buildCachedFileSession(): ICachedFileSession {
    return {
      fileName: this.fileName(),
      fileType: this.fileType() || 'pdf',
      file: this.uploadedFile(),
      pageNumber: this.currentPageNumber(),
      canvas: this.currentCanvas,
      dataUrl: this.currentDataUrl(),
      totalPages: this.totalPages(),
      lastSelectedRange: { startPage: this.rangeStartPage(), endPage: this.rangeEndPage() },
      uploadedImages: this.uploadedImages().map((img) => ({ fileName: img.fileName, dataUrl: img.dataUrl })),
      pageScopeMode: this.pageScopeMode(),
      extractionMode: this.extractionMode(),
      stagedQuestions: this.stagedQuestions(),
      targetModuleIndex: this.targetModuleIndex(),
      remoteFileUrl: this.remoteFileUrl(),
      remoteFileUrls: this.remoteFileUrls().length ? [...this.remoteFileUrls()] : undefined,
      remoteFileNames: this.remoteFileNames().length ? [...this.remoteFileNames()] : undefined,
      remotePublicId: this.remotePublicId(),
      remotePublicIds: this.remotePublicIds().length ? [...this.remotePublicIds()] : undefined,
      remoteResourceType: this.remoteResourceType(),
      remoteUpdatedAt: this.remoteUpdatedAt()
    };
  }

  patchExtractionSource(asmId: string, source: IAssessmentExtractionSource): void {
    const syncKey = `${asmId}:${source.fileUrl}:${source.pageNumber}:${source.totalPages}`;
    if (this.lastSyncedPageKey === syncKey) return;
    this.lastSyncedPageKey = syncKey;
    const sent = this.fileCloud.patchExtractionSourceToBackend(
      asmId,
      source,
      () => {
        if (this.lastSyncedPageKey === syncKey) this.lastSyncedPageKey = '';
      },
      (updatedAt) => {
        if (updatedAt) {
          this.callbacks?.onServerUpdatedAtSynced?.(asmId, updatedAt);
        }
      }
    );
    if (!sent && this.lastSyncedPageKey === syncKey) this.lastSyncedPageKey = '';
  }

  scheduleRemotePageSync(): void {
    const asmId = (this.callbacks?.getAssessmentId() || '').trim();
    const source = this.buildCurrentExtractionSource();
    if (!source) return;
    this.callbacks?.onExtractionSourceUpdated(source);
    if (!this.fileCloud.isValidAssessmentObjectId(asmId)) return;
    this.clearPendingPageSync();
    this.pageSyncTimer = setTimeout(() => {
      this.pageSyncTimer = null;
      const latest = this.buildCurrentExtractionSource();
      if (latest && (this.callbacks?.getAssessmentId() || '').trim() === asmId) {
        this.patchExtractionSource(asmId, latest);
      }
    }, 1200);
  }

  flushRemotePageSync(): void {
    this.clearPendingPageSync();
    const asmId = (this.callbacks?.getAssessmentId() || '').trim();
    const source = this.buildCurrentExtractionSource();
    if (source && this.fileCloud.isValidAssessmentObjectId(asmId)) {
      this.callbacks?.onExtractionSourceUpdated(source);
      this.patchExtractionSource(asmId, source);
    }
  }

  restoreCachedSession(session: ICachedFileSession): void {
    this.fileName.set(session.fileName);
    this.fileType.set(session.fileType);
    let pageNum = Math.max(1, Number(session.pageNumber) || 1);
    const storedPage = this.fileCloud.getStoredPageFromSessionStorage(
      this.getEffectiveAssessmentId(),
      session.fileName,
      this.fallbackDraftId
    );
    if (storedPage && storedPage > 1 && pageNum <= 1 && !session.remoteUpdatedAt) {
      pageNum = storedPage;
    }
    if (typeof session.totalPages === 'number' && session.totalPages >= 1) {
      pageNum = Math.max(1, Math.min(session.totalPages, pageNum));
      this.totalPages.set(session.totalPages);
    }
    this.currentPageNumber.set(pageNum);
    this.currentCanvas = session.canvas;
    this.currentDataUrl.set(session.dataUrl);
    if (session.pageScopeMode) this.pageScopeMode.set(session.pageScopeMode);
    if (session.extractionMode) this.extractionMode.set(session.extractionMode);
    if (session.lastSelectedRange) {
      const maxTotal =
        session.totalPages || Math.max(this.totalPages(), session.lastSelectedRange.endPage, session.pageNumber || 1);
      const clampedStart = Math.max(1, Math.min(maxTotal, session.lastSelectedRange.startPage));
      this.rangeStartPage.set(clampedStart);
      this.rangeEndPage.set(
        Math.max(
          clampedStart,
          Math.min(maxTotal, clampedStart + this.maxExtractablePages - 1, session.lastSelectedRange.endPage)
        )
      );
    }

    this.remoteFileUrl.set(session.remoteFileUrl || null);
    this.remoteFileUrls.set(session.remoteFileUrls?.length ? [...session.remoteFileUrls] : []);
    this.remoteFileNames.set(session.remoteFileNames?.length ? [...session.remoteFileNames] : []);
    this.remotePublicId.set(session.remotePublicId ?? null);
    this.remotePublicIds.set(session.remotePublicIds?.length ? [...session.remotePublicIds] : []);
    this.remoteResourceType.set(session.remoteResourceType);
    this.remoteUpdatedAt.set(session.remoteUpdatedAt ?? null);
    this.remoteDownloadError.set(null);

    const primaryRemote = session.remoteFileUrl || session.remoteFileUrls?.[0] || '';
    const rawAsmId = (this.callbacks?.getAssessmentId() || '').trim();
    if (primaryRemote && this.fileCloud.isValidAssessmentObjectId(rawAsmId)) {
      const restoredTotal = Math.max(
        1,
        this.totalPages(),
        session.fileType === 'image' ? session.remoteFileUrls?.length || 1 : 1
      );
      this.lastSyncedPageKey = `${rawAsmId}:${primaryRemote}:${pageNum}:${restoredTotal}`;
    }

    if (session.file instanceof File) {
      this.uploadedFile.set(session.file);
    } else if (session.file instanceof Blob && typeof File !== 'undefined') {
      try {
        this.uploadedFile.set(
          new File([session.file], session.fileName || (session.fileType === 'pdf' ? 'document.pdf' : 'image.png'), {
            type: session.file.type || (session.fileType === 'pdf' ? 'application/pdf' : 'image/png')
          })
        );
      } catch {
        this.uploadedFile.set(null);
      }
    }
  }

  async rebuildOrHydrateSession(session: ICachedFileSession): Promise<void> {
    if (session.fileType === 'image') {
      if (session.uploadedImages?.length) {
        const rebuilt: RenderedImageEntry[] = [];
        for (const entry of session.uploadedImages) {
          const canvas = await this.fileCloud.createCanvasFromDataUrl(entry.dataUrl);
          if (canvas) rebuilt.push({ fileName: entry.fileName, canvas, dataUrl: entry.dataUrl });
        }
        if (rebuilt.length > 0) {
          this.uploadedImages.set(rebuilt);
          const idx = Math.max(0, Math.min(rebuilt.length - 1, this.currentPageNumber() - 1));
          this.currentCanvas = rebuilt[idx].canvas;
          this.currentDataUrl.set(rebuilt[idx].dataUrl);
          this.callbacks?.onSessionChanged();
          this.callbacks?.onMarkForCheck();
        }
      } else if (session.dataUrl && !this.currentCanvas) {
        const canvas = await this.fileCloud.createCanvasFromDataUrl(session.dataUrl);
        if (canvas) {
          this.currentCanvas = canvas;
          this.uploadedImages.set([{ fileName: session.fileName || 'image.png', canvas, dataUrl: session.dataUrl }]);
          this.callbacks?.onSessionChanged();
          this.callbacks?.onMarkForCheck();
        }
      }
      if (
        this.uploadedImages().length === 0 &&
        !this.currentCanvas &&
        Boolean(session.remoteFileUrls?.length || session.remoteFileUrl)
      ) {
        await this.hydrateRemoteExtractionSource(session);
      }
      return;
    }

    if (!this.uploadedFile() && (session.remoteFileUrl || this.remoteFileUrl())) {
      await this.hydrateRemoteExtractionSource(session);
    }
  }

  async syncLocalPdfToCloud(file: File, asmId: string): Promise<void> {
    if (!this.fileCloud.isBrowser || !this.fileCloud.isValidAssessmentObjectId(asmId)) return;
    const token = this.nextUploadTokenFor(asmId);
    const initialFileName = file.name || this.fileName() || 'document.pdf';
    const initialPage = Math.max(1, this.currentPageNumber());
    const initialTotal = Math.max(1, this.totalPages());
    this.remoteSyncWarning.set(null);

    if (file.size > this.fileCloud.maxCloudPdfBytes) {
      this.remoteSyncWarning.set(
        this.langService.isArabic()
          ? 'حجم ملف PDF يتجاوز 10 ميجابايت؛ سيتم حفظه محلياً على هذا الجهاز فقط ولن يتزامن مع الأجهزة الأخرى.'
          : 'PDF exceeds the 10MB cloud sync limit; saved locally on this device only.'
      );
      this.callbacks?.onMarkForCheck();
      return;
    }

    this.isUploadingRemoteFile.set(true);
    this.callbacks?.onMarkForCheck();
    try {
      const uploaded = await this.fileCloud.uploadPdfToCloud(file);
      if (token !== this.uploadTokenByAssessment.get(asmId)) return;
      const nowIso = new Date().toISOString();
      if ((this.callbacks?.getAssessmentId() || '').trim() !== asmId) {
        const finalSrc = await this.fileCloud.syncCompletedUploadForBackgroundAssessment(asmId, {
          fileUrl: uploaded.fileUrl,
          publicId: uploaded.publicId,
          ...(uploaded.publicId ? { publicIds: [uploaded.publicId] } : {}),
          resourceType: 'raw',
          fileName: initialFileName,
          fileType: 'pdf',
          pageNumber: initialPage,
          totalPages: initialTotal,
          updatedAt: nowIso
        });
        this.patchExtractionSource(asmId, finalSrc);
        return;
      }
      this.remoteFileUrl.set(uploaded.fileUrl);
      this.remoteFileUrls.set([]);
      this.remoteFileNames.set([]);
      this.remotePublicId.set(uploaded.publicId);
      this.remotePublicIds.set(uploaded.publicId ? [uploaded.publicId] : []);
      this.remoteResourceType.set('raw');
      this.remoteUpdatedAt.set(nowIso);
      this.remoteSyncWarning.set(null);
      const source = this.buildCurrentExtractionSource();
      if (source) {
        this.callbacks?.onExtractionSourceUpdated(source);
        this.patchExtractionSource(asmId, source);
      }
      this.callbacks?.onSessionChanged();
      this.callbacks?.onPersistState();
    } catch {
      if (token !== this.uploadTokenByAssessment.get(asmId) || (this.callbacks?.getAssessmentId() || '').trim() !== asmId) {
        return;
      }
      this.remoteSyncWarning.set(
        this.langService.isArabic()
          ? 'تعذر رفع ملف PDF للسحابة حالياً؛ تم حفظه على هذا الجهاز ويمكنك استخراج الأسئلة بشكل طبيعي.'
          : 'Cloud sync failed for this PDF; saved locally on this device so you can keep extracting.'
      );
    } finally {
      if (token === this.uploadTokenByAssessment.get(asmId) && (this.callbacks?.getAssessmentId() || '').trim() === asmId) {
        this.isUploadingRemoteFile.set(false);
        this.callbacks?.onMarkForCheck();
      }
    }
  }

  async syncLocalImagesToCloud(items: RenderedImageEntry[], asmId: string): Promise<void> {
    if (!this.fileCloud.isBrowser || !this.fileCloud.isValidAssessmentObjectId(asmId) || items.length === 0) return;
    const token = this.nextUploadTokenFor(asmId);
    const initialDisplayName = this.fileName() || items[0]?.fileName || 'image.webp';
    this.remoteSyncWarning.set(null);
    this.isUploadingRemoteFile.set(true);
    this.callbacks?.onMarkForCheck();

    try {
      const urls: string[] = [];
      const publicIds: string[] = [];
      const names: string[] = [];
      for (const item of items) {
        const uploaded = await this.fileCloud.uploadImageCanvasToCloud(item.canvas);
        if (token !== this.uploadTokenByAssessment.get(asmId)) return;
        urls.push(uploaded.fileUrl);
        if (uploaded.publicId) publicIds.push(uploaded.publicId);
        names.push(item.fileName || 'image.webp');
      }
      const nowIso = new Date().toISOString();
      if ((this.callbacks?.getAssessmentId() || '').trim() !== asmId) {
        const finalSrc = await this.fileCloud.syncCompletedUploadForBackgroundAssessment(asmId, {
          fileUrl: urls[0] || '',
          fileUrls: urls,
          fileNames: names,
          publicId: publicIds[0] || null,
          ...(publicIds.length > 0 ? { publicIds } : {}),
          resourceType: 'image',
          fileName: initialDisplayName,
          fileType: 'image',
          pageNumber: 1,
          totalPages: urls.length,
          updatedAt: nowIso
        });
        this.patchExtractionSource(asmId, finalSrc);
        return;
      }
      this.remoteFileUrl.set(urls[0] || null);
      this.remoteFileUrls.set(urls);
      this.remoteFileNames.set(names);
      this.remotePublicId.set(publicIds[0] || null);
      this.remotePublicIds.set(publicIds);
      this.remoteResourceType.set('image');
      this.remoteUpdatedAt.set(nowIso);
      this.remoteSyncWarning.set(null);
      const source = this.buildCurrentExtractionSource();
      if (source) {
        this.callbacks?.onExtractionSourceUpdated(source);
        this.patchExtractionSource(asmId, source);
      }
      this.callbacks?.onSessionChanged();
      this.callbacks?.onPersistState();
    } catch {
      if (token !== this.uploadTokenByAssessment.get(asmId) || (this.callbacks?.getAssessmentId() || '').trim() !== asmId) {
        return;
      }
      this.remoteSyncWarning.set(
        this.langService.isArabic()
          ? 'تعذر مزامنة الصور مع السحابة حالياً؛ تم حفظها على هذا الجهاز فقط.'
          : 'Cloud sync failed for images; saved locally on this device only.'
      );
    } finally {
      if (token === this.uploadTokenByAssessment.get(asmId) && (this.callbacks?.getAssessmentId() || '').trim() === asmId) {
        this.isUploadingRemoteFile.set(false);
        this.callbacks?.onMarkForCheck();
      }
    }
  }

  async hydrateRemoteExtractionSource(session?: ICachedFileSession | null): Promise<void> {
    if (!this.fileCloud.isBrowser) return;
    const fType = session?.fileType || this.fileType() || 'pdf';
    const primaryUrl = session?.remoteFileUrl || this.remoteFileUrl();
    const urlsList = session?.remoteFileUrls?.length
      ? session.remoteFileUrls
      : this.remoteFileUrls().length
        ? this.remoteFileUrls()
        : primaryUrl
          ? [primaryUrl]
          : [];
    const publicId = session?.remotePublicId ?? this.remotePublicId();
    const fName = session?.fileName || this.fileName() || (fType === 'pdf' ? 'document.pdf' : 'image.webp');
    const effId = this.getEffectiveAssessmentId();

    if ((fType === 'pdf' && !primaryUrl) || (fType === 'image' && urlsList.length === 0)) return;

    const token = ++this.activeCloudDownloadToken;
    this.isDownloadingRemoteFile.set(true);
    this.remoteDownloadError.set(null);
    this.callbacks?.onMarkForCheck();
    try {
      if (fType === 'pdf' && primaryUrl) {
        const downloadedPdf = await this.fileCloud.downloadRemotePdf(primaryUrl, fName, publicId);
        if (token !== this.activeCloudDownloadToken || this.getEffectiveAssessmentId() !== effId) return;
        this.uploadedFile.set(downloadedPdf);
        this.remoteDownloadError.set(null);
        this.callbacks?.onSessionChanged();
        this.callbacks?.onPersistState();
      } else if (fType === 'image') {
        const names = session?.remoteFileNames || this.remoteFileNames();
        const rebuilt: RenderedImageEntry[] = [];
        for (let i = 0; i < urlsList.length; i++) {
          const loaded = await this.fileCloud.loadRemoteImage(urlsList[i], names[i] || `page_${i + 1}.webp`);
          if (token !== this.activeCloudDownloadToken || this.getEffectiveAssessmentId() !== effId) return;
          rebuilt.push(loaded);
        }
        if (rebuilt.length > 0) {
          this.uploadedImages.set(rebuilt);
          this.totalPages.set(rebuilt.length);
          const clampedPage = Math.max(1, Math.min(rebuilt.length, this.currentPageNumber()));
          this.currentPageNumber.set(clampedPage);
          this.currentCanvas = rebuilt[clampedPage - 1].canvas;
          this.currentDataUrl.set(rebuilt[clampedPage - 1].dataUrl);
          this.remoteDownloadError.set(null);
          this.callbacks?.onSessionChanged();
          this.callbacks?.onPersistState();
        }
      }
    } catch {
      if (token !== this.activeCloudDownloadToken) return;
      this.remoteDownloadError.set(
        this.langService.isArabic()
          ? 'تعذر تحميل الملف المحفوظ من السحابة. تحقق من الاتصال ثم اضغط إعادة المحاولة أو ارفع الملف مجدداً.'
          : 'Unable to load the saved file from cloud storage. Check your connection and retry or re-upload.'
      );
    } finally {
      if (token === this.activeCloudDownloadToken) {
        this.isDownloadingRemoteFile.set(false);
        this.callbacks?.onMarkForCheck();
      }
    }
  }
}
