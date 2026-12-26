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
import {
  AiPageCanvasCache,
  StagingSlicerLoadHost,
  applyOptionSliceResultToStaged,
  applySliceResultToStaged,
  buildDeleteStagedDialog,
  buildRemoveDiagramDialog,
  buildUndoOriginalDialog,
  clearDiagramFromStaged,
  isImageUploadFile,
  isPdfUploadFile,
  openStagingSlicerForPageHelper,
  restoreStagedQuestionSnapshot
} from './services/ai-extraction-media-cache.helper';
import {
  ExtractionControllerHost,
  runInsertSelectedQuestionsFlow,
  runStartAiExtractionFlow
} from './services/ai-extraction-runner.helper';
import {
  ExtractionLifecycleHost,
  persistWizardExtractionState,
  syncExtractionModalOpenState
} from './services/ai-extraction-session-lifecycle.helper';
import {
  IngestionHost,
  applyImagePageSelection,
  applyMathKeyboardInputToTarget,
  applyStagedQuestionTypeChange,
  clampRangePageInput,
  handlePdfPageRenderedUpdate,
  handleSingleSelectedFile,
  mutateAcceptedAnswerList,
  processMultipleImageUploads,
  resolveFallbackMathKeyboardTarget,
  runIngestUserSelectedFiles
} from './services/ai-extraction-staging-actions.helper';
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
  private readonly canvasCacheHelper = new AiPageCanvasCache();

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
  readonly serverUpdatedAtSynced = output<{ assessmentId: string; updatedAt: string }>();
  readonly manualSlicingRequested = output<ICachedFileSession>();
  readonly cancelled = output<void>();

  // Store Signal References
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

  get currentCanvas(): HTMLCanvasElement | null { return this.store.currentCanvas; }
  set currentCanvas(value: HTMLCanvasElement | null) { this.store.currentCanvas = value; }
  get currentCanvasPageNumber(): number | null { return this.lifecycleHost.currentCanvasPageNumber; }
  set currentCanvasPageNumber(value: number | null) { this.lifecycleHost.currentCanvasPageNumber = value; }
  private restoreCachedSession(session: ICachedFileSession): void { this.store.restoreCachedSession(session); this.syncCanvasPageNumberFromCurrent(); }
  private syncCanvasPageNumberFromCurrent(): void { this.currentCanvasPageNumber = this.currentCanvas ? this.currentPageNumber() : null; }
  private cachePageCanvas(pageNum: number, source: HTMLCanvasElement, alreadyDetached = false): void { this.canvasCacheHelper.put(pageNum, source, this.currentCanvas, this.stagedQuestions(), alreadyDetached); }
  private clearPageCanvasCache(): void { this.canvasCacheHelper.clear(this.currentCanvas); }
  onFieldFocus = (target: HTMLInputElement | HTMLTextAreaElement | IVisualMathEditorTarget) => this.activeMathKeyboardInput.set(target);
  openMathKeyboard(target: HTMLInputElement | HTMLTextAreaElement | IVisualMathEditorTarget): void { this.activeMathKeyboardInput.set(target); this.isMathKeyboardOpen.set(true); }
  onDragOver(event: DragEvent): void { event.preventDefault(); event.stopPropagation(); this.isDragging.set(true); }
  onDragLeave(event: DragEvent): void { event.preventDefault(); event.stopPropagation(); this.isDragging.set(false); }
  private processImageFile(file: File): Promise<void> { return this.processMultipleImages([file]); }
  private loadImageFileToCanvas(file: File) { return this.store.fileCloud.loadImageFileToCanvas(file); }
  goToImagePage(pageNum: number): void { applyImagePageSelection(this.ingestionHost, pageNum); }
  onPdfPageRendered(event: IPdfPageRenderEvent): void { handlePdfPageRenderedUpdate(this.ingestionHost, event); }
  handleSelectedFile(file: File): void { handleSingleSelectedFile(this.ingestionHost, file); }
  closeConfirmation = () => this.confirmationDialog.set(null);
  removeCroppedImage(q: IStagedQuestion): void { this.stagedQuestions.update((l) => clearDiagramFromStaged(l, q.id)); this.persistCurrentExtractionState(); }
  setTargetModuleIndex(mod: 1 | 2): void { this.targetModuleIndex.set(this.isMultiModule() && mod === 2 ? 2 : 1); this.persistCurrentExtractionState(); }
  setCorrectOption(q: IStagedQuestion, index: number): void { q.correct_option_index = index; if (q.answer_key_matched === false && !q.ai_fallback_solved) q.answer_key_matched = undefined; this.stagedQuestions.update((l) => [...l]); this.persistCurrentExtractionState(); }
  dismissAiFallbackWarning(q: IStagedQuestion): void { q.ai_fallback_warning_dismissed = true; this.stagedQuestions.update((l) => [...l]); this.persistCurrentExtractionState(); }
  insertSelectedQuestions = (): Promise<void> => runInsertSelectedQuestionsFlow(this.controllerHost);
  startAiExtraction = (): Promise<void> => runStartAiExtractionFlow(this.controllerHost);
  onMathKeyboardValueChange(val: string): void { applyMathKeyboardInputToTarget(this.activeMathKeyboardInput(), val); this.cdr.markForCheck(); }
  getEffectiveAssessmentId = () => this.store.getEffectiveAssessmentId();
  canPreviewPage = () => this.store.canPreviewPage();
  buildCurrentExtractionSource = () => this.store.buildCurrentExtractionSource();
  retryRemoteDownload = () => void this.hydrateRemoteExtractionSource(null);
  emitFileSession = () => this.fileSessionCached.emit(this.store.buildCachedFileSession());
  persistCurrentExtractionState = () => persistWizardExtractionState(this.store);
  readonly previewStepRef = viewChild(AiExtractionPreviewStepComponent);
  readonly stagingReviewRef = viewChild(AiExtractionStagingReviewComponent);
  readonly mathKeyboardRef = viewChild(MathVirtualKeyboardComponent);
  readonly pdfViewer: () => PdfPageViewerComponent | undefined = () => this.previewStepRef()?.pdfViewer();

  readonly confirmationDialog = signal<IConfirmationDialogState | null>(null);
  readonly isSlicerOpen = signal<boolean>(false);
  readonly isSlicerLoading = signal<boolean>(false);
  readonly slicerImageSource = signal<string | HTMLCanvasElement | Blob | null>(null);
  readonly slicerPageNumber = signal<number | null>(null);
  readonly activeSlicingQuestion = signal<IStagedQuestion | null>(null);
  readonly activeSlicingOptionIndex = signal<number | null>(null);
  private activeSlicingUsesPageSource = true;
  private slicerLoadToken = 0;
  readonly slicerInitialBox2d = signal<[number, number, number, number] | null>(null);
  readonly lightboxImageUrl = signal<string | null>(null);
  readonly activeMathKeyboardInput = signal<HTMLInputElement | HTMLTextAreaElement | IVisualMathEditorTarget | null>(null);

  private readonly pageCanvasCache = this.canvasCacheHelper.cache;
  private readonly lifecycleHost: ExtractionLifecycleHost = {
    store: this.store,
    extractionApi: this.extractionApi,
    lastAssessmentId: null,
    wasOpen: false,
    activeHydrationToken: 0,
    pendingPdfPageNavigation: null,
    currentCanvasPageNumber: null,
    registerModal: () =>
      this.modalNav.registerModal({
        id: 'ai-question-extraction-modal',
        saveDraft: () => this.saveTransientDraft(),
        close: () => this.close()
      }),
    restoreCachedSession: (session) => this.restoreCachedSession(session),
    clearPageCanvasCache: () => this.clearPageCanvasCache(),
    getStoredPageFromSessionStorage: (aid, name) => this.getStoredPageFromSessionStorage(aid, name),
    emitFileSession: () => this.emitFileSession(),
    markForCheck: () => this.cdr.markForCheck()
  };

  constructor() {
    this.store.bindCallbacks({
      getAssessmentId: () => this.assessmentId(),
      isMultiModule: () => this.isMultiModule(),
      onSessionChanged: () => {
        this.syncCanvasPageNumberFromCurrent();
        this.emitFileSession();
      },
      onExtractionSourceUpdated: (source) => this.extractionSourceUpdated.emit(source),
      onServerUpdatedAtSynced: (assessmentId, updatedAt) =>
        this.serverUpdatedAtSynced.emit({ assessmentId, updatedAt }),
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
      untracked(() =>
        syncExtractionModalOpenState(this.lifecycleHost, open, currentId, session, isMultiMod, defaultMod)
      );
    });
  }

  ngOnDestroy(): void {
    this.store.clearPendingPageSync();
    this.clearPageCanvasCache();
    this.modalNav.dismissModalWithoutHistoryBack('ai-question-extraction-modal');
  }

  persistPageToSessionStorage = (assessmentId: string, fileName: string, page: number) =>
    this.store.fileCloud.persistPageToSessionStorage(assessmentId, fileName, page, this.store.fallbackDraftId);
  getStoredPageFromSessionStorage = (assessmentId: string, fileName: string) =>
    this.store.fileCloud.getStoredPageFromSessionStorage(assessmentId, fileName, this.store.fallbackDraftId);
  getOptimizedAiBase64 = (
    canvas: HTMLCanvasElement | null,
    fallbackDataUrl: string | null,
    maxDim = 1800,
    quality = 0.9
  ) => this.extractionApi.getOptimizedAiBase64(canvas, fallbackDataUrl, maxDim, quality);

  async hydrateRemoteExtractionSource(session?: ICachedFileSession | null): Promise<void> {
    await this.store.hydrateRemoteExtractionSource(session);
    this.syncCanvasPageNumberFromCurrent();
    if (this.fileType() === 'image') {
      const imgs = this.uploadedImages();
      for (let i = 0; i < imgs.length; i++) {
        if (imgs[i]?.canvas) this.cachePageCanvas(i + 1, imgs[i].canvas);
      }
    }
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
    const val = clampRangePageInput(rawVal, 1, Math.max(1, this.totalPages()), 1);
    this.rangeStartPage.set(val);
    if (this.rangeEndPage() < val) this.rangeEndPage.set(val);
    if (inputEl) inputEl.value = String(val);
  }
  onEndPageInput(rawVal: any): void {
    const val = parseInt(String(rawVal ?? '').trim(), 10);
    if (!isNaN(val)) this.rangeEndPage.set(val);
  }
  onEndPageChanged(rawVal: any, inputEl?: HTMLInputElement): void {
    const val = clampRangePageInput(
      rawVal,
      this.rangeStartPage(),
      Math.max(1, this.totalPages()),
      this.rangeStartPage()
    );
    this.rangeEndPage.set(val);
    if (inputEl) inputEl.value = String(val);
  }

  onPdfPageChanged(page: number): void {
    this.lifecycleHost.pendingPdfPageNavigation = page;
    this.currentPageNumber.set(page);
    this.currentDataUrl.set(null);
    this.currentCanvas = null;
    this.currentCanvasPageNumber = null;
    this.persistPageToSessionStorage(this.getEffectiveAssessmentId(), this.fileName(), page);
    this.store.scheduleRemotePageSync();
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
      try { inputEl.value = ''; } catch {}
      void this.ingestUserSelectedFiles(selected);
    }
  }

  ingestUserSelectedFiles(files: File[]): Promise<void> {
    return runIngestUserSelectedFiles({
      files,
      store: this.store,
      isArabic: this.langService.isArabic(),
      onFilesReady: (materialized) => this.handleSelectedFiles(materialized),
      onMarkForCheck: () => this.cdr.markForCheck()
    });
  }

  handleSelectedFiles(files: FileList | File[]): void {
    const list = Array.from(files || []);
    if (!list.length) return;
    const imageFiles = list.filter((f) => isImageUploadFile(f));
    if (imageFiles.length > 1) {
      void this.processMultipleImages(imageFiles);
      return;
    }
    this.handleSelectedFile(list.length > 1 && imageFiles.length === 1 ? imageFiles[0] : list[0]);
  }

  private readonly ingestionHost: IngestionHost = {
    store: this.store, extractionApi: this.extractionApi, isArabic: () => this.langService.isArabic(),
    assessmentId: () => this.assessmentId(), setPendingPdfPageNav: (p) => (this.lifecycleHost.pendingPdfPageNavigation = p),
    getPendingPdfPageNav: () => this.lifecycleHost.pendingPdfPageNavigation, setCanvasPageNumber: (p) => (this.currentCanvasPageNumber = p),
    clearCache: () => this.clearPageCanvasCache(), cachePageCanvas: (p, c) => this.cachePageCanvas(p, c),
    getStoredPage: (aid, name) => this.getStoredPageFromSessionStorage(aid, name),
    persistPage: (aid, name, page) => this.persistPageToSessionStorage(aid, name, page),
    emitFileSession: () => this.emitFileSession(), persistState: () => this.persistCurrentExtractionState(),
    processImageFile: (f) => this.processImageFile(f), isPdfFile: (f) => isPdfUploadFile(f), isImageFile: (f) => isImageUploadFile(f)
  };

  private processMultipleImages(files: File[]): Promise<void> {
    return processMultipleImageUploads({
      files,
      store: this.store,
      extractionApi: this.extractionApi,
      isArabic: this.langService.isArabic(),
      assessmentId: this.assessmentId(),
      loadImageFileToCanvas: (f) => this.loadImageFileToCanvas(f),
      onClearCache: () => this.clearPageCanvasCache(),
      onCachePageCanvas: (p, c) => this.cachePageCanvas(p, c),
      onSetCanvasPageNumber: (p) => (this.currentCanvasPageNumber = p),
      onEmitFileSession: () => this.emitFileSession(),
      onPersistState: () => this.persistCurrentExtractionState()
    });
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

  private readonly controllerHost: ExtractionControllerHost = {
    store: this.store,
    extractionApi: this.extractionApi,
    isArabic: () => this.langService.isArabic(),
    curriculum: () => this.curriculum(),
    gradeLevel: () => this.gradeLevel(),
    isMultiModule: () => this.isMultiModule(),
    getPdfViewer: () => this.pdfViewer(),
    cachePageCanvas: (p, c, d) => this.cachePageCanvas(p, c, d),
    setCanvasPageNumber: (p) => (this.currentCanvasPageNumber = p),
    persistPage: (aid, name, page) => this.persistPageToSessionStorage(aid, name, page),
    emitFileSession: () => this.emitFileSession(),
    persistState: () => this.persistCurrentExtractionState(),
    useFileForManualSlicing: () => this.useFileForManualSlicing(),
    emitQuestionsExtracted: (qs) => this.questionsExtracted.emit(qs),
    closeModal: () => this.close()
  };

  // Staging Review & Slicer Actions
  toggleAll(checked: boolean): void { this.stagedQuestions.update((l) => l.map((q) => ({ ...q, checked }))); this.persistCurrentExtractionState(); }
  toggleQuestion(id: string): void { this.stagedQuestions.update((l) => l.map((q) => (q.id === id ? { ...q, checked: !q.checked } : q))); this.persistCurrentExtractionState(); }
  promptDeleteQuestion(id: string): void {
    this.confirmationDialog.set(buildDeleteStagedDialog(this.langService.isArabic(), () => { this.deleteStagedQuestion(id); this.confirmationDialog.set(null); }));
  }
  deleteStagedQuestion(id: string): void { this.stagedQuestions.update((l) => l.filter((q) => q.id !== id)); this.persistCurrentExtractionState(); }
  promptRemoveCroppedImage(q: IStagedQuestion): void {
    this.confirmationDialog.set(buildRemoveDiagramDialog(this.langService.isArabic(), () => { this.removeCroppedImage(q); this.confirmationDialog.set(null); }));
  }
  promptUndoToOriginal(q: IStagedQuestion): void {
    if (!q.originalSnapshot) return;
    this.confirmationDialog.set(buildUndoOriginalDialog(this.langService.isArabic(), () => { this.undoStagedQuestionToOriginal(q.id); this.confirmationDialog.set(null); }));
  }
  undoStagedQuestionToOriginal(id: string): void {
    const { updated, didRestore } = restoreStagedQuestionSnapshot(this.stagedQuestions(), id);
    if (didRestore) { this.stagedQuestions.set(updated); this.persistCurrentExtractionState(); this.cdr.markForCheck(); }
  }
  setAllStagedModule(mod: 1 | 2): void {
    const next: 1 | 2 = this.isMultiModule() && mod === 2 ? 2 : 1;
    this.targetModuleIndex.set(next);
    this.stagedQuestions.update((l) => l.map((item) => ({ ...item, moduleIndex: next })));
    this.persistCurrentExtractionState();
  }
  setStagedQuestionModule(q: IStagedQuestion, mod: 1 | 2): void {
    const next: 1 | 2 = this.isMultiModule() && mod === 2 ? 2 : 1;
    this.stagedQuestions.update((l) => l.map((item) => (item.id === q.id ? { ...item, moduleIndex: next } : item)));
    this.persistCurrentExtractionState();
  }
  setQuestionType(q: IStagedQuestion, type: 'MCQ' | 'ESSAY' | 'INPUT_TEXT'): void {
    applyStagedQuestionTypeChange(q, type);
    this.stagedQuestions.update((l) => [...l]);
    this.persistCurrentExtractionState();
    this.cdr.markForCheck();
  }
  addAcceptedAnswer(q: IStagedQuestion): void {
    mutateAcceptedAnswerList(q, 'add');
    this.stagedQuestions.update((l) => [...l]);
    this.persistCurrentExtractionState();
    this.cdr.markForCheck();
  }
  removeAcceptedAnswer(q: IStagedQuestion, index: number): void {
    if (!mutateAcceptedAnswerList(q, 'remove', index)) return;
    this.stagedQuestions.update((l) => [...l]);
    this.persistCurrentExtractionState();
    this.cdr.markForCheck();
  }
  resolveSlicerImageSource = () => {
    const explicit = this.slicerImageSource();
    if (explicit && (!(explicit instanceof HTMLCanvasElement) || (explicit.width > 0 && explicit.height > 0))) return explicit;
    if (this.isSlicerLoading()) return null;
    const q = this.activeSlicingQuestion();
    const optIdx = this.activeSlicingOptionIndex();
    const pageSrc = this.canvasCacheHelper.resolveSlicerSource({ activeQuestion: q, overridePageNumber: this.slicerPageNumber(), currentCanvas: this.currentCanvas, currentCanvasPageNumber: this.currentCanvasPageNumber, currentDataUrl: this.currentDataUrl(), fileType: this.fileType(), uploadedImages: this.uploadedImages() });
    return optIdx !== null && !pageSrc && q ? (q.option_image_urls?.[optIdx] || q.localOptionCropPreviewUrls?.[optIdx] || null) : pageSrc;
  };
  private readonly stagingSlicerHost: StagingSlicerLoadHost = {
    store: this.store, canvasCache: this.canvasCacheHelper, isArabic: () => this.langService.isArabic(),
    getPdfViewer: () => this.pdfViewer(), getCurrentCanvasPageNumber: () => this.currentCanvasPageNumber,
    isSlicerOpen: () => this.isSlicerOpen(), nextLoadToken: () => ++this.slicerLoadToken, getLoadToken: () => this.slicerLoadToken,
    setSlicerOpen: (open) => this.isSlicerOpen.set(open), setSlicerLoading: (loading) => this.isSlicerLoading.set(loading),
    setSlicerImageSource: (src) => this.slicerImageSource.set(src), setSlicerPageNumber: (page) => this.slicerPageNumber.set(page),
    setSlicerInitialBox2d: (box) => this.slicerInitialBox2d.set(box), setActiveSlicingUsesPageSource: (uses) => (this.activeSlicingUsesPageSource = uses),
    markForCheck: () => this.cdr.markForCheck()
  };
  openManualSlicerForQuestion(q: IStagedQuestion): void {
    this.activeSlicingOptionIndex.set(null);
    this.activeSlicingQuestion.set(q);
    openStagingSlicerForPageHelper(this.stagingSlicerHost, q, null, q.pageNumber, q.box_2d || null);
  }
  openManualSlicerForOption(q: IStagedQuestion, optionIndex: number): void {
    this.activeSlicingQuestion.set(q);
    this.activeSlicingOptionIndex.set(optionIndex);
    openStagingSlicerForPageHelper(this.stagingSlicerHost, q, optionIndex, q.pageNumber, q.option_boxes_2d?.[optionIndex] || null);
  }
  onSlicerPageChangeRequested(page: number): void {
    const q = this.activeSlicingQuestion();
    if (!q) return;
    const optIdx = this.activeSlicingOptionIndex();
    const box = q.pageNumber === page ? (optIdx !== null ? q.option_boxes_2d?.[optIdx] || null : q.box_2d || null) : null;
    openStagingSlicerForPageHelper(this.stagingSlicerHost, q, optIdx, page, box);
  }
  onStagedOptionImageChanged(): void { this.stagedQuestions.update((l) => [...l]); this.persistCurrentExtractionState(); this.cdr.markForCheck(); }
  onSliceSaved(result: ISliceResult): void {
    const activeQ = this.activeSlicingQuestion();
    if (!activeQ) return;
    const optIdx = this.activeSlicingOptionIndex();
    const croppedPage = this.slicerPageNumber() ?? activeQ.pageNumber ?? null;
    this.stagedQuestions.update((l) => (optIdx !== null ? applyOptionSliceResultToStaged(l, activeQ.id, optIdx, result, this.activeSlicingUsesPageSource) : applySliceResultToStaged(l, activeQ.id, result, croppedPage)));
    this.onSlicerCancelled();
    this.persistCurrentExtractionState();
    this.cdr.markForCheck();
  }
  onSlicerCancelled(): void { this.slicerLoadToken++; this.isSlicerOpen.set(false); this.isSlicerLoading.set(false); this.slicerImageSource.set(null); this.slicerPageNumber.set(null); this.activeSlicingQuestion.set(null); this.activeSlicingOptionIndex.set(null); this.activeSlicingUsesPageSource = true; }
  toggleMathKeyboard(): void {
    if (this.isMathKeyboardOpen()) { this.isMathKeyboardOpen.set(false); return; }
    if (!this.activeMathKeyboardInput()) {
      const fallback = resolveFallbackMathKeyboardTarget(this.stagingReviewRef()?.visualEditors()?.[0]);
      if (fallback) this.activeMathKeyboardInput.set(fallback);
    }
    this.isMathKeyboardOpen.set(true);
  }
  onVisualQuestionTextChange(q: IStagedQuestion, val: string): void { q.question_text = val; this.persistCurrentExtractionState(); }
  onVisualOptionChange(q: IStagedQuestion, index: number, val: string): void { q.options[index] = val; this.persistCurrentExtractionState(); }
  onVisualAcceptedAnswerChange(q: IStagedQuestion, index: number, val: string): void {
    if (!q.acceptedAnswers) q.acceptedAnswers = [];
    q.acceptedAnswers[index] = val;
    q.accepted_answers = q.acceptedAnswers;
    this.persistCurrentExtractionState();
  }
  updatePoints(q: IStagedQuestion, rawVal: any): void {
    const num = parseInt(rawVal, 10);
    q.points = isNaN(num) ? 1 : Math.max(1, Math.min(50, num));
    this.stagedQuestions.update((l) => [...l]);
    this.persistCurrentExtractionState();
  }
  onVisualAtomEditRequest(req: IVisualAtomEditRequest): void {
    this.activeMathKeyboardInput.set(req.editor);
    this.isMathKeyboardOpen.set(true);
    this.mathKeyboardRef()?.openVisualAtomEditor(req.editor, req.atomId, req.latex);
  }

  goToStep(step: 'UPLOAD_AND_SELECT' | 'PREVIEW_AND_PAGE' | 'STAGING_REVIEW'): void {
    this.errorMessage.set(null);
    if (step !== 'PREVIEW_AND_PAGE') this.lifecycleHost.pendingPdfPageNavigation = null;
    this.currentStep.set(step);
    this.persistCurrentExtractionState();
  }
  saveTransientDraft(): void {
    this.persistCurrentExtractionState();
    if (this.currentCanvas || this.uploadedFile() || this.currentDataUrl()) this.emitFileSession();
  }
  close(): void {
    this.lifecycleHost.pendingPdfPageNavigation = null;
    if (this.uploadedFile() || this.fileName() || this.currentDataUrl() || this.remoteFileUrl() || this.stagedQuestions().length > 0) {
      if (this.fileName()) this.persistPageToSessionStorage(this.getEffectiveAssessmentId(), this.fileName(), this.currentPageNumber());
      this.persistCurrentExtractionState();
      this.emitFileSession();
      this.store.flushRemotePageSync();
    }
    this.modalNav.dismissModal('ai-question-extraction-modal');
    this.isOpen.set(false);
    this.cancelled.emit();
  }
}
