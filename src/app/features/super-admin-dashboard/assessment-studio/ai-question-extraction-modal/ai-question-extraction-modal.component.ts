import {
  Component,
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  signal,
  computed,
  input,
  output,
  model,
  inject,
  PLATFORM_ID,
  effect,
  untracked,
  viewChild,
  viewChildren,
  OnDestroy
} from '@angular/core';
import { CommonModule, isPlatformBrowser } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { AppIconComponent } from '../../../../shared/components/app-icon/app-icon.component';
import { MathVirtualKeyboardComponent } from '../../../../shared/components/math-virtual-keyboard/math-virtual-keyboard.component';
import {
  toVisualMath,
  stripLatexDelimiters,
  IVisualMathEditorTarget
} from '../../../../shared/components/math-virtual-keyboard/math-virtual-keyboard.models';
import {
  VisualMathEditorComponent,
  IVisualAtomEditRequest
} from '../../../../shared/components/visual-math-editor/visual-math-editor.component';
import { PdfPageViewerComponent } from '../../../../shared/components/pdf-page-viewer/pdf-page-viewer.component';
import { IPdfPageRenderEvent } from '../../../../shared/components/pdf-page-viewer/pdf-page-viewer.models';
import { ManualImageSlicerModalComponent } from '../../../../shared/components/manual-image-slicer-modal/manual-image-slicer-modal.component';
import { ISliceResult } from '../../../../shared/components/manual-image-slicer-modal/manual-image-slicer-modal.models';
import { cropBoundingBoxToBlob, uploadBlobToCloudinary, applyBoundingBoxPadding } from '../../../../shared/utils/box2d-cropper.util';
import {
  MAX_CLOUD_EXTRACTION_PDF_BYTES,
  downloadRemotePdfFile,
  isValidMongoObjectId,
  loadRemoteImageToCanvas,
  uploadExtractionImageToCloudinary,
  uploadExtractionPdfToCloudinary
} from '../../../../shared/utils/extraction-source-storage.util';
import { LangService } from '../../../../core/seo-theme-i18n/lang.service';
import { ModalNavigationService } from '../../../../core/services/modal-navigation.service';
import { AiExtractionSessionService } from '../../../../core/offline-db/ai-extraction-session.service';
import {
  AiExtractionMode,
  IAdminAssessmentQuestion,
  IAssessmentExtractionSource,
  ICachedFileSession,
  IStagedQuestion,
  PageScopeMode,
  toBackendExtractionSourcePayload
} from '@core/models';
import {
  IAiExtractionBackendResponse,
  IConfirmationDialogState
} from './ai-question-extraction-modal.models';

@Component({
  selector: 'app-ai-question-extraction-modal',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    AppIconComponent,
    MathVirtualKeyboardComponent,
    VisualMathEditorComponent,
    PdfPageViewerComponent,
    ManualImageSlicerModalComponent
  ],
  templateUrl: './ai-question-extraction-modal.component.html',
  styleUrl: './ai-question-extraction-modal.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class AiQuestionExtractionModalComponent implements OnDestroy {
  readonly toVisualMath = toVisualMath;
  readonly stripLatexDelimiters = stripLatexDelimiters;
  private readonly platformId = inject(PLATFORM_ID);
  private readonly http = inject(HttpClient);
  private readonly cdr = inject(ChangeDetectorRef);
  readonly langService = inject(LangService);
  readonly modalNav = inject(ModalNavigationService);
  private readonly aiExtractionSessionService = inject(AiExtractionSessionService);

  // Inputs & Two-Way Model (Bound dynamically from active assessment)
  readonly isOpen = model<boolean>(false);
  readonly assessmentId = input<string>('');
  readonly curriculum = input<string>('');
  readonly gradeLevel = input<string>('');
  readonly existingSession = input<ICachedFileSession | null>(null);
  readonly isMultiModule = input<boolean>(false);
  readonly defaultModuleIndex = input<1 | 2>(1);

  private readonly stagedByAssessment = new Map<string, IStagedQuestion[]>();
  private readonly uploadTokenByAssessment = new Map<string, number>();
  private lastAssessmentId: string | null = null;
  private wasOpen = false;
  private activeHydrationToken = 0;
  private activeCloudDownloadToken = 0;
  private pageSyncTimer: ReturnType<typeof setTimeout> | null = null;
  private lastSyncedPageKey = '';
  readonly targetModuleIndex = signal<1 | 2>(1);

  // Outputs
  readonly questionsExtracted = output<IAdminAssessmentQuestion[]>();
  readonly fileSessionCached = output<ICachedFileSession>();
  readonly extractionSourceUpdated = output<IAssessmentExtractionSource | null>();
  readonly manualSlicingRequested = output<ICachedFileSession>();
  readonly cancelled = output<void>();

  // Wizard Step State
  readonly currentStep = signal<'UPLOAD_AND_SELECT' | 'PREVIEW_AND_PAGE' | 'STAGING_REVIEW'>('UPLOAD_AND_SELECT');
  readonly extractionMode = signal<AiExtractionMode>('SMART_HYBRID');

  // File & Canvas State
  readonly uploadedFile = signal<File | null>(null);
  readonly uploadedImages = signal<Array<{ fileName: string; canvas: HTMLCanvasElement; dataUrl: string }>>([]);
  readonly fileType = signal<'pdf' | 'image' | null>(null);
  readonly fileName = signal<string>('');
  readonly isDragging = signal<boolean>(false);

  // Cross-Device Cloud Sync State (Cloudinary URLs stored in MongoDB without binary DB bloat)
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

  // Page View State
  readonly currentPageNumber = signal<number>(1);
  readonly totalPages = signal<number>(1);
  readonly currentDataUrl = signal<string | null>(null);
  currentCanvas: HTMLCanvasElement | null = null;

  // PDF Viewer ViewChild
  readonly pdfViewer = viewChild<PdfPageViewerComponent>(PdfPageViewerComponent);

  // Page Scope & Range State
  readonly maxExtractablePages = 3;
  readonly pageScopeMode = signal<PageScopeMode>('CURRENT_PAGE');
  readonly rangeStartPage = signal<number>(1);
  readonly rangeEndPage = signal<number>(1);

  readonly selectedPageCount = computed(() => {
    if (this.pageScopeMode() === 'CURRENT_PAGE') return 1;
    const start = this.rangeStartPage();
    const end = this.rangeEndPage();
    return Math.max(1, end - start + 1);
  });

  readonly minRangeEndPage = computed(() => {
    const total = Math.max(1, this.totalPages());
    return Math.max(1, Math.min(total, this.rangeStartPage()));
  });

  readonly maxRangeEndPage = computed(() => {
    const total = Math.max(1, this.totalPages());
    const start = this.minRangeEndPage();
    return Math.min(total, start + this.maxExtractablePages - 1);
  });

  readonly isRangeValid = computed(() => {
    if (this.pageScopeMode() === 'CURRENT_PAGE') return true;
    const total = Math.max(1, this.totalPages());
    const start = this.rangeStartPage();
    const end = this.rangeEndPage();
    return (
      start >= 1 &&
      start <= total &&
      end >= start &&
      end <= total &&
      end - start + 1 <= this.maxExtractablePages
    );
  });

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

  private readonly fallbackDraftId = 'draft_asm_' + Math.random().toString(36).substring(2, 9);

  getEffectiveAssessmentId(): string {
    return (this.assessmentId() || '').trim() || this.fallbackDraftId;
  }

  private getStorageKey(assessmentId: string, fileName: string): string {
    const aid = (assessmentId || '').trim() || this.fallbackDraftId;
    const cleanFile = (fileName || '').replace(/[^a-zA-Z0-9_-]/g, '_');
    return `spider_math_pdf_page_${aid}_${cleanFile}`;
  }

  persistPageToSessionStorage(assessmentId: string, fileName: string, page: number): void {
    if (!isPlatformBrowser(this.platformId) || !fileName) return;
    try {
      const key = this.getStorageKey(assessmentId, fileName);
      sessionStorage.setItem(key, JSON.stringify({
        assessmentId: (assessmentId || '').trim() || this.fallbackDraftId,
        fileName,
        lastPage: page,
        updatedAt: Date.now()
      }));
    } catch {
      // ignore storage write errors
    }
  }

  getStoredPageFromSessionStorage(assessmentId: string, fileName: string): number | null {
    if (!isPlatformBrowser(this.platformId) || !fileName) return null;
    try {
      const key = this.getStorageKey(assessmentId, fileName);
      const raw = sessionStorage.getItem(key);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed.lastPage === 'number' && parsed.lastPage >= 1) {
        return parsed.lastPage;
      }
    } catch {
      // ignore
    }
    return null;
  }

  setPageScopeMode(mode: PageScopeMode): void {
    this.pageScopeMode.set(mode);
    if (mode === 'PAGE_RANGE') {
      const cur = this.currentPageNumber();
      const total = Math.max(1, this.totalPages());
      this.rangeStartPage.set(cur);
      this.rangeEndPage.set(Math.min(total, cur + 1));
    }
  }

  onStartPageInput(rawVal: any): void {
    const str = String(rawVal ?? '').trim();
    if (!str) return;
    const val = parseInt(str, 10);
    if (isNaN(val)) return;
    this.rangeStartPage.set(val);
  }

  onStartPageChanged(rawVal: any, inputEl?: HTMLInputElement): void {
    const total = Math.max(1, this.totalPages());
    let val = parseInt(rawVal, 10);
    if (isNaN(val)) val = 1;
    val = Math.max(1, Math.min(total, val));
    this.rangeStartPage.set(val);
    if (this.rangeEndPage() < val) {
      this.rangeEndPage.set(val);
    }
    if (inputEl) {
      inputEl.value = String(val);
    }
  }

  onEndPageInput(rawVal: any): void {
    const str = String(rawVal ?? '').trim();
    if (!str) return;
    const val = parseInt(str, 10);
    if (isNaN(val)) return;
    this.rangeEndPage.set(val);
  }

  onEndPageChanged(rawVal: any, inputEl?: HTMLInputElement): void {
    const total = Math.max(1, this.totalPages());
    let val = parseInt(rawVal, 10);
    if (isNaN(val)) val = this.rangeStartPage();
    val = Math.max(this.rangeStartPage(), Math.min(total, val));
    this.rangeEndPage.set(val);
    if (inputEl) {
      inputEl.value = String(val);
    }
  }

  onPdfPageChanged(page: number): void {
    this.currentPageNumber.set(page);
    this.persistPageToSessionStorage(this.getEffectiveAssessmentId(), this.fileName(), page);
    this.emitFileSession();
    this.persistCurrentExtractionState();
    this.scheduleRemotePageSync();
  }

  // Extraction & Staging State
  readonly isProcessing = signal<boolean>(false);
  readonly processingMessage = signal<string>('');
  readonly errorMessage = signal<string | null>(null);
  readonly stagedQuestions = signal<IStagedQuestion[]>([]);
  readonly isInserting = signal<boolean>(false);
  readonly confirmationDialog = signal<IConfirmationDialogState | null>(null);

  // Slicer Modal State for Staging
  readonly isSlicerOpen = signal<boolean>(false);
  readonly activeSlicingQuestion = signal<IStagedQuestion | null>(null);
  readonly slicerInitialBox2d = signal<[number, number, number, number] | null>(null);

  // Custom API Key Override State
  readonly isApiKeyCollapsed = signal<boolean>(true);
  readonly customApiKey = signal<string>('');

  onCustomApiKeyChanged(value: string): void {
    const trimmed = (value || '').trim();
    this.customApiKey.set(trimmed);
    if (isPlatformBrowser(this.platformId)) {
      if (trimmed) {
        localStorage.setItem('spider_math_gemini_api_key', trimmed);
      } else {
        localStorage.removeItem('spider_math_gemini_api_key');
      }
    }
  }

  // Virtual Math Keyboard State
  readonly isMathKeyboardOpen = signal<boolean>(false);
  readonly mathKeyboardRef = viewChild(MathVirtualKeyboardComponent);
  readonly visualEditors = viewChildren(VisualMathEditorComponent);
  readonly activeMathKeyboardInput = signal<HTMLInputElement | HTMLTextAreaElement | IVisualMathEditorTarget | null>(null);

  // Computed Values
  readonly selectedCount = computed(() => this.stagedQuestions().filter((q) => q.checked).length);
  readonly allChecked = computed(() => {
    const list = this.stagedQuestions();
    return list.length > 0 && list.every((q) => q.checked);
  });

  constructor() {
    if (isPlatformBrowser(this.platformId)) {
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

      untracked(() => {
        if (open) {
          const justOpened = !this.wasOpen;
          this.wasOpen = true;
          this.modalNav.registerModal({
            id: 'ai-question-extraction-modal',
            saveDraft: () => this.saveTransientDraft(),
            close: () => this.close()
          });

          const effId = this.getEffectiveAssessmentId();
          const syncPersisted = this.aiExtractionSessionService.getSessionSync(effId);

          if (justOpened || this.lastAssessmentId !== currentId) {
            this.targetModuleIndex.set(isMultiMod ? (defaultMod === 2 ? 2 : 1) : 1);
          } else if (!isMultiMod) {
            this.targetModuleIndex.set(1);
          }

          if (this.lastAssessmentId !== currentId) {
            this.lastAssessmentId = currentId;
            this.activeHydrationToken++;
            this.activeCloudDownloadToken++;
            this.clearPendingPageSync();
            this.lastSyncedPageKey = '';
            this.uploadedFile.set(null);
            this.uploadedImages.set([]);
            this.fileType.set(null);
            this.fileName.set('');
            this.currentPageNumber.set(1);
            this.totalPages.set(1);
            this.currentDataUrl.set(null);
            this.currentCanvas = null;
            this.errorMessage.set(null);
            this.remoteFileUrl.set(null);
            this.remoteFileUrls.set([]);
            this.remoteFileNames.set([]);
            this.remotePublicId.set(null);
            this.remotePublicIds.set([]);
            this.remoteResourceType.set(undefined);
            this.remoteUpdatedAt.set(null);
            this.isUploadingRemoteFile.set(false);
            this.isDownloadingRemoteFile.set(false);
            this.remoteSyncWarning.set(null);
            this.remoteDownloadError.set(null);
            this.pageScopeMode.set('CURRENT_PAGE');
            this.rangeStartPage.set(1);
            this.rangeEndPage.set(1);

            const memoryStaged = this.stagedByAssessment.get(effId);
            const effectiveSession: ICachedFileSession | null =
              session || (syncPersisted ? this.aiExtractionSessionService.toCachedFileSession(syncPersisted) : null);
            const restoredStaged =
              memoryStaged && memoryStaged.length > 0
                ? memoryStaged
                : (syncPersisted?.stagedQuestions || effectiveSession?.stagedQuestions || []);
            this.stagedQuestions.set(restoredStaged);

            if (effectiveSession) {
              this.restoreCachedSession(effectiveSession);
              const preferredStep = syncPersisted?.currentStep;
              if (restoredStaged.length > 0 && preferredStep !== 'PREVIEW_AND_PAGE') {
                this.currentStep.set('STAGING_REVIEW');
              } else {
                this.currentStep.set('PREVIEW_AND_PAGE');
              }
              void this.rebuildOrHydrateSession(effectiveSession);
            } else {
              this.currentStep.set(restoredStaged.length > 0 ? 'STAGING_REVIEW' : 'UPLOAD_AND_SELECT');
              this.hydrateFromIndexedDb(effId, this.activeHydrationToken);
            }
          } else if (justOpened) {
            // Reopening the modal for the same assessment
            const memoryStaged = this.stagedByAssessment.get(effId);
            if (this.stagedQuestions().length === 0 && memoryStaged && memoryStaged.length > 0) {
              this.stagedQuestions.set(memoryStaged);
            }

            const effectiveSession: ICachedFileSession | null =
              session || (syncPersisted ? this.aiExtractionSessionService.toCachedFileSession(syncPersisted) : null);

            if (this.stagedQuestions().length === 0 && syncPersisted?.stagedQuestions?.length) {
              this.stagedQuestions.set(syncPersisted.stagedQuestions);
            }

            const needsPdfBinaryRecovery = Boolean(
              effectiveSession &&
              effectiveSession.fileType === 'pdf' &&
              !this.uploadedFile() &&
              (effectiveSession.file || effectiveSession.remoteFileUrl)
            );
            const needsImageRecovery = Boolean(
              effectiveSession &&
              effectiveSession.fileType === 'image' &&
              this.uploadedImages().length === 0 &&
              !this.currentCanvas &&
              (effectiveSession.dataUrl || effectiveSession.uploadedImages?.length || effectiveSession.remoteFileUrl || effectiveSession.remoteFileUrls?.length)
            );

            if (
              effectiveSession &&
              ((!this.uploadedFile() && !this.currentCanvas && !this.currentDataUrl()) ||
                needsPdfBinaryRecovery ||
                needsImageRecovery)
            ) {
              this.restoreCachedSession(effectiveSession);
              void this.rebuildOrHydrateSession(effectiveSession);
            } else if (session?.pageNumber) {
              this.currentPageNumber.set(session.pageNumber);
            } else {
              const storedPage = this.getStoredPageFromSessionStorage(effId, this.fileName());
              if (storedPage) {
                this.currentPageNumber.set(storedPage);
              }
            }

            const preferredStep = syncPersisted?.currentStep;
            if (this.stagedQuestions().length > 0 && preferredStep !== 'PREVIEW_AND_PAGE') {
              this.currentStep.set('STAGING_REVIEW');
            } else if (this.canPreviewPage()) {
              this.currentStep.set('PREVIEW_AND_PAGE');
            } else {
              this.hydrateFromIndexedDb(effId, ++this.activeHydrationToken);
            }
          } else if (
            session &&
            !this.canPreviewPage() &&
            this.stagedQuestions().length === 0 &&
            this.currentStep() === 'UPLOAD_AND_SELECT'
          ) {
            // Hydrate late-arriving async parent session only while still idle on Step 1
            this.restoreCachedSession(session);
            const staged = session.stagedQuestions || [];
            if (staged.length > 0) {
              this.stagedQuestions.set(staged);
              this.currentStep.set('STAGING_REVIEW');
            } else {
              this.currentStep.set('PREVIEW_AND_PAGE');
            }
            void this.rebuildOrHydrateSession(session);
          }
        } else {
          this.wasOpen = false;
        }
      });
    });
  }

  private async hydrateFromIndexedDb(effId: string, token: number): Promise<void> {
    const record = await this.aiExtractionSessionService.getSession(effId);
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

    const cachedSession = this.aiExtractionSessionService.toCachedFileSession(record);
    const staged = record.stagedQuestions || [];
    if (staged.length > 0) {
      this.stagedByAssessment.set(effId, staged);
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
      await this.rebuildOrHydrateSession(cachedSession);
    }

    if (staged.length > 0) {
      this.currentStep.set('STAGING_REVIEW');
    } else if (this.canPreviewPage()) {
      this.currentStep.set('PREVIEW_AND_PAGE');
    }

    if (this.uploadedFile() || this.currentDataUrl() || this.currentCanvas || this.remoteFileUrl()) {
      this.emitFileSession();
    }
    this.cdr.markForCheck();
  }

  private async rebuildOrHydrateSession(session: ICachedFileSession): Promise<void> {
    if (session.fileType === 'image') {
      await this.rebuildSessionCanvases(session);
      const needsRemoteImages =
        this.uploadedImages().length === 0 &&
        !this.currentCanvas &&
        Boolean(session.remoteFileUrls?.length || session.remoteFileUrl);
      if (needsRemoteImages) {
        await this.hydrateRemoteExtractionSource(session);
      }
      return;
    }

    // PDF: if local binary is missing (other device OR old fallback cache), download full multi-page PDF from Cloudinary
    if (!this.uploadedFile() && (session.remoteFileUrl || this.remoteFileUrl())) {
      await this.hydrateRemoteExtractionSource(session);
    }
  }

  ngOnDestroy(): void {
    this.clearPendingPageSync();
    this.modalNav.dismissModalWithoutHistoryBack('ai-question-extraction-modal');
  }

  private clearPendingPageSync(): void {
    if (this.pageSyncTimer) {
      clearTimeout(this.pageSyncTimer);
      this.pageSyncTimer = null;
    }
  }

  private nextUploadTokenFor(asmId: string): number {
    const cleanId = (asmId || '').trim() || this.getEffectiveAssessmentId();
    const next = (this.uploadTokenByAssessment.get(cleanId) || 0) + 1;
    this.uploadTokenByAssessment.set(cleanId, next);
    return next;
  }

  private async syncCompletedUploadForBackgroundAssessment(
    asmId: string,
    fallbackSource: IAssessmentExtractionSource
  ): Promise<void> {
    let finalSource = fallbackSource;
    try {
      const existingRecord = await this.aiExtractionSessionService.getSession(asmId);
      if (existingRecord) {
        const mergedTotal = Math.max(1, existingRecord.totalPages || fallbackSource.totalPages || 1);
        const mergedPage = Math.max(1, Math.min(mergedTotal, existingRecord.pageNumber || fallbackSource.pageNumber || 1));
        finalSource = {
          ...fallbackSource,
          fileName: existingRecord.fileName || fallbackSource.fileName,
          pageNumber: mergedPage,
          totalPages: mergedTotal
        };
        await this.aiExtractionSessionService.saveSession({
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
    this.patchExtractionSourceToBackend(asmId, finalSource);
  }

  buildCurrentExtractionSource(): IAssessmentExtractionSource | null {
    const fUrl = this.remoteFileUrl();
    const fUrls = this.remoteFileUrls();
    const primaryUrl = fUrl || fUrls[0] || '';
    if (!primaryUrl) return null;

    const fType: 'pdf' | 'image' = this.fileType() === 'image' ? 'image' : 'pdf';
    const total = Math.max(1, this.totalPages(), fType === 'image' ? fUrls.length : 1);
    const page = Math.max(1, Math.min(total, this.currentPageNumber()));

    return {
      fileUrl: primaryUrl,
      ...(fType === 'image' && fUrls.length > 0 ? { fileUrls: [...fUrls] } : {}),
      ...(fType === 'image' && this.remoteFileNames().length > 0 ? { fileNames: [...this.remoteFileNames()] } : {}),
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

  private patchExtractionSourceToBackend(asmId: string, source: IAssessmentExtractionSource): void {
    if (!isValidMongoObjectId(asmId) || !source?.fileUrl) return;
    const payload = toBackendExtractionSourcePayload(source);
    if (!payload) return;

    const syncKey = `${asmId}:${source.fileUrl}:${source.pageNumber}:${source.totalPages}`;
    if (this.lastSyncedPageKey === syncKey) return;
    this.lastSyncedPageKey = syncKey;

    this.http
      .patch<{ success: boolean; data: any }>(`/api/v1/admin/assessments/${asmId}/extraction-source`, {
        extraction_source: payload
      })
      .subscribe({
        next: () => {},
        error: () => {
          if (this.lastSyncedPageKey === syncKey) {
            this.lastSyncedPageKey = '';
          }
        }
      });
  }

  private scheduleRemotePageSync(): void {
    const asmId = (this.assessmentId() || '').trim();
    const source = this.buildCurrentExtractionSource();
    if (!source) return;

    this.extractionSourceUpdated.emit(source);
    if (!isValidMongoObjectId(asmId)) return;

    this.clearPendingPageSync();
    this.pageSyncTimer = setTimeout(() => {
      this.pageSyncTimer = null;
      const latest = this.buildCurrentExtractionSource();
      if (latest && (this.assessmentId() || '').trim() === asmId) {
        this.patchExtractionSourceToBackend(asmId, latest);
      }
    }, 1200);
  }

  private flushRemotePageSync(): void {
    this.clearPendingPageSync();
    const asmId = (this.assessmentId() || '').trim();
    const source = this.buildCurrentExtractionSource();
    if (source && isValidMongoObjectId(asmId)) {
      this.extractionSourceUpdated.emit(source);
      this.patchExtractionSourceToBackend(asmId, source);
    }
  }

  private async syncLocalPdfToCloud(file: File, asmId: string): Promise<void> {
    if (!isPlatformBrowser(this.platformId) || !isValidMongoObjectId(asmId)) return;

    const token = this.nextUploadTokenFor(asmId);
    const initialFileName = file.name || this.fileName() || 'document.pdf';
    const initialPageNumber = Math.max(1, this.currentPageNumber());
    const initialTotalPages = Math.max(1, this.totalPages());
    this.remoteSyncWarning.set(null);

    if (file.size > MAX_CLOUD_EXTRACTION_PDF_BYTES) {
      this.remoteSyncWarning.set(
        this.langService.isArabic()
          ? 'حجم ملف PDF يتجاوز 10 ميجابايت؛ سيتم حفظه محلياً على هذا الجهاز فقط ولن يتزامن مع الأجهزة الأخرى.'
          : 'PDF exceeds the 10MB cloud sync limit; saved locally on this device only.'
      );
      this.cdr.markForCheck();
      return;
    }

    this.isUploadingRemoteFile.set(true);
    this.cdr.markForCheck();

    try {
      const uploaded = await uploadExtractionPdfToCloudinary(file, this.http);
      if (token !== this.uploadTokenByAssessment.get(asmId)) {
        return;
      }

      const nowIso = new Date().toISOString();
      const isStillActive = (this.assessmentId() || '').trim() === asmId;

      if (!isStillActive) {
        await this.syncCompletedUploadForBackgroundAssessment(asmId, {
          fileUrl: uploaded.fileUrl,
          publicId: uploaded.publicId,
          ...(uploaded.publicId ? { publicIds: [uploaded.publicId] } : {}),
          resourceType: 'raw',
          fileName: initialFileName,
          fileType: 'pdf',
          pageNumber: initialPageNumber,
          totalPages: initialTotalPages,
          updatedAt: nowIso
        });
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
        this.extractionSourceUpdated.emit(source);
        this.patchExtractionSourceToBackend(asmId, source);
      }
      this.emitFileSession();
      this.persistCurrentExtractionState();
    } catch {
      if (token !== this.uploadTokenByAssessment.get(asmId) || (this.assessmentId() || '').trim() !== asmId) return;
      this.remoteSyncWarning.set(
        this.langService.isArabic()
          ? 'تعذر رفع ملف PDF للسحابة حالياً؛ تم حفظه على هذا الجهاز ويمكنك استخراج الأسئلة بشكل طبيعي.'
          : 'Cloud sync failed for this PDF; saved locally on this device so you can keep extracting.'
      );
    } finally {
      if (token === this.uploadTokenByAssessment.get(asmId) && (this.assessmentId() || '').trim() === asmId) {
        this.isUploadingRemoteFile.set(false);
        this.cdr.markForCheck();
      }
    }
  }

  private async syncLocalImagesToCloud(
    items: Array<{ fileName: string; canvas: HTMLCanvasElement; dataUrl: string }>,
    asmId: string
  ): Promise<void> {
    if (!isPlatformBrowser(this.platformId) || !isValidMongoObjectId(asmId) || items.length === 0) return;

    const token = this.nextUploadTokenFor(asmId);
    const initialDisplayName = this.fileName() || items[0]?.fileName || 'image.webp';
    this.remoteSyncWarning.set(null);
    this.isUploadingRemoteFile.set(true);
    this.cdr.markForCheck();

    try {
      const uploadedUrls: string[] = [];
      const uploadedPublicIds: string[] = [];
      const uploadedNames: string[] = [];

      for (const item of items) {
        const uploaded = await uploadExtractionImageToCloudinary(item.canvas, this.http);
        if (token !== this.uploadTokenByAssessment.get(asmId)) {
          return;
        }
        uploadedUrls.push(uploaded.fileUrl);
        if (uploaded.publicId) uploadedPublicIds.push(uploaded.publicId);
        uploadedNames.push(item.fileName || 'image.webp');
      }

      const nowIso = new Date().toISOString();
      const isStillActive = (this.assessmentId() || '').trim() === asmId;

      if (!isStillActive) {
        await this.syncCompletedUploadForBackgroundAssessment(asmId, {
          fileUrl: uploadedUrls[0] || '',
          fileUrls: uploadedUrls,
          fileNames: uploadedNames,
          publicId: uploadedPublicIds[0] || null,
          ...(uploadedPublicIds.length > 0 ? { publicIds: uploadedPublicIds } : {}),
          resourceType: 'image',
          fileName: initialDisplayName,
          fileType: 'image',
          pageNumber: 1,
          totalPages: uploadedUrls.length,
          updatedAt: nowIso
        });
        return;
      }

      this.remoteFileUrl.set(uploadedUrls[0] || null);
      this.remoteFileUrls.set(uploadedUrls);
      this.remoteFileNames.set(uploadedNames);
      this.remotePublicId.set(uploadedPublicIds[0] || null);
      this.remotePublicIds.set(uploadedPublicIds);
      this.remoteResourceType.set('image');
      this.remoteUpdatedAt.set(nowIso);
      this.remoteSyncWarning.set(null);

      const source = this.buildCurrentExtractionSource();
      if (source) {
        this.extractionSourceUpdated.emit(source);
        this.patchExtractionSourceToBackend(asmId, source);
      }
      this.emitFileSession();
      this.persistCurrentExtractionState();
    } catch {
      if (token !== this.uploadTokenByAssessment.get(asmId) || (this.assessmentId() || '').trim() !== asmId) return;
      this.remoteSyncWarning.set(
        this.langService.isArabic()
          ? 'تعذر مزامنة الصور مع السحابة حالياً؛ تم حفظها على هذا الجهاز فقط.'
          : 'Cloud sync failed for images; saved locally on this device only.'
      );
    } finally {
      if (token === this.uploadTokenByAssessment.get(asmId) && (this.assessmentId() || '').trim() === asmId) {
        this.isUploadingRemoteFile.set(false);
        this.cdr.markForCheck();
      }
    }
  }

  async hydrateRemoteExtractionSource(session?: ICachedFileSession | null): Promise<void> {
    if (!isPlatformBrowser(this.platformId)) return;

    const fType = session?.fileType || this.fileType() || 'pdf';
    const primaryUrl = session?.remoteFileUrl || this.remoteFileUrl();
    const urlsList =
      session?.remoteFileUrls && session.remoteFileUrls.length > 0
        ? session.remoteFileUrls
        : this.remoteFileUrls().length > 0
          ? this.remoteFileUrls()
          : primaryUrl
            ? [primaryUrl]
            : [];
    const publicId = session?.remotePublicId ?? this.remotePublicId();
    const fName = session?.fileName || this.fileName() || (fType === 'pdf' ? 'document.pdf' : 'image.webp');
    const effId = this.getEffectiveAssessmentId();

    if (fType === 'pdf' && !primaryUrl) return;
    if (fType === 'image' && urlsList.length === 0) return;

    const token = ++this.activeCloudDownloadToken;
    this.isDownloadingRemoteFile.set(true);
    this.remoteDownloadError.set(null);
    this.cdr.markForCheck();

    try {
      if (fType === 'pdf' && primaryUrl) {
        const downloadedPdf = await downloadRemotePdfFile(primaryUrl, fName, publicId, this.http);
        if (token !== this.activeCloudDownloadToken || this.getEffectiveAssessmentId() !== effId) {
          return;
        }
        this.uploadedFile.set(downloadedPdf);
        this.remoteDownloadError.set(null);
        this.emitFileSession();
        this.persistCurrentExtractionState();
      } else if (fType === 'image' && urlsList.length > 0) {
        const names = session?.remoteFileNames || this.remoteFileNames();
        const rebuilt: Array<{ fileName: string; canvas: HTMLCanvasElement; dataUrl: string }> = [];
        for (let i = 0; i < urlsList.length; i++) {
          const loaded = await loadRemoteImageToCanvas(urlsList[i], names[i] || `page_${i + 1}.webp`);
          if (token !== this.activeCloudDownloadToken || this.getEffectiveAssessmentId() !== effId) {
            return;
          }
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
          this.emitFileSession();
          this.persistCurrentExtractionState();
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
        this.cdr.markForCheck();
      }
    }
  }

  retryRemoteDownload(): void {
    void this.hydrateRemoteExtractionSource(null);
  }

  private async createCanvasFromDataUrl(dataUrl: string): Promise<HTMLCanvasElement | null> {
    if (!isPlatformBrowser(this.platformId) || !dataUrl || !dataUrl.startsWith('data:image/')) {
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

  private async rebuildSessionCanvases(session: ICachedFileSession): Promise<void> {
    if (session.fileType !== 'image') return;

    if (session.uploadedImages && session.uploadedImages.length > 0) {
      const rebuilt: Array<{ fileName: string; canvas: HTMLCanvasElement; dataUrl: string }> = [];
      for (const entry of session.uploadedImages) {
        const canvas = await this.createCanvasFromDataUrl(entry.dataUrl);
        if (canvas) {
          rebuilt.push({ fileName: entry.fileName, canvas, dataUrl: entry.dataUrl });
        }
      }
      if (rebuilt.length > 0) {
        this.uploadedImages.set(rebuilt);
        const pageIdx = Math.max(0, Math.min(rebuilt.length - 1, this.currentPageNumber() - 1));
        this.currentCanvas = rebuilt[pageIdx].canvas;
        this.currentDataUrl.set(rebuilt[pageIdx].dataUrl);
        this.emitFileSession();
        this.cdr.markForCheck();
      }
    } else if (session.dataUrl && !this.currentCanvas) {
      const canvas = await this.createCanvasFromDataUrl(session.dataUrl);
      if (canvas) {
        this.currentCanvas = canvas;
        this.uploadedImages.set([{ fileName: session.fileName || 'image.png', canvas, dataUrl: session.dataUrl }]);
        this.emitFileSession();
        this.cdr.markForCheck();
      }
    }
  }

  persistCurrentExtractionState(): void {
    const aid = this.getEffectiveAssessmentId();
    const stagedCopy = this.stagedQuestions().map((q) => ({
      ...q,
      options: Array.isArray(q.options) ? [...q.options] : ['', '', '', ''],
      acceptedAnswers: Array.isArray(q.acceptedAnswers) ? [...q.acceptedAnswers] : undefined,
      accepted_answers: Array.isArray(q.accepted_answers) ? [...q.accepted_answers] : undefined,
      box_2d: Array.isArray(q.box_2d) ? ([...q.box_2d] as [number, number, number, number]) : undefined
    }));
    if (aid) {
      this.stagedByAssessment.set(aid, stagedCopy);
    }

    const fName = this.fileName();
    const f = this.uploadedFile();
    const dUrl = this.currentDataUrl();
    const imgs = this.uploadedImages();
    const rUrl = this.remoteFileUrl();
    const rUrls = this.remoteFileUrls();

    if (!aid || (!fName && !f && !dUrl && imgs.length === 0 && !rUrl && rUrls.length === 0 && stagedCopy.length === 0)) {
      return;
    }

    void this.aiExtractionSessionService.saveSession({
      assessmentId: aid,
      fileName: fName,
      fileType: this.fileType() || 'pdf',
      fileBlob: f,
      fileMimeType: f?.type || (this.fileType() === 'image' ? 'image/webp' : 'application/pdf'),
      uploadedImages: imgs.map((img) => ({ fileName: img.fileName, dataUrl: img.dataUrl })),
      pageNumber: this.currentPageNumber(),
      totalPages: this.totalPages(),
      currentDataUrl: dUrl,
      lastSelectedRange: {
        startPage: this.rangeStartPage(),
        endPage: this.rangeEndPage()
      },
      pageScopeMode: this.pageScopeMode(),
      extractionMode: this.extractionMode(),
      stagedQuestions: stagedCopy,
      targetModuleIndex: this.targetModuleIndex(),
      currentStep: this.currentStep(),
      remoteFileUrl: rUrl,
      remoteFileUrls: rUrls.length > 0 ? [...rUrls] : undefined,
      remoteFileNames: this.remoteFileNames().length > 0 ? [...this.remoteFileNames()] : undefined,
      remotePublicId: this.remotePublicId(),
      remotePublicIds: this.remotePublicIds().length > 0 ? [...this.remotePublicIds()] : undefined,
      remoteResourceType: this.remoteResourceType(),
      remoteUpdatedAt: this.remoteUpdatedAt(),
      updatedAt: Date.now()
    });
  }

  private restoreCachedSession(session: ICachedFileSession): void {
    this.fileName.set(session.fileName);
    this.fileType.set(session.fileType);
    const hasExplicitTotal = typeof session.totalPages === 'number' && session.totalPages >= 1;
    let pageNum = Math.max(1, Number(session.pageNumber) || 1);
    const storedPage = this.getStoredPageFromSessionStorage(this.getEffectiveAssessmentId(), session.fileName);
    // Only fall back to tab-local sessionStorage when the merged session is still on page 1 and not carrying a newer synced page
    if (storedPage && storedPage > 1 && pageNum <= 1 && !session.remoteUpdatedAt) {
      pageNum = storedPage;
    }
    if (hasExplicitTotal) {
      pageNum = Math.max(1, Math.min(session.totalPages!, pageNum));
      this.totalPages.set(session.totalPages!);
    }
    this.currentPageNumber.set(pageNum);
    this.currentCanvas = session.canvas;
    this.currentDataUrl.set(session.dataUrl);
    if (session.pageScopeMode) {
      this.pageScopeMode.set(session.pageScopeMode);
    }
    if (session.extractionMode) {
      this.extractionMode.set(session.extractionMode);
    }
    if (session.lastSelectedRange) {
      const maxTotal = session.totalPages || Math.max(this.totalPages(), session.lastSelectedRange.endPage, session.pageNumber || 1);
      const clampedStart = Math.max(1, Math.min(maxTotal, session.lastSelectedRange.startPage));
      const clampedEnd = Math.max(
        clampedStart,
        Math.min(maxTotal, clampedStart + this.maxExtractablePages - 1, session.lastSelectedRange.endPage)
      );
      this.rangeStartPage.set(clampedStart);
      this.rangeEndPage.set(clampedEnd);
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
    const rawAsmId = (this.assessmentId() || '').trim();
    if (primaryRemote && isValidMongoObjectId(rawAsmId)) {
      const restoredTotal = Math.max(
        1,
        this.totalPages(),
        session.fileType === 'image' ? (session.remoteFileUrls?.length || 1) : 1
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

  // --- File Drag & Drop / Selection ---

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
    if (files && files.length > 0) {
      void this.ingestUserSelectedFiles(Array.from(files));
    }
  }

  onFileInputChanged(event: Event): void {
    const inputEl = event.target as HTMLInputElement;
    if (inputEl.files && inputEl.files.length > 0) {
      const selected = Array.from(inputEl.files);
      try {
        inputEl.value = '';
      } catch {
        // Ignore browsers that restrict programmatic clearing of file input
      }
      void this.ingestUserSelectedFiles(selected);
    }
  }

  private detectFileKindFromBytes(bytes: Uint8Array): { kind: 'pdf' | 'image' | 'unknown'; mime?: string; ext?: string } {
    if (!bytes || bytes.length < 4) {
      return { kind: 'unknown' };
    }

    // PDF magic header (%PDF-) within the first 1024 bytes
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

    // PNG: 89 50 4E 47
    if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4E && bytes[3] === 0x47) {
      return { kind: 'image', mime: 'image/png', ext: '.png' };
    }

    // JPEG: FF D8 FF
    if (bytes[0] === 0xFF && bytes[1] === 0xD8 && bytes[2] === 0xFF) {
      return { kind: 'image', mime: 'image/jpeg', ext: '.jpg' };
    }

    // WebP: RIFF....WEBP
    if (
      bytes.length >= 12 &&
      bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46 &&
      bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50
    ) {
      return { kind: 'image', mime: 'image/webp', ext: '.webp' };
    }

    // BMP: 42 4D
    if (bytes[0] === 0x42 && bytes[1] === 0x4D) {
      return { kind: 'image', mime: 'image/bmp', ext: '.bmp' };
    }

    // GIF: 47 49 46 38
    if (bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x38) {
      return { kind: 'image', mime: 'image/gif', ext: '.gif' };
    }

    return { kind: 'unknown' };
  }

  private readFileToArrayBuffer(file: Blob): Promise<ArrayBuffer> {
    if (typeof file.arrayBuffer === 'function') {
      return file.arrayBuffer().catch(() => this.readBlobViaFileReader(file));
    }
    return this.readBlobViaFileReader(file);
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

  /**
   * Immediately materializes selected files (including Android/iOS Google Drive content:// URIs)
   * into in-memory File objects and sniffs magic bytes when cloud providers omit MIME types or extensions.
   */
  async ingestUserSelectedFiles(files: File[]): Promise<void> {
    if (!files || files.length === 0) return;

    this.errorMessage.set(null);
    this.isProcessing.set(true);
    this.processingMessage.set(
      this.langService.isArabic()
        ? 'جاري قراءة الملف وتجهيزه...'
        : 'Reading and preparing file...'
    );

    try {
      const materialized: File[] = [];

      for (const rawFile of files) {
        const buffer = await this.readFileToArrayBuffer(rawFile);
        if (!buffer || buffer.byteLength === 0) {
          throw new Error('EMPTY_CLOUD_FILE');
        }

        const sniffed = this.detectFileKindFromBytes(new Uint8Array(buffer));
        const rawMime = (rawFile.type || '').toLowerCase();
        const isAmbiguousMime = !rawMime || rawMime === 'application/octet-stream' || rawMime === 'binary/octet-stream';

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

        const safeFile = new File([buffer], resolvedName, {
          type: resolvedMime,
          lastModified: rawFile.lastModified || Date.now()
        });
        materialized.push(safeFile);
      }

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
    if (list.length === 0) return;

    const imageFiles = list.filter((f) => f.type.startsWith('image/') || /\.(png|jpe?g|webp|bmp|gif)$/i.test(f.name));
    if (imageFiles.length > 1) {
      this.processMultipleImages(imageFiles);
      return;
    }

    if (list.length > 1 && imageFiles.length === 1) {
      this.handleSelectedFile(imageFiles[0]);
      return;
    }

    this.handleSelectedFile(list[0]);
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
      this.totalPages.set(1);
    }
    const storedPage = this.getStoredPageFromSessionStorage(this.getEffectiveAssessmentId(), file.name);
    if (storedPage && storedPage >= 1) {
      this.currentPageNumber.set(storedPage);
    } else if (isDifferentFile) {
      this.currentPageNumber.set(1);
    }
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
      this.nextUploadTokenFor(this.getEffectiveAssessmentId());
      this.activeCloudDownloadToken++;
      this.remoteFileUrl.set(null);
      this.remoteFileUrls.set([]);
      this.remoteFileNames.set([]);
      this.remotePublicId.set(null);
      this.remotePublicIds.set([]);
      this.remoteResourceType.set('raw');
      this.remoteUpdatedAt.set(null);
      this.remoteSyncWarning.set(null);
      this.remoteDownloadError.set(null);
      this.lastSyncedPageKey = '';
      this.fileType.set('pdf');
      this.currentStep.set('PREVIEW_AND_PAGE');
      this.emitFileSession();
      this.persistCurrentExtractionState();
      const rawAsmId = (this.assessmentId() || '').trim();
      if (isValidMongoObjectId(rawAsmId)) {
        void this.syncLocalPdfToCloud(file, rawAsmId);
      }
    } else if (isImg) {
      this.fileType.set('image');
      this.processImageFile(file);
    } else {
      this.errorMessage.set(
        this.langService.isArabic()
          ? 'صيغة غير مدعومة. اختر PDF أو صورة (PNG, JPG, WebP).'
          : 'Unsupported format. Choose PDF or image (PNG, JPG, WebP).'
      );
    }
  }

  private async loadImageFileToCanvas(file: File): Promise<{ fileName: string; canvas: HTMLCanvasElement; dataUrl: string }> {
    const rawDataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as string);
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });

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

  private async processMultipleImages(files: File[]): Promise<void> {
    if (!isPlatformBrowser(this.platformId)) return;

    this.errorMessage.set(null);
    this.isProcessing.set(true);
    this.processingMessage.set(
      this.langService.isArabic()
        ? `جاري تجهيز ${files.length} صور...`
        : `Processing ${files.length} images...`
    );

    try {
      const capped = files.slice(0, 10);
      const items: Array<{ fileName: string; canvas: HTMLCanvasElement; dataUrl: string }> = [];
      for (const f of capped) {
        items.push(await this.loadImageFileToCanvas(f));
      }

      if (items.length === 0) return;

      this.uploadedFile.set(capped[0]);
      this.uploadedImages.set(items);
      this.fileType.set('image');
      this.fileName.set(
        this.langService.isArabic()
          ? `${items[0].fileName} (+${items.length - 1} صور)`
          : `${items[0].fileName} (+${items.length - 1} images)`
      );
      this.totalPages.set(items.length);
      this.currentPageNumber.set(1);
      this.currentCanvas = items[0].canvas;
      this.currentDataUrl.set(items[0].dataUrl);
      this.pageScopeMode.set('PAGE_RANGE');
      this.rangeStartPage.set(1);
      this.rangeEndPage.set(Math.min(items.length, this.maxExtractablePages));
      this.nextUploadTokenFor(this.getEffectiveAssessmentId());
      this.activeCloudDownloadToken++;
      this.remoteFileUrl.set(null);
      this.remoteFileUrls.set([]);
      this.remoteFileNames.set([]);
      this.remotePublicId.set(null);
      this.remotePublicIds.set([]);
      this.remoteResourceType.set('image');
      this.remoteUpdatedAt.set(null);
      this.remoteSyncWarning.set(null);
      this.remoteDownloadError.set(null);
      this.lastSyncedPageKey = '';
      this.currentStep.set('PREVIEW_AND_PAGE');
      this.emitFileSession();
      this.persistCurrentExtractionState();
      const rawAsmId = (this.assessmentId() || '').trim();
      if (isValidMongoObjectId(rawAsmId)) {
        void this.syncLocalImagesToCloud(items, rawAsmId);
      }
    } catch {
      this.errorMessage.set(
        this.langService.isArabic()
          ? 'تعذر قراءة إحدى الصور المحددة.'
          : 'Unable to read one of the selected images.'
      );
    } finally {
      this.isProcessing.set(false);
    }
  }

  goToImagePage(pageNum: number): void {
    const items = this.uploadedImages();
    if (items.length === 0) return;
    const clamped = Math.max(1, Math.min(items.length, pageNum));
    const entry = items[clamped - 1];
    if (!entry) return;
    this.currentPageNumber.set(clamped);
    this.currentCanvas = entry.canvas;
    this.currentDataUrl.set(entry.dataUrl);
    this.emitFileSession();
    this.persistCurrentExtractionState();
    this.scheduleRemotePageSync();
  }

  private async processImageFile(file: File): Promise<void> {
    if (!isPlatformBrowser(this.platformId)) return;

    this.isProcessing.set(true);
    this.processingMessage.set(
      this.langService.isArabic() ? 'جاري تجهيز الصورة...' : 'Processing image...'
    );

    try {
      const rendered = await this.loadImageFileToCanvas(file);
      this.uploadedImages.set([rendered]);
      this.currentCanvas = rendered.canvas;
      this.currentDataUrl.set(rendered.dataUrl);
      this.currentPageNumber.set(1);
      this.totalPages.set(1);
      this.nextUploadTokenFor(this.getEffectiveAssessmentId());
      this.activeCloudDownloadToken++;
      this.remoteFileUrl.set(null);
      this.remoteFileUrls.set([]);
      this.remoteFileNames.set([]);
      this.remotePublicId.set(null);
      this.remotePublicIds.set([]);
      this.remoteResourceType.set('image');
      this.remoteUpdatedAt.set(null);
      this.remoteSyncWarning.set(null);
      this.remoteDownloadError.set(null);
      this.lastSyncedPageKey = '';
      this.currentStep.set('PREVIEW_AND_PAGE');
      this.emitFileSession();
      this.persistCurrentExtractionState();
      const rawAsmId = (this.assessmentId() || '').trim();
      if (isValidMongoObjectId(rawAsmId)) {
        void this.syncLocalImagesToCloud([rendered], rawAsmId);
      }
    } catch {
      this.errorMessage.set(
        this.langService.isArabic()
          ? 'تعذر قراءة ملف الصورة.'
          : 'Unable to read image.'
      );
    } finally {
      this.isProcessing.set(false);
    }
  }

  // --- PDF Viewer Event Handler ---

  onPdfPageRendered(event: IPdfPageRenderEvent): void {
    this.currentCanvas = event.canvas;
    this.currentDataUrl.set(event.dataUrl);
    this.currentPageNumber.set(event.pageNumber);
    this.totalPages.set(event.totalPages);
    const total = Math.max(1, event.totalPages);
    if (this.rangeStartPage() > total || this.rangeEndPage() > total) {
      const clampedStart = Math.max(1, Math.min(total, this.rangeStartPage()));
      const clampedEnd = Math.max(
        clampedStart,
        Math.min(total, clampedStart + this.maxExtractablePages - 1, this.rangeEndPage())
      );
      this.rangeStartPage.set(clampedStart);
      this.rangeEndPage.set(clampedEnd);
    }
    this.persistPageToSessionStorage(this.getEffectiveAssessmentId(), this.fileName(), event.pageNumber);
    this.emitFileSession();
    this.persistCurrentExtractionState();
    this.scheduleRemotePageSync();
  }

  private buildCachedFileSession(): ICachedFileSession {
    return {
      fileName: this.fileName(),
      fileType: this.fileType() || 'pdf',
      file: this.uploadedFile(),
      pageNumber: this.currentPageNumber(),
      canvas: this.currentCanvas,
      dataUrl: this.currentDataUrl(),
      totalPages: this.totalPages(),
      lastSelectedRange: {
        startPage: this.rangeStartPage(),
        endPage: this.rangeEndPage()
      },
      uploadedImages: this.uploadedImages().map((img) => ({
        fileName: img.fileName,
        dataUrl: img.dataUrl
      })),
      pageScopeMode: this.pageScopeMode(),
      extractionMode: this.extractionMode(),
      stagedQuestions: this.stagedQuestions(),
      targetModuleIndex: this.targetModuleIndex(),
      remoteFileUrl: this.remoteFileUrl(),
      remoteFileUrls: this.remoteFileUrls().length > 0 ? [...this.remoteFileUrls()] : undefined,
      remoteFileNames: this.remoteFileNames().length > 0 ? [...this.remoteFileNames()] : undefined,
      remotePublicId: this.remotePublicId(),
      remotePublicIds: this.remotePublicIds().length > 0 ? [...this.remotePublicIds()] : undefined,
      remoteResourceType: this.remoteResourceType(),
      remoteUpdatedAt: this.remoteUpdatedAt()
    };
  }

  emitFileSession(): void {
    this.fileSessionCached.emit(this.buildCachedFileSession());
  }

  useFileForManualSlicing(): void {
    if (!this.currentCanvas && !this.currentDataUrl()) {
      this.errorMessage.set(
        this.langService.isArabic()
          ? 'انتظري حتى اكتمال تحميل الصفحة.'
          : 'Wait for page to load.'
      );
      return;
    }
    const session = this.buildCachedFileSession();
    this.fileSessionCached.emit(session);
    this.manualSlicingRequested.emit(session);
    this.close();
  }

  // --- AI Extraction Trigger ---

  /**
   * Scales oversized canvases down to <=1400px for fast AI inference (~1.3s),
   * while preserving smaller canvases verbatim and keeping the 2.0x original for local crops.
   */
  getOptimizedAiBase64(
    canvas: HTMLCanvasElement | null,
    fallbackDataUrl: string | null,
    maxDim = 1400,
    quality = 0.80
  ): string {
    if (
      !canvas ||
      !isPlatformBrowser(this.platformId) ||
      canvas.width === 0 ||
      canvas.height === 0 ||
      (canvas.width <= maxDim && canvas.height <= maxDim)
    ) {
      return fallbackDataUrl || '';
    }

    try {
      const scale = Math.min(maxDim / canvas.width, maxDim / canvas.height);
      const scaled = document.createElement('canvas');
      scaled.width = Math.max(1, Math.round(canvas.width * scale));
      scaled.height = Math.max(1, Math.round(canvas.height * scale));
      const ctx = scaled.getContext('2d');
      if (!ctx) return fallbackDataUrl || '';
      ctx.drawImage(canvas, 0, 0, scaled.width, scaled.height);
      const compressed = scaled.toDataURL('image/webp', quality);
      return compressed && compressed.length > 30 ? compressed : fallbackDataUrl || '';
    } catch {
      return fallbackDataUrl || '';
    }
  }

  private formatExtractionError(err: any): string {
    const status = err?.status;
    let raw = 'Server error';
    if (typeof err?.error === 'object' && err?.error !== null) {
      raw = err.error?.error?.message || err.error?.message || err?.message || raw;
    } else if (typeof err?.error === 'string' && err.error.trim().length > 0) {
      raw = err.error.trim();
    } else if (err?.message) {
      raw = err.message;
    }

    if (status === 504 || /504|timeout|error occurred with your deployment/i.test(raw)) {
      return this.langService.isArabic()
        ? 'انتهت مهلة الاستجابة من الخادم (504). يرجى المحاولة مرة أخرى أو تقليل عدد الصفحات المحددة.'
        : 'Server gateway timeout (504). Please try again or reduce the number of selected pages.';
    }
    return raw;
  }

  async startAiExtraction(): Promise<void> {
    if (this.extractionMode() === 'MANUAL_CROP') {
      this.useFileForManualSlicing();
      return;
    }

    if (!this.isRangeValid()) {
      const total = Math.max(1, this.totalPages());
      const countExceeds = this.rangeEndPage() - this.rangeStartPage() + 1 > this.maxExtractablePages;
      this.errorMessage.set(
        this.langService.isArabic()
          ? (countExceeds
              ? `نطاق الصفحات يتجاوز ${this.maxExtractablePages} صفحات كحد أقصى.`
              : `نطاق الصفحات غير صالح (يجب أن يكون بين 1 و ${total} وبحد أقصى ${this.maxExtractablePages} صفحات).`)
          : (countExceeds
              ? `Page range exceeds ${this.maxExtractablePages} pages maximum.`
              : `Invalid page range (must be between 1 and ${total}, max ${this.maxExtractablePages} pages).`)
      );
      return;
    }

    const isMultiItemSource = this.fileType() === 'pdf' || (this.fileType() === 'image' && this.uploadedImages().length > 1);
    const targetPages: number[] = [];
    if (this.pageScopeMode() === 'CURRENT_PAGE' || !isMultiItemSource || this.totalPages() <= 1) {
      targetPages.push(this.currentPageNumber());
    } else {
      for (let p = this.rangeStartPage(); p <= this.rangeEndPage(); p++) {
        targetPages.push(p);
      }
    }

    if (targetPages.length > this.maxExtractablePages) {
      this.errorMessage.set(
        this.langService.isArabic()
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

    const isTextOnlyMode = this.extractionMode() === 'TEXT_LATEX_ONLY';
    const customKey = this.customApiKey().trim();
    const headers: Record<string, string> = {};
    if (customKey) {
      headers['x-gemini-api-key'] = customKey;
    }

    try {
      for (let idx = 0; idx < targetPages.length; idx++) {
        const p = targetPages[idx];
        this.processingMessage.set(
          this.langService.isArabic()
            ? `جاري استخراج صفحة ${p} من ${this.totalPages()} (${idx + 1} من ${targetPages.length})...`
            : `Extracting page ${p} of ${this.totalPages()} (${idx + 1} of ${targetPages.length})...`
        );

        let pageDataUrl: string | null = null;
        let pageCanvas: HTMLCanvasElement | null = null;

        if (this.fileType() === 'image' && this.uploadedImages().length > 1) {
          const imgEntry = this.uploadedImages()[p - 1];
          pageDataUrl = imgEntry?.dataUrl || null;
          pageCanvas = imgEntry?.canvas || null;
        } else if (p === this.currentPageNumber() && this.currentDataUrl()) {
          pageDataUrl = this.currentDataUrl();
          pageCanvas = this.currentCanvas;
        } else {
          const viewer = this.pdfViewer();
          if (!viewer) {
            throw new Error('PDF viewer is not available');
          }
          const rendered = await viewer.renderPageToDataUrl(p);
          pageDataUrl = rendered.dataUrl;
          pageCanvas = rendered.canvas;
        }

        const payload: Record<string, any> = {
          imageBase64: this.getOptimizedAiBase64(pageCanvas, pageDataUrl),
          mimeType: 'image/webp',
          mode: this.extractionMode(),
          curriculum: this.curriculum(),
          gradeLevel: this.gradeLevel()
        };
        if (customKey) {
          payload['apiKey'] = customKey;
        }

        let res: IAiExtractionBackendResponse;
        try {
          res = await firstValueFrom(
            this.http.post<IAiExtractionBackendResponse>(
              '/api/v1/assessments/ai-extract-questions',
              payload,
              { headers }
            )
          );
        } catch (pageErr: any) {
          lastPageError = pageErr;
          failedPages.push(p);
          continue;
        }

        succeededPages.push(p);
        const rawQuestions = res?.data?.questions || [];

        for (let i = 0; i < rawQuestions.length; i++) {
          const rawQ = rawQuestions[i];
          let localCropBlob: Blob | null = null;
          let localCropPreviewUrl: string | null = null;
          let effectiveBox = isTextOnlyMode ? undefined : rawQ.box_2d;

          if (effectiveBox && pageCanvas && isPlatformBrowser(this.platformId) && !isTextOnlyMode) {
            try {
              effectiveBox = applyBoundingBoxPadding(effectiveBox, 0.08, 16);
              const cropRes = await cropBoundingBoxToBlob(pageCanvas, effectiveBox);
              localCropBlob = cropRes.blob;
              localCropPreviewUrl = cropRes.dataUrl;
            } catch (cropErr) {
              console.warn('Auto-crop bounding box skipped:', cropErr);
            }
          }

          const validRawOptions = Array.isArray(rawQ.options)
            ? rawQ.options.map((o) => (o || '').trim()).filter((o) => o.length > 0)
            : [];
          const isActuallyMcq = validRawOptions.length >= 2;

          allExtractedStaged.push({
            id: `staged_${Date.now()}_${p}_${i}_${Math.random().toString(36).substring(2, 7)}`,
            checked: true,
            pageNumber: p,
            pageDataUrl: pageDataUrl,
            question_text: rawQ.question_text || '',
            type: isActuallyMcq ? 'MCQ' : 'ESSAY',
            options: isActuallyMcq ? [...rawQ.options] : ['', '', '', ''],
            correct_option_index: rawQ.correct_option_index ?? 0,
            points: rawQ.points > 0 ? rawQ.points : 1,
            has_geometry_diagram: !isTextOnlyMode && (Boolean(rawQ.has_geometry_diagram) || Boolean(effectiveBox)),
            box_2d: isTextOnlyMode ? undefined : effectiveBox,
            localCropBlob: isTextOnlyMode ? null : localCropBlob,
            localCropPreviewUrl: isTextOnlyMode ? null : localCropPreviewUrl,
            question_image_url: null,
            moduleIndex: this.isMultiModule() && this.targetModuleIndex() === 2 ? 2 : 1
          });
        }
      }

      if (allExtractedStaged.length === 0) {
        if (lastPageError) {
          const formatted = this.formatExtractionError(lastPageError);
          this.errorMessage.set(
            this.langService.isArabic() && !formatted.includes('مهلة')
              ? `فشل استخراج الأسئلة: ${formatted}`
              : formatted
          );
        } else {
          this.errorMessage.set(
            this.langService.isArabic()
              ? 'لم يتم العثور على أي أسئلة في الصفحات المحددة.'
              : 'No questions found in selected pages.'
          );
        }
        return;
      }

      // Update staged questions: replace entries for succeededPages, preserve others
      const succeededPagesSet = new Set(succeededPages);
      this.stagedQuestions.update((prev) => {
        const otherPages = prev.filter((q) => !q.pageNumber || !succeededPagesSet.has(q.pageNumber));
        return [...otherPages, ...allExtractedStaged];
      });

      // Advance current page to the last succeeded page
      const lastPage = succeededPages[succeededPages.length - 1] || targetPages[targetPages.length - 1];
      this.currentPageNumber.set(lastPage);
      if (this.fileType() === 'pdf') {
        this.persistPageToSessionStorage(this.getEffectiveAssessmentId(), this.fileName(), lastPage);
      } else if (this.uploadedImages().length > 1) {
        const entry = this.uploadedImages()[lastPage - 1];
        if (entry) {
          this.currentCanvas = entry.canvas;
          this.currentDataUrl.set(entry.dataUrl);
        }
      }
      this.emitFileSession();
      this.scheduleRemotePageSync();

      if (failedPages.length > 0) {
        this.errorMessage.set(
          this.langService.isArabic()
            ? `تم استخراج ${allExtractedStaged.length} أسئلة، لكن تعذر استخراج الصفحات (${failedPages.join(', ')}). يمكنك إعادة المحاولة لتلك الصفحات.`
            : `Extracted ${allExtractedStaged.length} questions, but pages (${failedPages.join(', ')}) failed. You can retry those pages.`
        );
      }

      this.currentStep.set('STAGING_REVIEW');
      this.persistCurrentExtractionState();
    } catch (err: any) {
      const serverMsg = this.formatExtractionError(err);
      this.errorMessage.set(
        this.langService.isArabic() && !serverMsg.includes('مهلة')
          ? `فشل استخراج الأسئلة: ${serverMsg}`
          : serverMsg
      );
    } finally {
      this.isProcessing.set(false);
    }
  }

  // --- Staging Review Actions ---

  toggleAll(checked: boolean): void {
    this.stagedQuestions.update((list) => list.map((q) => ({ ...q, checked })));
    this.persistCurrentExtractionState();
  }

  toggleQuestion(id: string): void {
    this.stagedQuestions.update((list) =>
      list.map((q) => (q.id === id ? { ...q, checked: !q.checked } : q))
    );
    this.persistCurrentExtractionState();
  }

  promptDeleteQuestion(id: string): void {
    this.confirmationDialog.set({
      title: this.langService.isArabic() ? 'تأكيد حذف السؤال' : 'Confirm Question Deletion',
      message: this.langService.isArabic()
        ? 'استبعاد هذا السؤال من المراجعة؟'
        : 'Remove this question from staging?',
      confirmText: this.langService.isArabic() ? 'حذف' : 'Delete',
      cancelText: this.langService.isArabic() ? 'إلغاء' : 'Cancel',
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
    this.confirmationDialog.set({
      title: this.langService.isArabic() ? 'إزالة الرسم الهندسي' : 'Remove Diagram',
      message: this.langService.isArabic()
        ? 'إزالة هذا الرسم؟'
        : 'Remove cropped image?',
      confirmText: this.langService.isArabic() ? 'إزالة' : 'Remove',
      cancelText: this.langService.isArabic() ? 'إلغاء' : 'Cancel',
      onConfirm: () => {
        this.removeCroppedImage(q);
        this.confirmationDialog.set(null);
      }
    });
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
              box_2d: undefined
            }
          : item
      )
    );
    this.persistCurrentExtractionState();
  }

  setTargetModuleIndex(mod: 1 | 2): void {
    const next: 1 | 2 = this.isMultiModule() && mod === 2 ? 2 : 1;
    this.targetModuleIndex.set(next);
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
    if (type === 'MCQ' && (!q.options || q.options.length === 0)) {
      q.options = ['', '', '', ''];
    }
    if (type === 'INPUT_TEXT') {
      if (!q.acceptedAnswers || q.acceptedAnswers.length === 0) {
        q.acceptedAnswers = q.accepted_answers && q.accepted_answers.length > 0
          ? [...q.accepted_answers]
          : [''];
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
    if (q.acceptedAnswers.length <= 1) {
      q.acceptedAnswers[0] = '';
    } else {
      q.acceptedAnswers.splice(index, 1);
    }
    q.accepted_answers = q.acceptedAnswers;
    this.stagedQuestions.update((list) => [...list]);
    this.persistCurrentExtractionState();
    this.cdr.markForCheck();
  }

  onAcceptedAnswerInput(q: IStagedQuestion, index: number, event: Event): void {
    const target = event.target as HTMLInputElement;
    if (!target) return;
    const visual = stripLatexDelimiters(target.value);
    if (visual !== target.value) {
      const pos = target.selectionStart ?? visual.length;
      target.value = visual;
      target.setSelectionRange(pos, pos);
    }
    if (!q.acceptedAnswers) q.acceptedAnswers = [];
    q.acceptedAnswers[index] = visual;
    q.accepted_answers = q.acceptedAnswers;
    this.persistCurrentExtractionState();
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
              question_image_url: null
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

  // --- Virtual Math Keyboard ---

  toggleMathKeyboard(): void {
    if (this.isMathKeyboardOpen()) {
      this.isMathKeyboardOpen.set(false);
    } else {
      if (!this.activeMathKeyboardInput()) {
        const firstVisual = this.visualEditors()?.[0];
        if (firstVisual) {
          this.activeMathKeyboardInput.set(firstVisual);
        } else if (typeof document !== 'undefined') {
          const firstField = document.querySelector<HTMLTextAreaElement | HTMLInputElement>(
            '.question-input-wrapper textarea, .question-input-wrapper input'
          );
          if (firstField) {
            this.activeMathKeyboardInput.set(firstField);
          }
        }
      }
      this.isMathKeyboardOpen.set(true);
    }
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

  onQuestionTextInput(q: IStagedQuestion, event: Event): void {
    const target = event.target as HTMLTextAreaElement;
    if (!target) return;
    const visual = stripLatexDelimiters(target.value);
    if (visual !== target.value) {
      const pos = target.selectionStart ?? visual.length;
      target.value = visual;
      target.setSelectionRange(pos, pos);
    }
    q.question_text = visual;
    this.persistCurrentExtractionState();
  }

  onOptionInput(q: IStagedQuestion, index: number, event: Event): void {
    const target = event.target as HTMLInputElement;
    if (!target) return;
    const visual = stripLatexDelimiters(target.value);
    if (visual !== target.value) {
      const pos = target.selectionStart ?? visual.length;
      target.value = visual;
      target.setSelectionRange(pos, pos);
    }
    q.options[index] = visual;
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

  // --- MCQ Options Management ---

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

  private sanitizeMcqOptionsForSave(
    rawOptions: string[] | undefined,
    rawCorrectIndex: number | undefined
  ): { options: string[]; correctIndex: number } {
    const trimmedAll = (rawOptions || []).map((o) => (o || '').trim());
    const rawSelectedText =
      typeof rawCorrectIndex === 'number' && rawCorrectIndex >= 0 && rawCorrectIndex < trimmedAll.length
        ? trimmedAll[rawCorrectIndex]
        : '';

    const seen = new Set<string>();
    const uniqueOptions: string[] = [];
    let resolvedCorrectIndex = -1;

    for (let i = 0; i < trimmedAll.length; i++) {
      const opt = trimmedAll[i];
      if (!opt) continue;
      let candidate = opt;
      let suffix = 2;
      while (seen.has(candidate)) {
        candidate = `${opt} (${suffix++})`;
      }
      seen.add(candidate);
      if (i === rawCorrectIndex) {
        resolvedCorrectIndex = uniqueOptions.length;
      }
      uniqueOptions.push(candidate);
    }

    let padIdx = 1;
    while (uniqueOptions.length < 2) {
      let fallback = this.langService.isArabic() ? `الخيار ${padIdx}` : `Option ${padIdx}`;
      padIdx++;
      while (seen.has(fallback)) {
        fallback = this.langService.isArabic() ? `الخيار ${padIdx++}` : `Option ${padIdx++}`;
      }
      seen.add(fallback);
      uniqueOptions.push(fallback);
    }

    if (resolvedCorrectIndex === -1) {
      const textMatchIdx = rawSelectedText ? uniqueOptions.indexOf(rawSelectedText) : -1;
      resolvedCorrectIndex =
        textMatchIdx !== -1
          ? textMatchIdx
          : Math.min(uniqueOptions.length - 1, Math.max(0, Number(rawCorrectIndex ?? 0)));
    }

    return { options: uniqueOptions, correctIndex: resolvedCorrectIndex };
  }

  // --- Bulk Insertion into Assessment ---

  async insertSelectedQuestions(): Promise<void> {
    const checked = this.stagedQuestions().filter((q) => q.checked);
    if (checked.length === 0) {
      this.errorMessage.set(
        this.langService.isArabic()
          ? 'حددي سؤالاً واحداً على الأقل.'
          : 'Select at least one question.'
      );
      return;
    }

    this.isInserting.set(true);
    this.errorMessage.set(null);

    try {
      const finalQuestions: IAdminAssessmentQuestion[] = [];

      for (const q of checked) {
        let finalImageUrl: string | null = q.question_image_url || null;

        // Cloudinary Optimization Constraint:
        // Upload ONLY checked questions' blobs right now upon confirmation, with dataUrl fallback if upload fails.
        if (q.localCropBlob && !finalImageUrl) {
          try {
            finalImageUrl = await uploadBlobToCloudinary(q.localCropBlob, 'question', this.http);
            q.question_image_url = finalImageUrl;
          } catch {
            finalImageUrl = q.localCropPreviewUrl || null;
          }
        }

        const isMcq = q.type === 'MCQ';
        const isInputText = q.type === 'INPUT_TEXT';
        const sanitizedMcq = isMcq
          ? this.sanitizeMcqOptionsForSave(q.options, q.correct_option_index)
          : { options: [] as string[], correctIndex: 0 };

        const validAccepted = isInputText
          ? (q.acceptedAnswers || q.accepted_answers || []).map((a) => (a || '').trim()).filter(Boolean)
          : undefined;

        finalQuestions.push({
          id: `q_ai_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`,
          order: 0, // Sequentially assigned by AssessmentStudio parent
          type: q.type,
          textAr: q.question_text.trim() || (finalImageUrl ? 'سؤال مصور من الملف' : ''),
          questionImageUrl: finalImageUrl,
          options: sanitizedMcq.options,
          correctOptionIndex: sanitizedMcq.correctIndex,
          acceptedAnswers: isInputText ? (validAccepted && validAccepted.length > 0 ? validAccepted : [q.question_text.trim() || 'إجابة']) : undefined,
          points: q.points > 0 ? q.points : 1,
          explanationAr: '',
          moduleIndex: this.isMultiModule()
            ? (q.moduleIndex === 2 ? 2 : (q.moduleIndex === 1 ? 1 : (this.targetModuleIndex() === 2 ? 2 : 1)))
            : 1
        });
      }

      this.questionsExtracted.emit(finalQuestions);
      this.emitFileSession();

      const unselected = this.stagedQuestions().filter((q) => !q.checked);
      this.stagedQuestions.set(unselected);
      const aid = this.getEffectiveAssessmentId();
      if (aid) {
        this.stagedByAssessment.set(aid, unselected);
      }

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

  // --- Step Navigation & Modal Close ---

  goToStep(step: 'UPLOAD_AND_SELECT' | 'PREVIEW_AND_PAGE' | 'STAGING_REVIEW'): void {
    this.errorMessage.set(null);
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
    if (this.uploadedFile() || this.fileName() || this.currentDataUrl() || this.remoteFileUrl() || this.stagedQuestions().length > 0) {
      if (this.fileName()) {
        this.persistPageToSessionStorage(this.getEffectiveAssessmentId(), this.fileName(), this.currentPageNumber());
      }
      this.persistCurrentExtractionState();
      this.emitFileSession();
      this.flushRemotePageSync();
    }
    this.modalNav.dismissModal('ai-question-extraction-modal');
    this.isOpen.set(false);
    this.cancelled.emit();
  }
}
