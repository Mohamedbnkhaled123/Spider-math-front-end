import {
  AiExtractionMode,
  IAdminAssessmentQuestion,
  IStagedQuestion,
  PageScopeMode
} from '@core/models';
import { PdfPageViewerComponent } from '../../../../../shared/components/pdf-page-viewer/pdf-page-viewer.component';
import { AiExtractionApiService } from './ai-extraction-api.service';
import { RenderedImageEntry } from './ai-extraction-file-cloud.service';
import { AiExtractionWizardStore } from './ai-extraction-wizard.store';

export interface AiExtractionRunContext {
  isArabic: boolean;
  isRangeValid: boolean;
  totalPages: number;
  rangeStartPage: number;
  rangeEndPage: number;
  maxExtractablePages: number;
  pageScopeMode: PageScopeMode;
  currentPageNumber: number;
  currentDataUrl: string | null;
  currentCanvas: HTMLCanvasElement | null;
  fileType: 'pdf' | 'image' | null;
  uploadedImages: readonly RenderedImageEntry[];
  extractionMode: AiExtractionMode;
  curriculum: string;
  gradeLevel: string;
  customApiKey: string;
  isMultiModule: boolean;
  targetModuleIndex: 1 | 2;
  getPdfViewer: () => PdfPageViewerComponent | undefined;
  extractionApi: AiExtractionApiService;
  onCachePageCanvas: (pageNum: number, canvas: HTMLCanvasElement, alreadyDetached?: boolean) => void;
  onProcessingMessage: (msg: string) => void;
}

export interface AiExtractionRunResult {
  ok: boolean;
  errorMessage?: string;
  allExtractedStaged: IStagedQuestion[];
  succeededPages: number[];
  failedPages: number[];
  targetPages: number[];
}

export function resolveExtractionTargetPages(ctx: {
  isArabic: boolean;
  isRangeValid: boolean;
  totalPages: number;
  rangeStartPage: number;
  rangeEndPage: number;
  maxExtractablePages: number;
  pageScopeMode: PageScopeMode;
  currentPageNumber: number;
  fileType: 'pdf' | 'image' | null;
  uploadedImagesCount: number;
}): { ok: true; targetPages: number[] } | { ok: false; error: string } {
  const { isArabic: isAr } = ctx;
  if (!ctx.isRangeValid) {
    const total = Math.max(1, ctx.totalPages);
    const countExceeds = ctx.rangeEndPage - ctx.rangeStartPage + 1 > ctx.maxExtractablePages;
    return {
      ok: false,
      error: isAr
        ? countExceeds
          ? `نطاق الصفحات يتجاوز ${ctx.maxExtractablePages} صفحات كحد أقصى.`
          : `نطاق الصفحات غير صالح (يجب أن يكون بين 1 و ${total} وبحد أقصى ${ctx.maxExtractablePages} صفحات).`
        : countExceeds
          ? `Page range exceeds ${ctx.maxExtractablePages} pages maximum.`
          : `Invalid page range (must be between 1 and ${total}, max ${ctx.maxExtractablePages} pages).`
    };
  }

  const isMultiItemSource =
    ctx.fileType === 'pdf' || (ctx.fileType === 'image' && ctx.uploadedImagesCount > 1);
  const targetPages: number[] = [];
  if (ctx.pageScopeMode === 'CURRENT_PAGE' || !isMultiItemSource || ctx.totalPages <= 1) {
    targetPages.push(ctx.currentPageNumber);
  } else {
    for (let p = ctx.rangeStartPage; p <= ctx.rangeEndPage; p++) targetPages.push(p);
  }

  if (targetPages.length > ctx.maxExtractablePages) {
    return {
      ok: false,
      error: isAr
        ? `أقصى حد ${ctx.maxExtractablePages} صفحات للاستخراج في المرة الواحدة.`
        : `Maximum ${ctx.maxExtractablePages} pages can be extracted at once.`
    };
  }

  return { ok: true, targetPages };
}

export async function executeMultiPageAiExtraction(
  ctx: AiExtractionRunContext,
  targetPages: number[]
): Promise<AiExtractionRunResult> {
  const isAr = ctx.isArabic;
  const allExtractedStaged: IStagedQuestion[] = [];
  const succeededPages: number[] = [];
  const failedPages: number[] = [];
  let lastPageError: any = null;

  try {
    for (let idx = 0; idx < targetPages.length; idx++) {
      const p = targetPages[idx];
      ctx.onProcessingMessage(
        isAr
          ? `جاري استخراج صفحة ${p} من ${ctx.totalPages} (${idx + 1} من ${targetPages.length})...`
          : `Extracting page ${p} of ${ctx.totalPages} (${idx + 1} of ${targetPages.length})...`
      );

      let pageDataUrl: string | null = null;
      let pageCanvas: HTMLCanvasElement | null = null;
      let pageTextLayer: string | null = null;
      const viewer = ctx.getPdfViewer();
      if (ctx.fileType === 'image' && ctx.uploadedImages.length > 1) {
        pageDataUrl = ctx.uploadedImages[p - 1]?.dataUrl || null;
        pageCanvas = ctx.uploadedImages[p - 1]?.canvas || null;
        if (pageCanvas) ctx.onCachePageCanvas(p, pageCanvas);
      } else if (p === ctx.currentPageNumber && ctx.currentDataUrl) {
        pageDataUrl = ctx.currentDataUrl;
        pageCanvas = ctx.currentCanvas;
        if (pageCanvas) ctx.onCachePageCanvas(p, pageCanvas);
      } else {
        if (!viewer) throw new Error('PDF viewer is not available');
        const rendered = await viewer.renderPageToDataUrl(p);
        pageDataUrl = rendered.dataUrl;
        pageCanvas = rendered.canvas;
        if (pageCanvas && pageCanvas.width > 0 && pageCanvas.height > 0) {
          ctx.onCachePageCanvas(p, pageCanvas, true);
        }
      }

      if (
        ctx.fileType === 'pdf' &&
        viewer &&
        typeof viewer.extractPageTextLayer === 'function'
      ) {
        pageTextLayer = await viewer.extractPageTextLayer(p);
      }

      try {
        const pageQuestions = await ctx.extractionApi.extractQuestionsFromPage({
          pageNumber: p,
          pageCanvas,
          pageDataUrl,
          pageTextLayer,
          extractionMode: ctx.extractionMode,
          curriculum: ctx.curriculum,
          gradeLevel: ctx.gradeLevel,
          customApiKey: ctx.customApiKey,
          isMultiModule: ctx.isMultiModule,
          targetModuleIndex: ctx.targetModuleIndex,
          isArabic: isAr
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
        const formatted = ctx.extractionApi.formatExtractionError(lastPageError, isAr);
        return {
          ok: false,
          errorMessage:
            isAr && !formatted.includes('مهلة') ? `فشل استخراج الأسئلة: ${formatted}` : formatted,
          allExtractedStaged,
          succeededPages,
          failedPages,
          targetPages
        };
      }
      return {
        ok: false,
        errorMessage: isAr
          ? 'لم يتم العثور على أي أسئلة في الصفحات المحددة.'
          : 'No questions found in selected pages.',
        allExtractedStaged,
        succeededPages,
        failedPages,
        targetPages
      };
    }

    const partialWarning =
      failedPages.length > 0
        ? isAr
          ? `تم استخراج ${allExtractedStaged.length} أسئلة، لكن تعذر استخراج الصفحات (${failedPages.join(', ')}). يمكنك إعادة المحاولة لتلك الصفحات.`
          : `Extracted ${allExtractedStaged.length} questions, but pages (${failedPages.join(', ')}) failed. You can retry those pages.`
        : undefined;

    return {
      ok: true,
      errorMessage: partialWarning,
      allExtractedStaged,
      succeededPages,
      failedPages,
      targetPages
    };
  } catch (err) {
    const serverMsg = ctx.extractionApi.formatExtractionError(err, isAr);
    return {
      ok: false,
      errorMessage:
        isAr && !serverMsg.includes('مهلة') ? `فشل استخراج الأسئلة: ${serverMsg}` : serverMsg,
      allExtractedStaged,
      succeededPages,
      failedPages,
      targetPages
    };
  }
}

export interface ExtractionControllerHost {
  readonly store: AiExtractionWizardStore;
  readonly extractionApi: AiExtractionApiService;
  readonly isArabic: () => boolean;
  readonly curriculum: () => string;
  readonly gradeLevel: () => string;
  readonly isMultiModule: () => boolean;
  readonly getPdfViewer: () => PdfPageViewerComponent | undefined;
  readonly cachePageCanvas: (pageNum: number, canvas: HTMLCanvasElement, alreadyDetached?: boolean) => void;
  readonly setCanvasPageNumber: (page: number | null) => void;
  readonly persistPage: (aid: string, fileName: string, page: number) => void;
  readonly emitFileSession: () => void;
  readonly persistState: () => void;
  readonly useFileForManualSlicing: () => void;
  readonly emitQuestionsExtracted: (questions: IAdminAssessmentQuestion[]) => void;
  readonly closeModal: () => void;
}

export async function runStartAiExtractionFlow(host: ExtractionControllerHost): Promise<void> {
  const store = host.store;
  if (store.extractionMode() === 'MANUAL_CROP') {
    host.useFileForManualSlicing();
    return;
  }
  const targetRes = resolveExtractionTargetPages({
    isArabic: host.isArabic(),
    isRangeValid: store.isRangeValid(),
    totalPages: store.totalPages(),
    rangeStartPage: store.rangeStartPage(),
    rangeEndPage: store.rangeEndPage(),
    maxExtractablePages: store.maxExtractablePages,
    pageScopeMode: store.pageScopeMode(),
    currentPageNumber: store.currentPageNumber(),
    fileType: store.fileType(),
    uploadedImagesCount: store.uploadedImages().length
  });
  if (!targetRes.ok) {
    store.errorMessage.set(targetRes.error);
    return;
  }

  store.isProcessing.set(true);
  store.errorMessage.set(null);
  try {
    const run = await executeMultiPageAiExtraction(
      {
        isArabic: host.isArabic(),
        isRangeValid: store.isRangeValid(),
        totalPages: store.totalPages(),
        rangeStartPage: store.rangeStartPage(),
        rangeEndPage: store.rangeEndPage(),
        maxExtractablePages: store.maxExtractablePages,
        pageScopeMode: store.pageScopeMode(),
        currentPageNumber: store.currentPageNumber(),
        currentDataUrl: store.currentDataUrl(),
        currentCanvas: store.currentCanvas,
        fileType: store.fileType(),
        uploadedImages: store.uploadedImages(),
        extractionMode: store.extractionMode(),
        curriculum: host.curriculum(),
        gradeLevel: host.gradeLevel(),
        customApiKey: store.customApiKey(),
        isMultiModule: host.isMultiModule(),
        targetModuleIndex: store.targetModuleIndex(),
        getPdfViewer: host.getPdfViewer,
        extractionApi: host.extractionApi,
        onCachePageCanvas: host.cachePageCanvas,
        onProcessingMessage: (msg) => store.processingMessage.set(msg)
      },
      targetRes.targetPages
    );
    if (!run.ok) {
      if (run.errorMessage) store.errorMessage.set(run.errorMessage);
      return;
    }

    const succeededSet = new Set(run.succeededPages);
    store.stagedQuestions.update((prev) => [
      ...prev.filter((q) => !q.pageNumber || !succeededSet.has(q.pageNumber)),
      ...run.allExtractedStaged
    ]);
    const lastPage =
      run.succeededPages[run.succeededPages.length - 1] ||
      run.targetPages[run.targetPages.length - 1];
    store.currentPageNumber.set(lastPage);
    if (store.fileType() === 'pdf') {
      host.persistPage(store.getEffectiveAssessmentId(), store.fileName(), lastPage);
    } else if (store.uploadedImages().length > 1) {
      const entry = store.uploadedImages()[lastPage - 1];
      if (entry) {
        store.currentCanvas = entry.canvas;
        host.setCanvasPageNumber(entry.canvas ? lastPage : null);
        store.currentDataUrl.set(entry.dataUrl);
      }
    }
    host.emitFileSession();
    store.scheduleRemotePageSync();
    if (run.errorMessage) store.errorMessage.set(run.errorMessage);
    store.currentStep.set('STAGING_REVIEW');
    host.persistState();
  } finally {
    store.isProcessing.set(false);
  }
}

export function isCheckedUnmatchedMcq(q: IStagedQuestion): boolean {
  return Boolean(
    q.checked && q.type === 'MCQ' && q.answer_key_matched === false && q.correct_option_index < 0
  );
}

export function formatStagedQuestionNumberLabel(
  order1Based: number,
  sourceNumber: string | undefined,
  isArabic: boolean
): string {
  const cleanSrc = (sourceNumber || '').trim();
  if (cleanSrc && cleanSrc !== String(order1Based)) {
    return isArabic ? `#${order1Based} (س ${cleanSrc})` : `#${order1Based} (Q${cleanSrc})`;
  }
  return `#${order1Based}`;
}

export function scrollToStagedQuestionCard(questionId: string): void {
  if (typeof document === 'undefined' || !questionId) return;
  const el = document.getElementById(`staged-q-card-${questionId}`);
  if (el && typeof el.scrollIntoView === 'function') {
    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }
}

export async function runInsertSelectedQuestionsFlow(host: ExtractionControllerHost): Promise<void> {
  const store = host.store;
  const allStaged = store.stagedQuestions();
  const checked = allStaged.filter((q) => q.checked);
  if (!checked.length) {
    store.errorMessage.set(
      host.isArabic() ? 'حددي سؤالاً واحداً على الأقل.' : 'Select at least one question.'
    );
    return;
  }
  const unmatchedItems: Array<{ question: IStagedQuestion; order: number; label: string }> = [];
  for (let i = 0; i < allStaged.length; i++) {
    const q = allStaged[i];
    if (isCheckedUnmatchedMcq(q)) {
      const order = i + 1;
      unmatchedItems.push({
        question: q,
        order,
        label: formatStagedQuestionNumberLabel(order, q.source_question_number, host.isArabic())
      });
    }
  }
  if (unmatchedItems.length > 0) {
    const previewLabels = unmatchedItems.slice(0, 8).map((item) => item.label);
    const extraCount = unmatchedItems.length - previewLabels.length;
    const joinedLabels = host.isArabic()
      ? previewLabels.join('، ') + (extraCount > 0 ? ` (+${extraCount} أخرى)` : '')
      : previewLabels.join(', ') + (extraCount > 0 ? ` (+${extraCount} more)` : '');
    store.errorMessage.set(
      host.isArabic()
        ? `الأسئلة التالية غير مطابقة مع نموذج الإجابة وتحتاج لتحديد إجابتها الصحيحة (${joinedLabels}). يرجى تحديد الإجابة الصحيحة أو إلغاء تحديدها قبل الإدراج.`
        : `These checked MCQ question(s) were not matched with the answer key and have no answer selected (${joinedLabels}). Please select the correct option or uncheck them before inserting.`
    );
    scrollToStagedQuestionCard(unmatchedItems[0].question.id);
    return;
  }
  store.isInserting.set(true);
  store.errorMessage.set(null);
  try {
    const needsImageUpload = checked.some((q) =>
      Boolean(
        (!q.question_image_url &&
          (q.localCropBlob || q.localCropPreviewUrl?.startsWith('data:image/'))) ||
          (q.type === 'MCQ' &&
            (q.localOptionCropBlobs?.some(Boolean) ||
              q.localOptionCropPreviewUrls?.some((u) => Boolean(u?.startsWith('data:image/')))))
      )
    );
    const finalQuestions = needsImageUpload
      ? await host.extractionApi.prepareQuestionsForInsertion(
          checked,
          host.isMultiModule(),
          store.targetModuleIndex(),
          host.isArabic()
        )
      : host.extractionApi.buildFinalQuestionsSync(
          checked,
          host.isMultiModule(),
          store.targetModuleIndex(),
          host.isArabic()
        );
    host.emitQuestionsExtracted(finalQuestions);
    host.emitFileSession();
    const unselected = store.stagedQuestions().filter((q) => !q.checked);
    store.stagedQuestions.set(unselected);
    const aid = store.getEffectiveAssessmentId();
    if (aid) store.stagedByAssessment.set(aid, unselected);
    store.currentStep.set('PREVIEW_AND_PAGE');
    host.persistState();
    host.closeModal();
  } catch {
    store.errorMessage.set(
      host.isArabic()
        ? 'تعذر رفع الصور حالياً، يرجى التحقق من اتصال الإنترنت والمحاولة مرة أخرى.'
        : 'Could not upload images right now. Please check your internet connection and try again.'
    );
  } finally {
    store.isInserting.set(false);
  }
}
