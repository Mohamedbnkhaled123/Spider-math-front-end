import { ICachedFileSession, IStagedQuestion } from '@core/models';
import { ISliceResult } from '../../../../../shared/components/manual-image-slicer-modal/manual-image-slicer-modal.models';
import { PdfPageViewerComponent } from '../../../../../shared/components/pdf-page-viewer/pdf-page-viewer.component';
import { IConfirmationDialogState } from '../ai-question-extraction-modal.models';
import { RenderedImageEntry } from './ai-extraction-file-cloud.service';
import type { AiExtractionWizardStore } from './ai-extraction-wizard.store';

export function cloneCanvasElement(source: HTMLCanvasElement): HTMLCanvasElement | null {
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

export class AiPageCanvasCache {
  static readonly MAX_CACHED_PAGE_CANVASES = 8;
  readonly cache = new Map<number, HTMLCanvasElement>();

  put(
    pageNum: number,
    source: HTMLCanvasElement,
    currentCanvas: HTMLCanvasElement | null,
    stagedQuestions: readonly IStagedQuestion[],
    alreadyDetached = false
  ): void {
    if (!source || source.width <= 0 || source.height <= 0) return;
    const entryCanvas = alreadyDetached ? source : cloneCanvasElement(source);
    if (!entryCanvas) return;

    if (this.cache.has(pageNum)) {
      const existing = this.cache.get(pageNum);
      this.cache.delete(pageNum);
      if (existing && existing !== entryCanvas && existing !== currentCanvas) {
        existing.width = 0;
        existing.height = 0;
      }
    }
    this.cache.set(pageNum, entryCanvas);

    if (this.cache.size > AiPageCanvasCache.MAX_CACHED_PAGE_CANVASES) {
      const referencedPages = new Set<number>();
      for (const q of stagedQuestions) {
        if (typeof q.pageNumber === 'number' && q.pageNumber >= 1) {
          referencedPages.add(q.pageNumber);
        }
      }

      while (this.cache.size > AiPageCanvasCache.MAX_CACHED_PAGE_CANVASES) {
        let evictKey: number | undefined;
        for (const key of this.cache.keys()) {
          if (!referencedPages.has(key)) {
            evictKey = key;
            break;
          }
        }
        if (evictKey === undefined) {
          evictKey = this.cache.keys().next().value;
        }
        if (evictKey === undefined) break;
        const evicted = this.cache.get(evictKey);
        this.cache.delete(evictKey);
        if (evicted && evicted !== currentCanvas) {
          evicted.width = 0;
          evicted.height = 0;
        }
      }
    }
  }

  clear(currentCanvas: HTMLCanvasElement | null): void {
    for (const canvas of this.cache.values()) {
      if (canvas !== currentCanvas) {
        canvas.width = 0;
        canvas.height = 0;
      }
    }
    this.cache.clear();
  }

  resolveSlicerSource(params: {
    activeQuestion: IStagedQuestion | null;
    overridePageNumber?: number | null;
    currentCanvas: HTMLCanvasElement | null;
    currentCanvasPageNumber: number | null;
    currentDataUrl: string | null;
    fileType: 'pdf' | 'image' | null;
    uploadedImages: readonly RenderedImageEntry[];
  }): string | HTMLCanvasElement | Blob | null {
    const q = params.activeQuestion;
    const p = params.overridePageNumber ?? q?.pageNumber;
    if (typeof p === 'number' && p >= 1) {
      const cachedCanvas = this.cache.get(p);
      if (cachedCanvas) return cachedCanvas;
      if (params.currentCanvas && params.currentCanvasPageNumber === p) {
        return params.currentCanvas;
      }
      if (params.fileType === 'image') {
        const imgEntry = params.uploadedImages[p - 1];
        if (imgEntry?.canvas) return imgEntry.canvas;
        if (imgEntry?.dataUrl) return imgEntry.dataUrl;
      }
      if (q && q.pageNumber === p && q.pageDataUrl) {
        return q.pageDataUrl;
      }
      if (params.currentCanvasPageNumber === p && params.currentDataUrl) {
        return params.currentDataUrl;
      }
      // Strictly avoid falling back to a DIFFERENT page's canvas/dataUrl!
      return null;
    }
    return params.currentCanvas || q?.pageDataUrl || params.currentDataUrl;
  }
}

export interface StagingSlicerLoadHost {
  readonly store: AiExtractionWizardStore;
  readonly canvasCache: AiPageCanvasCache;
  readonly isArabic: () => boolean;
  readonly getPdfViewer: () => PdfPageViewerComponent | undefined;
  readonly getCurrentCanvasPageNumber: () => number | null;
  readonly isSlicerOpen: () => boolean;
  readonly nextLoadToken: () => number;
  readonly getLoadToken: () => number;
  readonly setSlicerOpen: (open: boolean) => void;
  readonly setSlicerLoading: (loading: boolean) => void;
  readonly setSlicerImageSource: (src: string | HTMLCanvasElement | Blob | null) => void;
  readonly setSlicerPageNumber: (page: number | null) => void;
  readonly setSlicerInitialBox2d: (box: [number, number, number, number] | null) => void;
  readonly setActiveSlicingUsesPageSource: (uses: boolean) => void;
  readonly markForCheck: () => void;
}

export function openStagingSlicerForPageHelper(
  host: StagingSlicerLoadHost,
  q: IStagedQuestion,
  optionIndex: number | null,
  requestedPage: number | null | undefined,
  initialBox: [number, number, number, number] | null
): void {
  const { store } = host;
  const total = Math.max(1, store.totalPages());
  const targetPage = Math.max(1, Math.min(total, Math.floor(requestedPage || q.pageNumber || 1)));
  const token = host.nextLoadToken();
  host.setSlicerPageNumber(targetPage);

  const syncPageSrc = host.canvasCache.resolveSlicerSource({
    activeQuestion: q,
    overridePageNumber: targetPage,
    currentCanvas: store.currentCanvas,
    currentCanvasPageNumber: host.getCurrentCanvasPageNumber(),
    currentDataUrl: store.currentDataUrl(),
    fileType: store.fileType(),
    uploadedImages: store.uploadedImages()
  });

  if (syncPageSrc) {
    host.setActiveSlicingUsesPageSource(true);
    host.setSlicerInitialBox2d(initialBox ? [...initialBox] : null);
    host.setSlicerImageSource(syncPageSrc);
    host.setSlicerLoading(false);
    host.setSlicerOpen(true);
    return;
  }

  const session = store.buildCachedFileSession();
  const canRenderAsync = Boolean(
    session.file ||
      session.remoteFileUrl ||
      session.remoteFileUrls?.length ||
      session.uploadedImages?.length
  );

  if (!canRenderAsync) {
    const optFallback =
      optionIndex !== null
        ? q.option_image_urls?.[optionIndex] || q.localOptionCropPreviewUrls?.[optionIndex] || null
        : null;
    host.setActiveSlicingUsesPageSource(false);
    host.setSlicerInitialBox2d(null);
    host.setSlicerImageSource(optFallback);
    host.setSlicerLoading(false);
    host.setSlicerOpen(true);
    return;
  }

  host.setActiveSlicingUsesPageSource(true);
  host.setSlicerInitialBox2d(initialBox ? [...initialBox] : null);
  host.setSlicerImageSource(null);
  host.setSlicerLoading(true);
  host.setSlicerOpen(true);

  const resolveAsync = async (): Promise<HTMLCanvasElement | string> => {
    const viewer = store.fileType() === 'pdf' ? host.getPdfViewer() : undefined;
    if (viewer) {
      try {
        const rendered = await viewer.renderPageToDataUrl(targetPage);
        if (rendered.canvas && rendered.canvas.width > 0 && rendered.canvas.height > 0) {
          host.canvasCache.put(targetPage, rendered.canvas, store.currentCanvas, store.stagedQuestions(), true);
          return rendered.canvas;
        }
        return rendered.dataUrl;
      } catch {
        // Fall through to standalone offscreen renderer
      }
    }
    const res = await store.fileCloud.resolveExtractionSessionPage(session, targetPage);
    if (res.downloadedPdfFile) store.uploadedFile.set(res.downloadedPdfFile);
    if (res.source instanceof HTMLCanvasElement) {
      host.canvasCache.put(res.pageNumber, res.source, store.currentCanvas, store.stagedQuestions());
    }
    return res.source;
  };

  void resolveAsync()
    .then((resolvedSrc) => {
      if (token !== host.getLoadToken() || !host.isSlicerOpen()) return;
      host.setSlicerImageSource(resolvedSrc);
      host.setSlicerLoading(false);
      host.markForCheck();
    })
    .catch(() => {
      if (token !== host.getLoadToken()) return;
      const optFallback =
        optionIndex !== null
          ? q.option_image_urls?.[optionIndex] || q.localOptionCropPreviewUrls?.[optionIndex] || null
          : null;
      if (optFallback) {
        host.setActiveSlicingUsesPageSource(false);
        host.setSlicerInitialBox2d(null);
        host.setSlicerImageSource(optFallback);
        host.setSlicerLoading(false);
      } else {
        host.setSlicerLoading(false);
        host.setSlicerOpen(false);
        store.errorMessage.set(
          host.isArabic()
            ? `تعذر تحميل صفحة ${targetPage} للقص. يرجى المحاولة مرة أخرى.`
            : `Failed to load page ${targetPage} for cropping. Please try again.`
        );
      }
      host.markForCheck();
    });
}

export function isPdfUploadFile(file: File): boolean {
  const lowerType = (file.type || '').toLowerCase();
  return (
    lowerType === 'application/pdf' ||
    lowerType === 'application/x-pdf' ||
    lowerType === 'application/acrobat' ||
    file.name.toLowerCase().endsWith('.pdf')
  );
}

export function isImageUploadFile(file: File): boolean {
  const lowerType = (file.type || '').toLowerCase();
  return lowerType.startsWith('image/') || /\.(png|jpe?g|webp|bmp|gif)$/i.test(file.name);
}

export function doesSessionNeedRecovery(params: {
  effectiveSession: ICachedFileSession | null;
  uploadedFile: File | null;
  uploadedImagesCount: number;
  currentCanvas: HTMLCanvasElement | null;
  currentDataUrl: string | null;
}): boolean {
  const s = params.effectiveSession;
  if (!s) return false;
  return Boolean(
    (!params.uploadedFile && !params.currentCanvas && !params.currentDataUrl) ||
      (s.fileType === 'pdf' && !params.uploadedFile && (s.file || s.remoteFileUrl)) ||
      (s.fileType === 'image' &&
        params.uploadedImagesCount === 0 &&
        !params.currentCanvas &&
        (s.dataUrl || s.uploadedImages?.length || s.remoteFileUrl || s.remoteFileUrls?.length))
  );
}

export function restoreStagedQuestionSnapshot(
  list: readonly IStagedQuestion[],
  id: string
): { updated: IStagedQuestion[]; didRestore: boolean } {
  let didRestore = false;
  const updated = list.map((item) => {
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
      option_boxes_2d: Array.isArray(snap.option_boxes_2d)
        ? snap.option_boxes_2d.map((b) => (Array.isArray(b) ? ([...b] as [number, number, number, number]) : null))
        : undefined,
      option_image_urls: Array.isArray(snap.option_image_urls) ? [...snap.option_image_urls] : undefined,
      localOptionCropBlobs: Array.isArray(snap.localOptionCropBlobs) ? [...snap.localOptionCropBlobs] : undefined,
      localOptionCropPreviewUrls: Array.isArray(snap.localOptionCropPreviewUrls)
        ? [...snap.localOptionCropPreviewUrls]
        : undefined,
      correct_option_index: snap.correct_option_index,
      acceptedAnswers: restoredAccepted,
      accepted_answers: restoredAccepted ? [...restoredAccepted] : undefined,
      points: snap.points,
      moduleIndex: (snap.moduleIndex === 2 ? 2 : 1) as 1 | 2,
      source_question_number: snap.source_question_number,
      answer_key_value: snap.answer_key_value,
      answer_key_matched: snap.answer_key_matched,
      ai_fallback_solved: snap.ai_fallback_solved,
      ai_fallback_warning_dismissed: undefined,
      model_answer_text: snap.model_answer_text,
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
  });
  return { updated, didRestore };
}

export function buildDeleteStagedDialog(isAr: boolean, onConfirm: () => void): IConfirmationDialogState {
  return {
    title: isAr ? 'تأكيد حذف السؤال' : 'Confirm Question Deletion',
    message: isAr ? 'استبعاد هذا السؤال من المراجعة؟' : 'Remove this question from staging?',
    confirmText: isAr ? 'حذف' : 'Delete',
    cancelText: isAr ? 'إلغاء' : 'Cancel',
    onConfirm
  };
}

export function buildRemoveDiagramDialog(isAr: boolean, onConfirm: () => void): IConfirmationDialogState {
  return {
    title: isAr ? 'إزالة الرسم الهندسي' : 'Remove Diagram',
    message: isAr ? 'إزالة هذا الرسم؟' : 'Remove cropped image?',
    confirmText: isAr ? 'إزالة' : 'Remove',
    cancelText: isAr ? 'إلغاء' : 'Cancel',
    onConfirm
  };
}

export function buildUndoOriginalDialog(isAr: boolean, onConfirm: () => void): IConfirmationDialogState {
  return {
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
    onConfirm
  };
}

export function applySliceResultToStaged(
  list: readonly IStagedQuestion[],
  targetId: string,
  result: ISliceResult,
  croppedPageNumber?: number | null
): IStagedQuestion[] {
  return list.map((item) =>
    item.id === targetId
      ? {
          ...item,
          ...(typeof croppedPageNumber === 'number' && croppedPageNumber >= 1
            ? { pageNumber: Math.floor(croppedPageNumber) }
            : {}),
          has_geometry_diagram: true,
          box_2d: result.box_2d || item.box_2d,
          localCropBlob: result.blob,
          localCropPreviewUrl: result.dataUrl,
          question_image_url: null,
          isManualCrop: true
        }
      : item
  );
}

export function applyOptionSliceResultToStaged(
  list: readonly IStagedQuestion[],
  targetId: string,
  optionIndex: number,
  result: ISliceResult,
  preservePageBox = true
): IStagedQuestion[] {
  return list.map((item) => {
    if (item.id !== targetId) return item;
    const len = Math.max(4, item.options?.length || 0, optionIndex + 1);
    const nextBlobs: Array<Blob | null> = Array.from(
      { length: len },
      (_, i) => item.localOptionCropBlobs?.[i] ?? null
    );
    const nextPreviews: Array<string | null> = Array.from(
      { length: len },
      (_, i) => item.localOptionCropPreviewUrls?.[i] ?? null
    );
    const nextUrls: Array<string | null> = Array.from(
      { length: len },
      (_, i) => item.option_image_urls?.[i] ?? null
    );
    const nextBoxes: Array<[number, number, number, number] | null> = Array.from(
      { length: len },
      (_, i) => item.option_boxes_2d?.[i] ?? null
    );
    nextBlobs[optionIndex] = result.blob;
    nextPreviews[optionIndex] = result.dataUrl;
    nextUrls[optionIndex] = null;
    if (preservePageBox && result.box_2d) nextBoxes[optionIndex] = result.box_2d;
    else if (!preservePageBox) nextBoxes[optionIndex] = null;
    return {
      ...item,
      localOptionCropBlobs: nextBlobs,
      localOptionCropPreviewUrls: nextPreviews,
      option_image_urls: nextUrls.some(Boolean) ? nextUrls : undefined,
      option_boxes_2d: nextBoxes.some(Boolean) ? nextBoxes : undefined,
      isManualCrop: true
    };
  });
}

export function clearDiagramFromStaged(
  list: readonly IStagedQuestion[],
  targetId: string
): IStagedQuestion[] {
  return list.map((item) =>
    item.id === targetId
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
  );
}
