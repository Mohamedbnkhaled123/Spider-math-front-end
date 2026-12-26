import { IStagedQuestion } from '@core/models';
import {
  IVisualMathEditorTarget,
  stripLatexDelimiters
} from '../../../../../shared/components/math-virtual-keyboard/math-virtual-keyboard.models';
import { AiExtractionWizardStore } from './ai-extraction-wizard.store';
import { RenderedImageEntry } from './ai-extraction-file-cloud.service';
import type { AiExtractionApiService } from './ai-extraction-api.service';

export function applyStagedQuestionTypeChange(
  q: IStagedQuestion,
  type: 'MCQ' | 'ESSAY' | 'INPUT_TEXT'
): void {
  q.type = type;
  if (type === 'MCQ') {
    if (!q.options?.length) q.options = ['', '', '', ''];
    if (q.answer_key_matched === false && !q.ai_fallback_solved) q.correct_option_index = -1;
  }
  if (type === 'INPUT_TEXT') {
    if (!q.acceptedAnswers?.length) {
      q.acceptedAnswers = q.accepted_answers?.length ? [...q.accepted_answers] : [''];
    }
    q.accepted_answers = q.acceptedAnswers;
  }
}

export function applyMathKeyboardInputToTarget(
  target: HTMLInputElement | HTMLTextAreaElement | IVisualMathEditorTarget | null,
  val: string
): void {
  if (target && 'tagName' in target) {
    const visual = stripLatexDelimiters(val);
    if (target.value !== visual) {
      const pos = target.selectionStart ?? visual.length;
      target.value = visual;
      target.setSelectionRange(pos, pos);
    }
    target.dispatchEvent(new Event('input', { bubbles: true }));
  }
}

export async function processMultipleImageUploads(params: {
  files: File[];
  store: AiExtractionWizardStore;
  extractionApi?: AiExtractionApiService;
  isArabic: boolean;
  assessmentId: string;
  loadImageFileToCanvas: (file: File) => Promise<RenderedImageEntry>;
  onClearCache: () => void;
  onCachePageCanvas: (pageNum: number, canvas: HTMLCanvasElement) => void;
  onSetCanvasPageNumber: (pageNum: number | null) => void;
  onEmitFileSession: () => void;
  onPersistState: () => void;
}): Promise<void> {
  const { files, store, isArabic } = params;
  if (!store.fileCloud.isBrowser) return;
  const isMulti = files.length > 1;
  store.errorMessage.set(null);
  store.isProcessing.set(true);
  store.processingMessage.set(
    isArabic
      ? isMulti ? `جاري تجهيز ${files.length} صور...` : 'جاري تجهيز الصورة...'
      : isMulti ? `Processing ${files.length} images...` : 'Processing image...'
  );
  try {
    const capped = files.slice(0, 10);
    const items: RenderedImageEntry[] = [];
    for (const f of capped) items.push(await params.loadImageFileToCanvas(f));
    if (!items.length) return;

    const prevFileName = store.fileName();
    store.uploadedFile.set(capped[0]);
    store.uploadedImages.set(items);
    store.fileType.set('image');
    const nextFileName = isMulti
      ? isArabic
        ? `${items[0].fileName} (+${items.length - 1} صور)`
        : `${items[0].fileName} (+${items.length - 1} images)`
      : items[0].fileName;
    if (isMulti) {
      store.fileName.set(nextFileName);
      store.pageScopeMode.set('PAGE_RANGE');
      store.rangeStartPage.set(1);
      store.rangeEndPage.set(Math.min(items.length, store.maxExtractablePages));
    }
    params.extractionApi?.syncAnswerKeyForSourceFile(
      store.getEffectiveAssessmentId(),
      nextFileName,
      prevFileName,
      capped.map((f) => `${f.name}:${f.size}:${f.lastModified}`).join('|')
    );
    params.onClearCache();
    store.totalPages.set(items.length);
    store.currentPageNumber.set(1);
    store.currentCanvas = items[0].canvas;
    params.onSetCanvasPageNumber(items[0].canvas ? 1 : null);
    for (let i = 0; i < items.length; i++) {
      if (items[i]?.canvas) params.onCachePageCanvas(i + 1, items[i].canvas);
    }
    store.currentDataUrl.set(items[0].dataUrl);
    store.nextUploadTokenFor(store.getEffectiveAssessmentId());
    store.bumpCloudDownloadToken();
    store.resetCloudState('image');
    params.onEmitFileSession();
    params.onPersistState();

    const rawAsmId = (params.assessmentId || '').trim();
    if (store.fileCloud.isValidAssessmentObjectId(rawAsmId)) {
      void store.syncLocalImagesToCloud(items, rawAsmId);
    }
  } catch {
    store.errorMessage.set(
      isArabic
        ? isMulti ? 'تعذر قراءة إحدى الصور المحددة.' : 'تعذر قراءة ملف الصورة.'
        : isMulti ? 'Unable to read one of the selected images.' : 'Unable to read image.'
    );
  } finally {
    store.isProcessing.set(false);
  }
}

export interface IngestionHost {
  readonly store: AiExtractionWizardStore;
  readonly extractionApi?: AiExtractionApiService;
  readonly isArabic: () => boolean;
  readonly assessmentId: () => string;
  readonly setPendingPdfPageNav: (page: number | null) => void;
  readonly getPendingPdfPageNav: () => number | null;
  readonly setCanvasPageNumber: (page: number | null) => void;
  readonly clearCache: () => void;
  readonly cachePageCanvas: (pageNum: number, canvas: HTMLCanvasElement) => void;
  readonly getStoredPage: (aid: string, fileName: string) => number | null;
  readonly persistPage: (aid: string, fileName: string, page: number) => void;
  readonly emitFileSession: () => void;
  readonly persistState: () => void;
  readonly processImageFile: (file: File) => Promise<void>;
  readonly isPdfFile: (file: File) => boolean;
  readonly isImageFile: (file: File) => boolean;
}

export function handleSingleSelectedFile(host: IngestionHost, file: File): void {
  const store = host.store;
  const isSupported = host.isPdfFile(file) || host.isImageFile(file);
  if (!isSupported) {
    store.errorMessage.set(
      host.isArabic()
        ? 'صيغة غير مدعومة. اختر ملف PDF أو صورة صالحة.'
        : 'Unsupported format. Choose a PDF file or a valid image.'
    );
    return;
  }
  const prevFileName = store.fileName();
  store.errorMessage.set(null);
  store.uploadedImages.set([]);
  const isDifferentFile = prevFileName !== file.name;
  host.extractionApi?.syncAnswerKeyForSourceFile(
    store.getEffectiveAssessmentId(),
    file.name,
    prevFileName,
    `${file.size}:${file.lastModified}`
  );
  if (isDifferentFile) {
    store.pageScopeMode.set('CURRENT_PAGE');
    store.rangeStartPage.set(1);
    store.rangeEndPage.set(1);
    store.currentDataUrl.set(null);
    store.currentCanvas = null;
    host.setCanvasPageNumber(null);
    host.clearCache();
    store.totalPages.set(1);
  }
  const storedPage = host.getStoredPage(store.getEffectiveAssessmentId(), file.name);
  if (storedPage && storedPage >= 1) store.currentPageNumber.set(storedPage);
  else if (isDifferentFile) store.currentPageNumber.set(1);

  store.uploadedFile.set(file);
  store.fileName.set(file.name);

  if (host.isPdfFile(file)) {
    host.setPendingPdfPageNav(null);
    store.nextUploadTokenFor(store.getEffectiveAssessmentId());
    store.bumpCloudDownloadToken();
    store.resetCloudState('raw');
    store.fileType.set('pdf');
    host.emitFileSession();
    host.persistState();
    const rawAsmId = (host.assessmentId() || '').trim();
    if (store.fileCloud.isValidAssessmentObjectId(rawAsmId)) {
      void store.syncLocalPdfToCloud(file, rawAsmId);
    }
  } else {
    store.fileType.set('image');
    void host.processImageFile(file);
  }
}

export function handlePdfPageRenderedUpdate(
  host: IngestionHost,
  event: { pageNumber: number; totalPages: number; canvas: HTMLCanvasElement; dataUrl: string }
): void {
  const store = host.store;
  const pending = host.getPendingPdfPageNav();
  if (pending !== null && event.pageNumber !== pending) return;
  if (event.pageNumber === pending) host.setPendingPdfPageNav(null);
  store.currentCanvas = event.canvas;
  host.setCanvasPageNumber(event.canvas ? event.pageNumber : null);
  if (event.canvas) host.cachePageCanvas(event.pageNumber, event.canvas);
  store.currentDataUrl.set(event.dataUrl);
  store.currentPageNumber.set(event.pageNumber);
  store.totalPages.set(event.totalPages);
  const total = Math.max(1, event.totalPages);
  if (store.rangeStartPage() > total || store.rangeEndPage() > total) {
    const clampedStart = Math.max(1, Math.min(total, store.rangeStartPage()));
    store.rangeStartPage.set(clampedStart);
    store.rangeEndPage.set(
      Math.max(
        clampedStart,
        Math.min(total, clampedStart + store.maxExtractablePages - 1, store.rangeEndPage())
      )
    );
  }
  host.persistPage(store.getEffectiveAssessmentId(), store.fileName(), event.pageNumber);
  host.emitFileSession();
  host.persistState();
  store.scheduleRemotePageSync();
}

export function applyImagePageSelection(host: IngestionHost, pageNum: number): void {
  const store = host.store;
  const items = store.uploadedImages();
  if (!items.length) return;
  const clamped = Math.max(1, Math.min(items.length, pageNum));
  const entry = items[clamped - 1];
  if (!entry) return;
  store.currentPageNumber.set(clamped);
  store.currentCanvas = entry.canvas;
  host.setCanvasPageNumber(entry.canvas ? clamped : null);
  if (entry.canvas) host.cachePageCanvas(clamped, entry.canvas);
  store.currentDataUrl.set(entry.dataUrl);
  host.emitFileSession();
  host.persistState();
  store.scheduleRemotePageSync();
}

export function mutateAcceptedAnswerList(
  q: IStagedQuestion,
  action: 'add' | 'remove',
  index?: number
): boolean {
  if (action === 'add') {
    if (!q.acceptedAnswers) q.acceptedAnswers = [];
    q.acceptedAnswers.push('');
    q.accepted_answers = q.acceptedAnswers;
    return true;
  }
  if (!q.acceptedAnswers) return false;
  if (q.acceptedAnswers.length <= 1) q.acceptedAnswers[0] = '';
  else q.acceptedAnswers.splice(index ?? 0, 1);
  q.accepted_answers = q.acceptedAnswers;
  return true;
}

export function getCloudFileReadErrorMessage(isArabic: boolean): string {
  return isArabic
    ? 'تعذر قراءة الملف من مصدر التخزين السحابي (مثل Google Drive). تأكد من اتصال الإنترنت أو قم بتنزيل الملف على جهازك ثم أعد المحاولة.'
    : 'Unable to read the file from cloud storage (e.g. Google Drive). Check your connection or download it locally and try again.';
}

export async function runIngestUserSelectedFiles(params: {
  files: File[];
  store: AiExtractionWizardStore;
  isArabic: boolean;
  onFilesReady: (files: File[]) => void;
  onMarkForCheck: () => void;
}): Promise<void> {
  if (!params.files?.length) return;
  const { store } = params;
  store.errorMessage.set(null);
  store.isProcessing.set(true);
  store.processingMessage.set(
    params.isArabic ? 'جاري قراءة الملف وتجهيزه...' : 'Reading and preparing file...'
  );
  try {
    const materialized = await store.fileCloud.materializeUserFiles(params.files);
    store.isProcessing.set(false);
    params.onFilesReady(materialized);
  } catch {
    store.isProcessing.set(false);
    store.errorMessage.set(getCloudFileReadErrorMessage(params.isArabic));
    params.onMarkForCheck();
  }
}

export function resolveFallbackMathKeyboardTarget(
  firstVisual: IVisualMathEditorTarget | undefined
): HTMLInputElement | HTMLTextAreaElement | IVisualMathEditorTarget | null {
  if (firstVisual) return firstVisual;
  if (typeof document !== 'undefined') {
    return document.querySelector<HTMLTextAreaElement | HTMLInputElement>(
      '.question-input-wrapper textarea, .question-input-wrapper input'
    );
  }
  return null;
}

export function clampRangePageInput(rawVal: any, min: number, max: number, fallback: number): number {
  const parsed = parseInt(rawVal, 10);
  return isNaN(parsed) ? fallback : Math.max(min, Math.min(max, parsed));
}
