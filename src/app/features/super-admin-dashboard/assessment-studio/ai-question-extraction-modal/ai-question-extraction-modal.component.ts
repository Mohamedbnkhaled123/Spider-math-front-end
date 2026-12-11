import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  OnDestroy,
  effect,
  inject,
  input,
  model,
  output,
  signal,
  untracked,
  viewChild
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { AppIconComponent } from '../../../../shared/components/app-icon/app-icon.component';
import { MathVirtualKeyboardComponent } from '../../../../shared/components/math-virtual-keyboard/math-virtual-keyboard.component';
import {
  IVisualMathEditorTarget,
  stripLatexDelimiters
} from '../../../../shared/components/math-virtual-keyboard/math-virtual-keyboard.models';
import { IVisualAtomEditRequest } from '../../../../shared/components/visual-math-editor/visual-math-editor.component';
import { PdfPageViewerComponent } from '../../../../shared/components/pdf-page-viewer/pdf-page-viewer.component';
import { IPdfPageRenderEvent } from '../../../../shared/components/pdf-page-viewer/pdf-page-viewer.models';
import { ManualImageSlicerModalComponent } from '../../../../shared/components/manual-image-slicer-modal/manual-image-slicer-modal.component';
import { ImageLightboxModalComponent } from '../../../../shared/components/image-lightbox-modal/image-lightbox-modal.component';
import { ISliceResult } from '../../../../shared/components/manual-image-slicer-modal/manual-image-slicer-modal.models';
import { LangService } from '../../../../core/seo-theme-i18n/lang.service';
import { ModalNavigationService } from '../../../../core/services/modal-navigation.service';
import {
  IAdminAssessmentQuestion,
  IAssessmentExtractionSource,
  ICachedFileSession,
  IStagedQuestion,
  PageScopeMode
} from '@core/models';
import { AdminConfirmDialogComponent } from '../../shared/admin-confirm-dialog/admin-confirm-dialog.component';
import { IConfirmationDialogState } from './ai-question-extraction-modal.models';
import { AiExtractionApiService } from './services/ai-extraction-api.service';
import { AiExtractionWizardStore } from './services/ai-extraction-wizard.store';
import { RenderedImageEntry } from './services/ai-extraction-file-cloud.service';
import { AiExtractionUploadStepComponent } from './ai-extraction-upload-step/ai-extraction-upload-step.component';
import { AiExtractionPreviewStepComponent } from './ai-extraction-preview-step/ai-extraction-preview-step.component';
import { AiExtractionStagingReviewComponent } from './ai-extraction-staging-review/ai-extraction-staging-review.component';

@Component({
  selector: 'app-ai-question-extraction-modal',
  standalone: true,
  imports: [
    CommonModule,
    AppIconComponent,
    MathVirtualKeyboardComponent,
    ManualImageSlicerModalComponent,
    ImageLightboxModalComponent,
    AdminConfirmDialogComponent,
    AiExtractionUploadStepComponent,
    AiExtractionPreviewStepComponent,
    AiExtractionStagingReviewComponent
  ],
  providers: [AiExtractionWizardStore],
  templateUrl: './ai-question-extraction-modal.component.html',
  styleUrl: './ai-question-extraction-modal.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class AiQuestionExtractionModalComponent implements OnDestroy {
  readonly stripLatexDelimiters = stripLatexDelimiters;
  private readonly cdr = inject(ChangeDetectorRef);
  readonly langService = inject(LangService);
  readonly modalNav = inject(ModalNavigationService);
  readonly store = inject(AiExtractionWizardStore);
  private readonly extractionApi = inject(AiExtractionApiService);

  readonly isOpen = model<boolean>(false);
  readonly assessmentId = input<string>('');
  readonly curriculum = input<string>('');
  readonly gradeLevel = input<string>('');
  readonly existingSession = input<ICachedFileSession | null>(null);
  readonly isMultiModule = input<boolean>(false);
  readonly defaultModuleIndex = input<1 | 2>(1);

  readonly questionsExtracted = output<IAdminAssessmentQuestion[]>();
  readonly fileSessionCached = output<ICachedFileSession>();
  readonly extractionSourceUpdated = output<IAssessmentExtractionSource | null>();
  readonly manualSlicingRequested = output<ICachedFileSession>();
  readonly cancelled = output<void>();

  // Expose store signals directly to keep full public API compatibility without duplication
  readonly targetModuleIndex = this.store.targetModuleIndex;
  readonly currentStep = this.store.currentStep;
  readonly extractionMode = this.store.extractionMode;
  readonly uploadedFile = this.store.uploadedFile;
  readonly uploadedImages = this.store.uploadedImages;
  readonly fileType = this.store.fileType;
  readonly fileName = this.store.fileName;
  readonly isDragging = this.store.isDragging;
  readonly remoteFileUrl = this.store.remoteFileUrl;
  readonly remoteFileUrls = this.store.remoteFileUrls;
  readonly remoteFileNames = this.store.remoteFileNames;
  readonly remotePublicId = this.store.remotePublicId;
  readonly remotePublicIds = this.store.remotePublicIds;
  readonly remoteResourceType = this.store.remoteResourceType;
  readonly remoteUpdatedAt = this.store.remoteUpdatedAt;
  readonly isUploadingRemoteFile = this.store.isUploadingRemoteFile;
  readonly isDownloadingRemoteFile = this.store.isDownloadingRemoteFile;
  readonly remoteSyncWarning = this.store.remoteSyncWarning;
  readonly remoteDownloadError = this.store.remoteDownloadError;
  readonly currentPageNumber = this.store.currentPageNumber;
  readonly totalPages = this.store.totalPages;
  readonly currentDataUrl = this.store.currentDataUrl;
  readonly maxExtractablePages = this.store.maxExtractablePages;
  readonly pageScopeMode = this.store.pageScopeMode;
  readonly rangeStartPage = this.store.rangeStartPage;
  readonly rangeEndPage = this.store.rangeEndPage;
  readonly selectedPageCount = this.store.selectedPageCount;
  readonly minRangeEndPage = this.store.minRangeEndPage;
  readonly maxRangeEndPage = this.store.maxRangeEndPage;
  readonly isRangeValid = this.store.isRangeValid;
  readonly rangeValidationError = this.store.rangeValidationError;
  readonly isProcessing = this.store.isProcessing;
  readonly processingMessage = this.store.processingMessage;
  readonly errorMessage = this.store.errorMessage;
  readonly stagedQuestions = this.store.stagedQuestions;
  readonly isInserting = this.store.isInserting;
  readonly isApiKeyCollapsed = this.store.isApiKeyCollapsed;
  readonly customApiKey = this.store.customApiKey;
  readonly isMathKeyboardOpen = this.store.isMathKeyboardOpen;
  readonly selectedCount = this.store.selectedCount;
  readonly allChecked = this.store.allChecked;

  get currentCanvas(): HTMLCanvasElement | null {
    return this.store.currentCanvas;
  }
  set currentCanvas(value: HTMLCanvasElement | null) {
    this.store.currentCanvas = value;
  }

  readonly previewStepRef = viewChild(AiExtractionPreviewStepComponent);
  readonly stagingReviewRef = viewChild(AiExtractionStagingReviewComponent);
  readonly mathKeyboardRef = viewChild(MathVirtualKeyboardComponent);
  readonly pdfViewer: () => PdfPageViewerComponent | undefined = () => this.previewStepRef()?.pdfViewer();

  readonly confirmationDialog = signal<IConfirmationDialogState | null>(null);
  readonly isSlicerOpen = signal<boolean>(false);
  readonly activeSlicingQuestion = signal<IStagedQuestion | null>(null);
  readonly slicerInitialBox2d = signal<[number, number, number, number] | null>(null);
  readonly lightboxImageUrl = signal<string | null>(null);
  readonly activeMathKeyboardInput = signal<HTMLInputElement | HTMLTextAreaElement | IVisualMathEditorTarget | null>(null);

  private lastAssessmentId: string | null = null;
  private wasOpen = false;
  private activeHydrationToken = 0;
  private pendingPdfPageNavigation: number | null = null;
  currentCanvasPageNumber: number | null = null;
  private static readonly MAX_CACHED_PAGE_CANVASES = 8;
  private readonly pageCanvasCache = new Map<number, HTMLCanvasElement>();

  constructor() {
    this.store.bindCallbacks({
      getAssessmentId: () => this.assessmentId(),
      isMultiModule: () => this.isMultiModule(),
      onSessionChanged: () => {
        this.syncCanvasPageNumberFromCurrent();
        this.emitFileSession();
      },
      onExtractionSourceUpdated: (source) => this.extractionSourceUpdated.emit(source),
      onMarkForCheck: () => this.cdr.markForCheck(),
      onPersistState: () => this.persistCurrentExtractionState()
    });

    if (this.store.fileCloud.isBrowser) {
      const savedKey = localStorage.getItem('spider_math_gemini_api_key')?.trim() || '';
      if (savedKey) {
        this.customApiKey.set(savedKey);
        this.isApiKeyCollapsed.set(false);
      }
    }

    effect(() => {
      const open = this.isOpen();
      const currentId = this.assessmentId();
      const session = this.existingSession();
      const isMultiMod = this.isMultiModule();
      const defaultMod = this.defaultModuleIndex();
      untracked(() => this.syncOnOpenChange(open, currentId, session, isMultiMod, defaultMod));
    });
  }

  ngOnDestroy(): void {
    this.store.clearPendingPageSync();
    this.clearPageCanvasCache();
    this.modalNav.dismissModalWithoutHistoryBack('ai-question-extraction-modal');
  }

  getEffectiveAssessmentId(): string {
    return this.store.getEffectiveAssessmentId();
  }

  canPreviewPage(): boolean {
    return this.store.canPreviewPage();
  }

  persistPageToSessionStorage(assessmentId: string, fileName: string, page: number): void {
    this.store.fileCloud.persistPageToSessionStorage(assessmentId, fileName, page, this.store.fallbackDraftId);
  }

  getStoredPageFromSessionStorage(assessmentId: string, fileName: string): number | null {
    return this.store.fileCloud.getStoredPageFromSessionStorage(assessmentId, fileName, this.store.fallbackDraftId);
  }

  buildCurrentExtractionSource(): IAssessmentExtractionSource | null {
    return this.store.buildCurrentExtractionSource();
  }

  async hydrateRemoteExtractionSource(session?: ICachedFileSession | null): Promise<void> {
    await this.store.hydrateRemoteExtractionSource(session);
    this.syncCanvasPageNumberFromCurrent();
    if (this.fileType() === 'image') {
      const imgs = this.uploadedImages();
      for (let i = 0; i < imgs.length; i++) {
        if (imgs[i]?.canvas) {
          this.cachePageCanvas(i + 1, imgs[i].canvas);
        }
      }
    }
  }

  retryRemoteDownload(): void {
    void this.hydrateRemoteExtractionSource(null);
  }

  private restoreCachedSession(session: ICachedFileSession): void {
    this.store.restoreCachedSession(session);
    this.syncCanvasPageNumberFromCurrent();
  }

  private syncCanvasPageNumberFromCurrent(): void {
    this.currentCanvasPageNumber = this.currentCanvas ? this.currentPageNumber() : null;
  }

  private cloneCanvas(source: HTMLCanvasElement): HTMLCanvasElement | null {
    if (!source || source.width <= 0 || source.height <= 0 || typeof document === 'undefined') {
      return null;
    }
    const clone = document.createElement('canvas');
    clone.setAttribute('dir', 'ltr');
    clone.style.direction = 'ltr';
    clone.width = source.width;
    clone.height = source.height;
    const ctx = clone.getContext('2d');
    if (!ctx) return null;
    (ctx as CanvasRenderingContext2D).direction = 'ltr';
    ctx.drawImage(source, 0, 0);
    return clone;
  }

  private cachePageCanvas(pageNum: number, source: HTMLCanvasElement, alreadyDetached = false): void {
    if (!source || source.width <= 0 || source.height <= 0) return;
    const entryCanvas = alreadyDetached ? source : this.cloneCanvas(source);
    if (!entryCanvas) return;

    if (this.pageCanvasCache.has(pageNum)) {
      const existing = this.pageCanvasCache.get(pageNum);
      this.pageCanvasCache.delete(pageNum);
      if (existing && existing !== entryCanvas && existing !== this.currentCanvas) {
        existing.width = 0;
        existing.height = 0;
      }
    }
    this.pageCanvasCache.set(pageNum, entryCanvas);

    if (this.pageCanvasCache.size > AiQuestionExtractionModalComponent.MAX_CACHED_PAGE_CANVASES) {
      const referencedPages = new Set<number>();
      for (const q of this.stagedQuestions()) {
        if (typeof q.pageNumber === 'number' && q.pageNumber >= 1) {
          referencedPages.add(q.pageNumber);
        }
      }

      while (this.pageCanvasCache.size > AiQuestionExtractionModalComponent.MAX_CACHED_PAGE_CANVASES) {
        let evictKey: number | undefined;
        for (const key of this.pageCanvasCache.keys()) {
          if (!referencedPages.has(key)) {
            evictKey = key;
            break;
          }
        }
        if (evictKey === undefined) {
          evictKey = this.pageCanvasCache.keys().next().value;
        }
        if (evictKey === undefined) break;
        const evicted = this.pageCanvasCache.get(evictKey);
        this.pageCanvasCache.delete(evictKey);
        if (evicted && evicted !== this.currentCanvas) {
          evicted.width = 0;
          evicted.height = 0;
        }
      }
    }
  }

  private clearPageCanvasCache(): void {
    for (const canvas of this.pageCanvasCache.values()) {
      if (canvas !== this.currentCanvas) {
        canvas.width = 0;
        canvas.height = 0;
      }
    }
    this.pageCanvasCache.clear();
  }

  private syncOnOpenChange(
    open: boolean,
    currentId: string,
    session: ICachedFileSession | null,
    isMultiMod: boolean,
    defaultMod: 1 | 2
  ): void {
    if (!open) {
      this.wasOpen = false;
      return;
    }

    const justOpened = !this.wasOpen;
    this.wasOpen = true;
    this.modalNav.registerModal({
      id: 'ai-question-extraction-modal',
      saveDraft: () => this.saveTransientDraft(),
      close: () => this.close()
    });

    const effId = this.getEffectiveAssessmentId();
    const syncPersisted = this.store.fileCloud.getSessionSync(effId);

    if (justOpened || this.lastAssessmentId !== currentId) {
      this.targetModuleIndex.set(isMultiMod ? (defaultMod === 2 ? 2 : 1) : 1);
    } else if (!isMultiMod) {
      this.targetModuleIndex.set(1);
    }

    if (this.lastAssessmentId !== currentId) {
      this.lastAssessmentId = currentId;
      this.pendingPdfPageNavigation = null;
      this.activeHydrationToken++;
      this.store.bumpCloudDownloadToken();
      this.store.clearPendingPageSync();
      this.store.resetFileAndCloudState();
      this.currentCanvasPageNumber = null;
      this.clearPageCanvasCache();

      const memoryStaged = this.store.stagedByAssessment.get(effId);
      const effectiveSession =
        session || (syncPersisted ? this.store.fileCloud.toCachedFileSession(syncPersisted) : null);
      const restoredStaged =
        memoryStaged?.length
          ? memoryStaged
          : syncPersisted?.stagedQuestions || effectiveSession?.stagedQuestions || [];
      this.stagedQuestions.set(restoredStaged);

      if (effectiveSession) {
        this.restoreCachedSession(effectiveSession);
        this.currentStep.set(
          restoredStaged.length > 0 && syncPersisted?.currentStep !== 'PREVIEW_AND_PAGE'
            ? 'STAGING_REVIEW'
            : 'PREVIEW_AND_PAGE'
        );
        void this.store.rebuildOrHydrateSession(effectiveSession);
      } else {
        this.currentStep.set(restoredStaged.length > 0 ? 'STAGING_REVIEW' : 'UPLOAD_AND_SELECT');
        void this.hydrateFromIndexedDb(effId, this.activeHydrationToken);
      }
      return;
    }

    if (justOpened) {
      this.pendingPdfPageNavigation = null;
      const memoryStaged = this.store.stagedByAssessment.get(effId);
      if (!this.stagedQuestions().length && memoryStaged?.length) this.stagedQuestions.set(memoryStaged);
      const effectiveSession =
        session || (syncPersisted ? this.store.fileCloud.toCachedFileSession(syncPersisted) : null);
      if (!this.stagedQuestions().length && syncPersisted?.stagedQuestions?.length) {
        this.stagedQuestions.set(syncPersisted.stagedQuestions);
      }

      const needsRecovery = Boolean(
        effectiveSession &&
          ((!this.uploadedFile() && !this.currentCanvas && !this.currentDataUrl()) ||
            (effectiveSession.fileType === 'pdf' &&
              !this.uploadedFile() &&
              (effectiveSession.file || effectiveSession.remoteFileUrl)) ||
            (effectiveSession.fileType === 'image' &&
              this.uploadedImages().length === 0 &&
              !this.currentCanvas &&
              (effectiveSession.dataUrl ||
                effectiveSession.uploadedImages?.length ||
                effectiveSession.remoteFileUrl ||
                effectiveSession.remoteFileUrls?.length)))
      );

      if (effectiveSession && needsRecovery) {
        this.restoreCachedSession(effectiveSession);
        void this.store.rebuildOrHydrateSession(effectiveSession);
      } else if (session?.pageNumber) {
        this.currentPageNumber.set(session.pageNumber);
      } else {
        const storedPage = this.getStoredPageFromSessionStorage(effId, this.fileName());
        if (storedPage) this.currentPageNumber.set(storedPage);
      }

      if (this.stagedQuestions().length > 0 && syncPersisted?.currentStep !== 'PREVIEW_AND_PAGE') {
        this.currentStep.set('STAGING_REVIEW');
      } else if (this.canPreviewPage()) {
        this.currentStep.set('PREVIEW_AND_PAGE');
      } else {
        void this.hydrateFromIndexedDb(effId, ++this.activeHydrationToken);
      }
      return;
    }

    if (
      session &&
      !this.canPreviewPage() &&
      this.stagedQuestions().length === 0 &&
      this.currentStep() === 'UPLOAD_AND_SELECT'
    ) {
      this.pendingPdfPageNavigation = null;
      this.restoreCachedSession(session);
      const staged = session.stagedQuestions || [];
      if (staged.length > 0) {
        this.stagedQuestions.set(staged);
        this.currentStep.set('STAGING_REVIEW');
      } else {
        this.currentStep.set('PREVIEW_AND_PAGE');
      }
      void this.store.rebuildOrHydrateSession(session);
    }
  }

  private async hydrateFromIndexedDb(effId: string, token: number): Promise<void> {
    const record = await this.store.fileCloud.getSession(effId);
    if (
      !record ||
      token !== this.activeHydrationToken ||
      this.getEffectiveAssessmentId() !== effId ||
      this.canPreviewPage() ||
      this.stagedQuestions().length > 0 ||
      this.currentStep() !== 'UPLOAD_AND_SELECT'
    ) {
      return;
    }
    const cachedSession = this.store.fileCloud.toCachedFileSession(record);
    const staged = record.stagedQuestions || [];
    if (staged.length > 0) {
      this.store.stagedByAssessment.set(effId, staged);
      this.stagedQuestions.set(staged);
    }
    if (
      cachedSession.file ||
      cachedSession.dataUrl ||
      cachedSession.uploadedImages?.length ||
      cachedSession.remoteFileUrl ||
      cachedSession.remoteFileUrls?.length
    ) {
      this.restoreCachedSession(cachedSession);
      await this.store.rebuildOrHydrateSession(cachedSession);
    }
    if (staged.length > 0) this.currentStep.set('STAGING_REVIEW');
    else if (this.canPreviewPage()) this.currentStep.set('PREVIEW_AND_PAGE');
    if (this.uploadedFile() || this.currentDataUrl() || this.currentCanvas || this.remoteFileUrl()) {
      this.emitFileSession();
    }
    this.cdr.markForCheck();
  }

  persistCurrentExtractionState(): void {
    const aid = this.getEffectiveAssessmentId();
    const stagedCopy = this.store.fileCloud.cloneStagedQuestions(this.stagedQuestions());
    if (aid) this.store.stagedByAssessment.set(aid, stagedCopy);

    this.store.fileCloud.saveExtractionState({
      assessmentId: aid,
      fileName: this.fileName(),
      fileType: this.fileType(),
      uploadedFile: this.uploadedFile(),
      uploadedImages: this.uploadedImages(),
      pageNumber: this.currentPageNumber(),
      totalPages: this.totalPages(),
      currentDataUrl: this.currentDataUrl(),
      rangeStartPage: this.rangeStartPage(),
      rangeEndPage: this.rangeEndPage(),
      pageScopeMode: this.pageScopeMode(),
      extractionMode: this.extractionMode(),
      stagedQuestions: stagedCopy,
      targetModuleIndex: this.targetModuleIndex(),
      currentStep: this.currentStep(),
      remoteFileUrl: this.remoteFileUrl(),
      remoteFileUrls: this.remoteFileUrls(),
      remoteFileNames: this.remoteFileNames(),
      remotePublicId: this.remotePublicId(),
      remotePublicIds: this.remotePublicIds(),
      remoteResourceType: this.remoteResourceType(),
      remoteUpdatedAt: this.remoteUpdatedAt()
    });
  }

  onCustomApiKeyChanged(value: string): void {
    const trimmed = (value || '').trim();
    this.customApiKey.set(trimmed);
    if (this.store.fileCloud.isBrowser) {
      if (trimmed) localStorage.setItem('spider_math_gemini_api_key', trimmed);
      else localStorage.removeItem('spider_math_gemini_api_key');
    }
  }

  setPageScopeMode(mode: PageScopeMode): void {
    this.pageScopeMode.set(mode);
    if (mode === 'PAGE_RANGE') {
      const cur = this.currentPageNumber();
      this.rangeStartPage.set(cur);
      this.rangeEndPage.set(Math.min(Math.max(1, this.totalPages()), cur + 1));
    }
  }

  onStartPageInput(rawVal: any): void {
    const val = parseInt(String(rawVal ?? '').trim(), 10);
    if (!isNaN(val)) this.rangeStartPage.set(val);
  }

  onStartPageChanged(rawVal: any, inputEl?: HTMLInputElement): void {
    const total = Math.max(1, this.totalPages());
    const parsed = parseInt(rawVal, 10);
    const val = isNaN(parsed) ? 1 : Math.max(1, Math.min(total, parsed));
    this.rangeStartPage.set(val);
    if (this.rangeEndPage() < val) this.rangeEndPage.set(val);
    if (inputEl) inputEl.value = String(val);
  }

  onEndPageInput(rawVal: any): void {
    const val = parseInt(String(rawVal ?? '').trim(), 10);
    if (!isNaN(val)) this.rangeEndPage.set(val);
  }

  onEndPageChanged(rawVal: any, inputEl?: HTMLInputElement): void {
    const total = Math.max(1, this.totalPages());
    const parsed = parseInt(rawVal, 10);
    const val = isNaN(parsed)
      ? this.rangeStartPage()
      : Math.max(this.rangeStartPage(), Math.min(total, parsed));
    this.rangeEndPage.set(val);
    if (inputEl) inputEl.value = String(val);
  }

  onPdfPageChanged(page: number): void {
    this.pendingPdfPageNavigation = page;
    this.currentPageNumber.set(page);
    // Invalidate previous page snapshot immediately so Extract/Crop buttons cannot
    // operate on the prior page while the newly selected page is rendering or encoding.
    this.currentDataUrl.set(null);
    this.currentCanvas = null;
    this.currentCanvasPageNumber = null;
    this.persistPageToSessionStorage(this.getEffectiveAssessmentId(), this.fileName(), page);
    this.store.scheduleRemotePageSync();
  }

  onDragOver(event: DragEvent): void {
    event.preventDefault();
    event.stopPropagation();
    this.isDragging.set(true);
  }

  onDragLeave(event: DragEvent): void {
    event.preventDefault();
    event.stopPropagation();
    this.isDragging.set(false);
  }

  onFileDropped(event: DragEvent): void {
    event.preventDefault();
    event.stopPropagation();
    this.isDragging.set(false);
    const files = event.dataTransfer?.files;
    if (files?.length) void this.ingestUserSelectedFiles(Array.from(files));
  }

  onFileInputChanged(event: Event): void {
    const inputEl = event.target as HTMLInputElement;
    if (inputEl.files?.length) {
      const selected = Array.from(inputEl.files);
      try {
        inputEl.value = '';
      } catch {
        // Ignore restricted programmatic clear
      }
      void this.ingestUserSelectedFiles(selected);
    }
  }

  async ingestUserSelectedFiles(files: File[]): Promise<void> {
    if (!files?.length) return;
    this.errorMessage.set(null);
    this.isProcessing.set(true);
    this.processingMessage.set(
      this.langService.isArabic() ? 'جاري قراءة الملف وتجهيزه...' : 'Reading and preparing file...'
    );
    try {
      const materialized = await this.store.fileCloud.materializeUserFiles(files);
      this.isProcessing.set(false);
      this.handleSelectedFiles(materialized);
    } catch {
      this.isProcessing.set(false);
      this.errorMessage.set(
        this.langService.isArabic()
          ? 'تعذر قراءة الملف من مصدر التخزين السحابي (مثل Google Drive). تأكد من اتصال الإنترنت أو قم بتنزيل الملف على جهازك ثم أعد المحاولة.'
          : 'Unable to read the file from cloud storage (e.g. Google Drive). Check your connection or download it locally and try again.'
      );
      this.cdr.markForCheck();
    }
  }

  handleSelectedFiles(files: FileList | File[]): void {
    const list = Array.from(files || []);
    if (!list.length) return;
    const imageFiles = list.filter(
      (f) => f.type.startsWith('image/') || /\.(png|jpe?g|webp|bmp|gif)$/i.test(f.name)
    );
    if (imageFiles.length > 1) {
      void this.processMultipleImages(imageFiles);
      return;
    }
    this.handleSelectedFile(list.length > 1 && imageFiles.length === 1 ? imageFiles[0] : list[0]);
  }

  handleSelectedFile(file: File): void {
    this.errorMessage.set(null);
    this.uploadedImages.set([]);
    const isDifferentFile = this.fileName() !== file.name;
    if (isDifferentFile) {
      this.pageScopeMode.set('CURRENT_PAGE');
      this.rangeStartPage.set(1);
      this.rangeEndPage.set(1);
      this.currentDataUrl.set(null);
      this.currentCanvas = null;
      this.currentCanvasPageNumber = null;
      this.clearPageCanvasCache();
      this.totalPages.set(1);
    }
    const storedPage = this.getStoredPageFromSessionStorage(this.getEffectiveAssessmentId(), file.name);
    if (storedPage && storedPage >= 1) this.currentPageNumber.set(storedPage);
    else if (isDifferentFile) this.currentPageNumber.set(1);

    this.uploadedFile.set(file);
    this.fileName.set(file.name);

    const lowerType = (file.type || '').toLowerCase();
    const isPdf =
      lowerType === 'application/pdf' ||
      lowerType === 'application/x-pdf' ||
      lowerType === 'application/acrobat' ||
      file.name.toLowerCase().endsWith('.pdf');
    const isImg = lowerType.startsWith('image/') || /\.(png|jpe?g|webp|bmp|gif)$/i.test(file.name);

    if (isPdf) {
      this.pendingPdfPageNavigation = null;
      this.store.nextUploadTokenFor(this.getEffectiveAssessmentId());
      this.store.bumpCloudDownloadToken();
      this.store.resetCloudState('raw');
      this.fileType.set('pdf');
      this.currentStep.set('PREVIEW_AND_PAGE');
      this.emitFileSession();
      this.persistCurrentExtractionState();
      const rawAsmId = (this.assessmentId() || '').trim();
      if (this.store.fileCloud.isValidAssessmentObjectId(rawAsmId)) {
        void this.store.syncLocalPdfToCloud(file, rawAsmId);
      }
    } else if (isImg) {
      this.fileType.set('image');
      void this.processImageFile(file);
    } else {
      this.errorMessage.set(
        this.langService.isArabic()
          ? 'صيغة غير مدعومة. اختر PDF أو صورة (PNG, JPG, WebP).'
          : 'Unsupported format. Choose PDF or image (PNG, JPG, WebP).'
      );
    }
  }

  private processImageFile(file: File): Promise<void> {
    return this.processMultipleImages([file]);
  }

  private loadImageFileToCanvas(file: File): Promise<RenderedImageEntry> {
    return this.store.fileCloud.loadImageFileToCanvas(file);
  }

  private async processMultipleImages(files: File[]): Promise<void> {
    if (!this.store.fileCloud.isBrowser) return;
    const isMulti = files.length > 1;
    this.errorMessage.set(null);
    this.isProcessing.set(true);
    this.processingMessage.set(
      this.langService.isArabic()
        ? isMulti
          ? `جاري تجهيز ${files.length} صور...`
          : 'جاري تجهيز الصورة...'
        : isMulti
          ? `Processing ${files.length} images...`
          : 'Processing image...'
    );
    try {
      const capped = files.slice(0, 10);
      const items: RenderedImageEntry[] = [];
      for (const f of capped) items.push(await this.loadImageFileToCanvas(f));
      if (!items.length) return;

      this.uploadedFile.set(capped[0]);
      this.uploadedImages.set(items);
      this.fileType.set('image');
      if (isMulti) {
        this.fileName.set(
          this.langService.isArabic()
            ? `${items[0].fileName} (+${items.length - 1} صور)`
            : `${items[0].fileName} (+${items.length - 1} images)`
        );
        this.pageScopeMode.set('PAGE_RANGE');
        this.rangeStartPage.set(1);
        this.rangeEndPage.set(Math.min(items.length, this.maxExtractablePages));
      }
      this.clearPageCanvasCache();
      this.totalPages.set(items.length);
      this.currentPageNumber.set(1);
      this.currentCanvas = items[0].canvas;
      this.currentCanvasPageNumber = items[0].canvas ? 1 : null;
      for (let i = 0; i < items.length; i++) {
        if (items[i]?.canvas) {
          this.cachePageCanvas(i + 1, items[i].canvas);
        }
      }
      this.currentDataUrl.set(items[0].dataUrl);
      this.store.nextUploadTokenFor(this.getEffectiveAssessmentId());
      this.store.bumpCloudDownloadToken();
      this.store.resetCloudState('image');
      this.currentStep.set('PREVIEW_AND_PAGE');
      this.emitFileSession();
      this.persistCurrentExtractionState();
      const rawAsmId = (this.assessmentId() || '').trim();
      if (this.store.fileCloud.isValidAssessmentObjectId(rawAsmId)) {
        void this.store.syncLocalImagesToCloud(items, rawAsmId);
      }
    } catch {
      this.errorMessage.set(
        this.langService.isArabic()
          ? isMulti
            ? 'تعذر قراءة إحدى الصور المحددة.'
            : 'تعذر قراءة ملف الصورة.'
          : isMulti
            ? 'Unable to read one of the selected images.'
            : 'Unable to read image.'
      );
    } finally {
      this.isProcessing.set(false);
    }
  }

  goToImagePage(pageNum: number): void {
    const items = this.uploadedImages();
    if (!items.length) return;
    const clamped = Math.max(1, Math.min(items.length, pageNum));
    const entry = items[clamped - 1];
    if (!entry) return;
    this.currentPageNumber.set(clamped);
    this.currentCanvas = entry.canvas;
    this.currentCanvasPageNumber = entry.canvas ? clamped : null;
    if (entry.canvas) {
      this.cachePageCanvas(clamped, entry.canvas);
    }
    this.currentDataUrl.set(entry.dataUrl);
    this.emitFileSession();
    this.persistCurrentExtractionState();
    this.store.scheduleRemotePageSync();
  }

  onPdfPageRendered(event: IPdfPageRenderEvent): void {
    if (
      this.pendingPdfPageNavigation !== null &&
      event.pageNumber !== this.pendingPdfPageNavigation
    ) {
      return;
    }
    if (event.pageNumber === this.pendingPdfPageNavigation) {
      this.pendingPdfPageNavigation = null;
    }
    this.currentCanvas = event.canvas;
    this.currentCanvasPageNumber = event.canvas ? event.pageNumber : null;
    if (event.canvas) {
      this.cachePageCanvas(event.pageNumber, event.canvas);
    }
    this.currentDataUrl.set(event.dataUrl);
    this.currentPageNumber.set(event.pageNumber);
    this.totalPages.set(event.totalPages);
    const total = Math.max(1, event.totalPages);
    if (this.rangeStartPage() > total || this.rangeEndPage() > total) {
      const clampedStart = Math.max(1, Math.min(total, this.rangeStartPage()));
      this.rangeStartPage.set(clampedStart);
      this.rangeEndPage.set(
        Math.max(clampedStart, Math.min(total, clampedStart + this.maxExtractablePages - 1, this.rangeEndPage()))
      );
    }
    this.persistPageToSessionStorage(this.getEffectiveAssessmentId(), this.fileName(), event.pageNumber);
    this.emitFileSession();
    this.persistCurrentExtractionState();
    this.store.scheduleRemotePageSync();
  }

  emitFileSession(): void {
    this.fileSessionCached.emit(this.store.buildCachedFileSession());
  }

  useFileForManualSlicing(): void {
    if (!this.currentCanvas && !this.currentDataUrl()) {
      this.errorMessage.set(
        this.langService.isArabic() ? 'انتظري حتى اكتمال تحميل الصفحة.' : 'Wait for page to load.'
      );
      return;
    }
    const session = this.store.buildCachedFileSession();
    this.fileSessionCached.emit(session);
    this.manualSlicingRequested.emit(session);
    this.close();
  }

  getOptimizedAiBase64(
    canvas: HTMLCanvasElement | null,
    fallbackDataUrl: string | null,
    maxDim = 1400,
    quality = 0.8
  ): string {
    return this.extractionApi.getOptimizedAiBase64(canvas, fallbackDataUrl, maxDim, quality);
  }

  async startAiExtraction(): Promise<void> {
    if (this.extractionMode() === 'MANUAL_CROP') {
      this.useFileForManualSlicing();
      return;
    }
    const isAr = this.langService.isArabic();
    if (!this.isRangeValid()) {
      const total = Math.max(1, this.totalPages());
      const countExceeds = this.rangeEndPage() - this.rangeStartPage() + 1 > this.maxExtractablePages;
      this.errorMessage.set(
        isAr
          ? countExceeds
            ? `نطاق الصفحات يتجاوز ${this.maxExtractablePages} صفحات كحد أقصى.`
            : `نطاق الصفحات غير صالح (يجب أن يكون بين 1 و ${total} وبحد أقصى ${this.maxExtractablePages} صفحات).`
          : countExceeds
            ? `Page range exceeds ${this.maxExtractablePages} pages maximum.`
            : `Invalid page range (must be between 1 and ${total}, max ${this.maxExtractablePages} pages).`
      );
      return;
    }

    const isMultiItemSource =
      this.fileType() === 'pdf' || (this.fileType() === 'image' && this.uploadedImages().length > 1);
    const targetPages: number[] = [];
    if (this.pageScopeMode() === 'CURRENT_PAGE' || !isMultiItemSource || this.totalPages() <= 1) {
      targetPages.push(this.currentPageNumber());
    } else {
      for (let p = this.rangeStartPage(); p <= this.rangeEndPage(); p++) targetPages.push(p);
    }
    if (targetPages.length > this.maxExtractablePages) {
      this.errorMessage.set(
        isAr
          ? `أقصى حد ${this.maxExtractablePages} صفحات للاستخراج في المرة الواحدة.`
          : `Maximum ${this.maxExtractablePages} pages can be extracted at once.`
      );
      return;
    }

    this.isProcessing.set(true);
    this.errorMessage.set(null);
    const allExtractedStaged: IStagedQuestion[] = [];
    const succeededPages: number[] = [];
    const failedPages: number[] = [];
    let lastPageError: any = null;

    try {
      for (let idx = 0; idx < targetPages.length; idx++) {
        const p = targetPages[idx];
        this.processingMessage.set(
          isAr
            ? `جاري استخراج صفحة ${p} من ${this.totalPages()} (${idx + 1} من ${targetPages.length})...`
            : `Extracting page ${p} of ${this.totalPages()} (${idx + 1} of ${targetPages.length})...`
        );

        let pageDataUrl: string | null = null;
        let pageCanvas: HTMLCanvasElement | null = null;
        if (this.fileType() === 'image' && this.uploadedImages().length > 1) {
          pageDataUrl = this.uploadedImages()[p - 1]?.dataUrl || null;
          pageCanvas = this.uploadedImages()[p - 1]?.canvas || null;
          if (pageCanvas) this.cachePageCanvas(p, pageCanvas);
        } else if (p === this.currentPageNumber() && this.currentDataUrl()) {
          pageDataUrl = this.currentDataUrl();
          pageCanvas = this.currentCanvas;
          if (pageCanvas) this.cachePageCanvas(p, pageCanvas);
        } else {
          const viewer = this.pdfViewer();
          if (!viewer) throw new Error('PDF viewer is not available');
          const rendered = await viewer.renderPageToDataUrl(p);
          pageDataUrl = rendered.dataUrl;
          pageCanvas = rendered.canvas;
          if (pageCanvas && pageCanvas.width > 0 && pageCanvas.height > 0) {
            this.cachePageCanvas(p, pageCanvas, true);
          }
        }

        try {
          const pageQuestions = await this.extractionApi.extractQuestionsFromPage({
            pageNumber: p,
            pageCanvas,
            pageDataUrl,
            extractionMode: this.extractionMode(),
            curriculum: this.curriculum(),
            gradeLevel: this.gradeLevel(),
            customApiKey: this.customApiKey(),
            isMultiModule: this.isMultiModule(),
            targetModuleIndex: this.targetModuleIndex()
          });
          succeededPages.push(p);
          allExtractedStaged.push(...pageQuestions);
        } catch (pageErr) {
          lastPageError = pageErr;
          failedPages.push(p);
        }
      }

      if (!allExtractedStaged.length) {
        if (lastPageError) {
          const formatted = this.extractionApi.formatExtractionError(lastPageError, isAr);
          this.errorMessage.set(
            isAr && !formatted.includes('مهلة') ? `فشل استخراج الأسئلة: ${formatted}` : formatted
          );
        } else {
          this.errorMessage.set(
            isAr ? 'لم يتم العثور على أي أسئلة في الصفحات المحددة.' : 'No questions found in selected pages.'
          );
        }
        return;
      }

      const succeededSet = new Set(succeededPages);
      this.stagedQuestions.update((prev) => [
        ...prev.filter((q) => !q.pageNumber || !succeededSet.has(q.pageNumber)),
        ...allExtractedStaged
      ]);

      const lastPage = succeededPages[succeededPages.length - 1] || targetPages[targetPages.length - 1];
      this.currentPageNumber.set(lastPage);
      if (this.fileType() === 'pdf') {
        this.persistPageToSessionStorage(this.getEffectiveAssessmentId(), this.fileName(), lastPage);
      } else if (this.uploadedImages().length > 1) {
        const entry = this.uploadedImages()[lastPage - 1];
        if (entry) {
          this.currentCanvas = entry.canvas;
          this.currentCanvasPageNumber = entry.canvas ? lastPage : null;
          this.currentDataUrl.set(entry.dataUrl);
        }
      }
      this.emitFileSession();
      this.store.scheduleRemotePageSync();

      if (failedPages.length > 0) {
        this.errorMessage.set(
          isAr
            ? `تم استخراج ${allExtractedStaged.length} أسئلة، لكن تعذر استخراج الصفحات (${failedPages.join(', ')}). يمكنك إعادة المحاولة لتلك الصفحات.`
            : `Extracted ${allExtractedStaged.length} questions, but pages (${failedPages.join(', ')}) failed. You can retry those pages.`
        );
      }

      this.currentStep.set('STAGING_REVIEW');
      this.persistCurrentExtractionState();
    } catch (err) {
      const serverMsg = this.extractionApi.formatExtractionError(err, isAr);
      this.errorMessage.set(
        isAr && !serverMsg.includes('مهلة') ? `فشل استخراج الأسئلة: ${serverMsg}` : serverMsg
      );
    } finally {
      this.isProcessing.set(false);
    }
  }

  toggleAll(checked: boolean): void {
    this.stagedQuestions.update((list) => list.map((q) => ({ ...q, checked })));
    this.persistCurrentExtractionState();
  }

  toggleQuestion(id: string): void {
    this.stagedQuestions.update((list) => list.map((q) => (q.id === id ? { ...q, checked: !q.checked } : q)));
    this.persistCurrentExtractionState();
  }

  promptDeleteQuestion(id: string): void {
    const isAr = this.langService.isArabic();
    this.confirmationDialog.set({
      title: isAr ? 'تأكيد حذف السؤال' : 'Confirm Question Deletion',
      message: isAr ? 'استبعاد هذا السؤال من المراجعة؟' : 'Remove this question from staging?',
      confirmText: isAr ? 'حذف' : 'Delete',
      cancelText: isAr ? 'إلغاء' : 'Cancel',
      onConfirm: () => {
        this.deleteStagedQuestion(id);
        this.confirmationDialog.set(null);
      }
    });
  }

  deleteStagedQuestion(id: string): void {
    this.stagedQuestions.update((list) => list.filter((q) => q.id !== id));
    this.persistCurrentExtractionState();
  }

  promptRemoveCroppedImage(q: IStagedQuestion): void {
    const isAr = this.langService.isArabic();
    this.confirmationDialog.set({
      title: isAr ? 'إزالة الرسم الهندسي' : 'Remove Diagram',
      message: isAr ? 'إزالة هذا الرسم؟' : 'Remove cropped image?',
      confirmText: isAr ? 'إزالة' : 'Remove',
      cancelText: isAr ? 'إلغاء' : 'Cancel',
      onConfirm: () => {
        this.removeCroppedImage(q);
        this.confirmationDialog.set(null);
      }
    });
  }

  promptUndoToOriginal(q: IStagedQuestion): void {
    if (!q.originalSnapshot) return;
    const isAr = this.langService.isArabic();
    this.confirmationDialog.set({
      title: isAr ? 'التراجع عن التعديلات' : 'Undo to Original',
      message: isAr
        ? 'هل أنت متأكد من تجاهل التعديلات الحالية واستعادة النسخة الأصلية (النص والخيارات والإجابات والصورة)؟'
        : 'Are you sure you want to discard current edits and restore the original version (text, options, answers, and image)?',
      confirmText: isAr ? 'نعم، استعادة الأصل' : 'Yes, Restore Original',
      cancelText: isAr ? 'إلغاء' : 'Cancel',
      tone: 'warning',
      icon: 'rotate-ccw',
      dialogTestId: 'staged-undo-original-dialog',
      confirmTestId: 'staged-undo-original-confirm-btn',
      cancelTestId: 'staged-undo-original-cancel-btn',
      onConfirm: () => {
        this.undoStagedQuestionToOriginal(q.id);
        this.confirmationDialog.set(null);
      }
    });
  }

  undoStagedQuestionToOriginal(id: string): void {
    let didRestore = false;
    this.stagedQuestions.update((list) =>
      list.map((item) => {
        if (item.id !== id || !item.originalSnapshot) return item;
        didRestore = true;
        const snap = item.originalSnapshot;
        const restoredAccepted = Array.isArray(snap.acceptedAnswers)
          ? [...snap.acceptedAnswers]
          : undefined;
        return {
          ...item,
          type: snap.type,
          question_text: snap.question_text,
          options: Array.isArray(snap.options) ? [...snap.options] : ['', '', '', ''],
          correct_option_index: snap.correct_option_index,
          acceptedAnswers: restoredAccepted,
          accepted_answers: restoredAccepted ? [...restoredAccepted] : undefined,
          points: snap.points,
          moduleIndex: snap.moduleIndex === 2 ? 2 : 1,
          has_geometry_diagram: Boolean(snap.has_geometry_diagram),
          box_2d: Array.isArray(snap.box_2d)
            ? ([...snap.box_2d] as [number, number, number, number])
            : undefined,
          localCropBlob: snap.localCropBlob ?? null,
          localCropPreviewUrl: snap.localCropPreviewUrl ?? null,
          question_image_url: snap.question_image_url ?? null,
          isManualCrop: snap.isManualCrop ?? false,
          originalSnapshot: snap
        };
      })
    );
    if (didRestore) {
      this.persistCurrentExtractionState();
      this.cdr.markForCheck();
    }
  }

  closeConfirmation(): void {
    this.confirmationDialog.set(null);
  }

  removeCroppedImage(q: IStagedQuestion): void {
    this.stagedQuestions.update((list) =>
      list.map((item) =>
        item.id === q.id
          ? {
              ...item,
              localCropBlob: null,
              localCropPreviewUrl: null,
              question_image_url: null,
              has_geometry_diagram: false,
              box_2d: undefined,
              isManualCrop: false
            }
          : item
      )
    );
    this.persistCurrentExtractionState();
  }

  setTargetModuleIndex(mod: 1 | 2): void {
    this.targetModuleIndex.set(this.isMultiModule() && mod === 2 ? 2 : 1);
    this.persistCurrentExtractionState();
  }

  setAllStagedModule(mod: 1 | 2): void {
    const next: 1 | 2 = this.isMultiModule() && mod === 2 ? 2 : 1;
    this.targetModuleIndex.set(next);
    this.stagedQuestions.update((list) => list.map((item) => ({ ...item, moduleIndex: next })));
    this.persistCurrentExtractionState();
  }

  setStagedQuestionModule(q: IStagedQuestion, mod: 1 | 2): void {
    const next: 1 | 2 = this.isMultiModule() && mod === 2 ? 2 : 1;
    this.stagedQuestions.update((list) =>
      list.map((item) => (item.id === q.id ? { ...item, moduleIndex: next } : item))
    );
    this.persistCurrentExtractionState();
  }

  setQuestionType(q: IStagedQuestion, type: 'MCQ' | 'ESSAY' | 'INPUT_TEXT'): void {
    q.type = type;
    if (type === 'MCQ' && !q.options?.length) q.options = ['', '', '', ''];
    if (type === 'INPUT_TEXT') {
      if (!q.acceptedAnswers?.length) {
        q.acceptedAnswers = q.accepted_answers?.length ? [...q.accepted_answers] : [''];
      }
      q.accepted_answers = q.acceptedAnswers;
    }
    this.stagedQuestions.update((list) => [...list]);
    this.persistCurrentExtractionState();
    this.cdr.markForCheck();
  }

  addAcceptedAnswer(q: IStagedQuestion): void {
    if (!q.acceptedAnswers) q.acceptedAnswers = [];
    q.acceptedAnswers.push('');
    q.accepted_answers = q.acceptedAnswers;
    this.stagedQuestions.update((list) => [...list]);
    this.persistCurrentExtractionState();
    this.cdr.markForCheck();
  }

  removeAcceptedAnswer(q: IStagedQuestion, index: number): void {
    if (!q.acceptedAnswers) return;
    if (q.acceptedAnswers.length <= 1) q.acceptedAnswers[0] = '';
    else q.acceptedAnswers.splice(index, 1);
    q.accepted_answers = q.acceptedAnswers;
    this.stagedQuestions.update((list) => [...list]);
    this.persistCurrentExtractionState();
    this.cdr.markForCheck();
  }

  resolveSlicerImageSource(): string | HTMLCanvasElement | Blob | null {
    const q = this.activeSlicingQuestion();
    if (!q) {
      return this.currentCanvas || this.currentDataUrl();
    }
    const p = q.pageNumber;
    if (typeof p === 'number' && p >= 1) {
      const cachedCanvas = this.pageCanvasCache.get(p);
      if (cachedCanvas) return cachedCanvas;
      if (this.currentCanvas && this.currentCanvasPageNumber === p) {
        return this.currentCanvas;
      }
      if (this.fileType() === 'image') {
        const imgCanvas = this.uploadedImages()[p - 1]?.canvas;
        if (imgCanvas) return imgCanvas;
      }
      return (
        q.pageDataUrl ||
        (this.currentCanvasPageNumber === p ? this.currentDataUrl() : null) ||
        this.currentDataUrl() ||
        this.currentCanvas
      );
    }
    return this.currentCanvas || q.pageDataUrl || this.currentDataUrl();
  }

  openManualSlicerForQuestion(q: IStagedQuestion): void {
    this.activeSlicingQuestion.set(q);
    this.slicerInitialBox2d.set(q.box_2d || null);
    this.isSlicerOpen.set(true);
  }

  onSliceSaved(result: ISliceResult): void {
    const activeQ = this.activeSlicingQuestion();
    if (!activeQ) return;
    this.stagedQuestions.update((list) =>
      list.map((item) =>
        item.id === activeQ.id
          ? {
              ...item,
              has_geometry_diagram: true,
              box_2d: result.box_2d || item.box_2d,
              localCropBlob: result.blob,
              localCropPreviewUrl: result.dataUrl,
              question_image_url: null,
              isManualCrop: true
            }
          : item
      )
    );
    this.isSlicerOpen.set(false);
    this.activeSlicingQuestion.set(null);
    this.persistCurrentExtractionState();
    this.cdr.markForCheck();
  }

  onSlicerCancelled(): void {
    this.isSlicerOpen.set(false);
    this.activeSlicingQuestion.set(null);
  }

  toggleMathKeyboard(): void {
    if (this.isMathKeyboardOpen()) {
      this.isMathKeyboardOpen.set(false);
      return;
    }
    if (!this.activeMathKeyboardInput()) {
      const firstVisual = this.stagingReviewRef()?.visualEditors()?.[0];
      if (firstVisual) this.activeMathKeyboardInput.set(firstVisual);
      else if (typeof document !== 'undefined') {
        const firstField = document.querySelector<HTMLTextAreaElement | HTMLInputElement>(
          '.question-input-wrapper textarea, .question-input-wrapper input'
        );
        if (firstField) this.activeMathKeyboardInput.set(firstField);
      }
    }
    this.isMathKeyboardOpen.set(true);
  }

  onFieldFocus(target: HTMLInputElement | HTMLTextAreaElement | IVisualMathEditorTarget): void {
    this.activeMathKeyboardInput.set(target);
  }

  openMathKeyboard(target: HTMLInputElement | HTMLTextAreaElement | IVisualMathEditorTarget): void {
    this.activeMathKeyboardInput.set(target);
    this.isMathKeyboardOpen.set(true);
  }

  onVisualAtomEditRequest(req: IVisualAtomEditRequest): void {
    this.activeMathKeyboardInput.set(req.editor);
    this.isMathKeyboardOpen.set(true);
    this.mathKeyboardRef()?.openVisualAtomEditor(req.editor, req.atomId, req.latex);
  }

  onVisualQuestionTextChange(q: IStagedQuestion, val: string): void {
    q.question_text = val;
    this.persistCurrentExtractionState();
  }

  onVisualOptionChange(q: IStagedQuestion, index: number, val: string): void {
    q.options[index] = val;
    this.persistCurrentExtractionState();
  }

  onVisualAcceptedAnswerChange(q: IStagedQuestion, index: number, val: string): void {
    if (!q.acceptedAnswers) q.acceptedAnswers = [];
    q.acceptedAnswers[index] = val;
    q.accepted_answers = q.acceptedAnswers;
    this.persistCurrentExtractionState();
  }

  onMathKeyboardValueChange(val: string): void {
    const target = this.activeMathKeyboardInput();
    if (target && 'tagName' in target) {
      const visual = stripLatexDelimiters(val);
      if (target.value !== visual) {
        const pos = target.selectionStart ?? visual.length;
        target.value = visual;
        target.setSelectionRange(pos, pos);
      }
      target.dispatchEvent(new Event('input', { bubbles: true }));
    }
    this.cdr.markForCheck();
  }

  setCorrectOption(q: IStagedQuestion, index: number): void {
    q.correct_option_index = index;
    this.stagedQuestions.update((list) => [...list]);
    this.persistCurrentExtractionState();
  }

  updatePoints(q: IStagedQuestion, rawVal: any): void {
    const num = parseInt(rawVal, 10);
    q.points = isNaN(num) ? 1 : Math.max(1, Math.min(50, num));
    this.stagedQuestions.update((list) => [...list]);
    this.persistCurrentExtractionState();
  }

  async insertSelectedQuestions(): Promise<void> {
    const checked = this.stagedQuestions().filter((q) => q.checked);
    if (!checked.length) {
      this.errorMessage.set(
        this.langService.isArabic() ? 'حددي سؤالاً واحداً على الأقل.' : 'Select at least one question.'
      );
      return;
    }

    this.isInserting.set(true);
    this.errorMessage.set(null);
    try {
      const needsImageUpload = checked.some((q) =>
        Boolean(
          !q.question_image_url &&
            (q.localCropBlob || q.localCropPreviewUrl?.startsWith('data:image/'))
        )
      );
      const finalQuestions = needsImageUpload
        ? await this.extractionApi.prepareQuestionsForInsertion(
            checked,
            this.isMultiModule(),
            this.targetModuleIndex(),
            this.langService.isArabic()
          )
        : this.extractionApi.buildFinalQuestionsSync(
            checked,
            this.isMultiModule(),
            this.targetModuleIndex(),
            this.langService.isArabic()
          );
      this.questionsExtracted.emit(finalQuestions);
      this.emitFileSession();

      const unselected = this.stagedQuestions().filter((q) => !q.checked);
      this.stagedQuestions.set(unselected);
      const aid = this.getEffectiveAssessmentId();
      if (aid) this.store.stagedByAssessment.set(aid, unselected);

      this.currentStep.set('PREVIEW_AND_PAGE');
      this.persistCurrentExtractionState();
      this.close();
    } catch (uploadErr: any) {
      this.errorMessage.set(
        this.langService.isArabic()
          ? `فشل رفع الصور لـ Cloudinary: ${uploadErr?.message || uploadErr}`
          : `Failed to upload images: ${uploadErr?.message || uploadErr}`
      );
    } finally {
      this.isInserting.set(false);
    }
  }

  goToStep(step: 'UPLOAD_AND_SELECT' | 'PREVIEW_AND_PAGE' | 'STAGING_REVIEW'): void {
    this.errorMessage.set(null);
    if (step !== 'PREVIEW_AND_PAGE') {
      this.pendingPdfPageNavigation = null;
    }
    this.currentStep.set(step);
    this.persistCurrentExtractionState();
  }

  saveTransientDraft(): void {
    this.persistCurrentExtractionState();
    if (this.currentCanvas || this.uploadedFile() || this.currentDataUrl()) {
      this.emitFileSession();
    }
  }

  close(): void {
    this.pendingPdfPageNavigation = null;
    if (
      this.uploadedFile() ||
      this.fileName() ||
      this.currentDataUrl() ||
      this.remoteFileUrl() ||
      this.stagedQuestions().length > 0
    ) {
      if (this.fileName()) {
        this.persistPageToSessionStorage(this.getEffectiveAssessmentId(), this.fileName(), this.currentPageNumber());
      }
      this.persistCurrentExtractionState();
      this.emitFileSession();
      this.store.flushRemotePageSync();
    }
    this.modalNav.dismissModal('ai-question-extraction-modal');
    this.isOpen.set(false);
    this.cancelled.emit();
  }
}
