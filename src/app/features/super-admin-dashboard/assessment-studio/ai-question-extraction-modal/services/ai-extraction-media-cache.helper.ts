import { ICachedFileSession, IStagedQuestion } from '@core/models';
import { ISliceResult } from '../../../../../shared/components/manual-image-slicer-modal/manual-image-slicer-modal.models';
import { IConfirmationDialogState } from '../ai-question-extraction-modal.models';
import { RenderedImageEntry } from './ai-extraction-file-cloud.service';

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
    currentCanvas: HTMLCanvasElement | null;
    currentCanvasPageNumber: number | null;
    currentDataUrl: string | null;
    fileType: 'pdf' | 'image' | null;
    uploadedImages: readonly RenderedImageEntry[];
  }): string | HTMLCanvasElement | Blob | null {
    const q = params.activeQuestion;
    if (!q) {
      return params.currentCanvas || params.currentDataUrl;
    }
    const p = q.pageNumber;
    if (typeof p === 'number' && p >= 1) {
      const cachedCanvas = this.cache.get(p);
      if (cachedCanvas) return cachedCanvas;
      if (params.currentCanvas && params.currentCanvasPageNumber === p) {
        return params.currentCanvas;
      }
      if (params.fileType === 'image') {
        const imgCanvas = params.uploadedImages[p - 1]?.canvas;
        if (imgCanvas) return imgCanvas;
      }
      return (
        q.pageDataUrl ||
        (params.currentCanvasPageNumber === p ? params.currentDataUrl : null) ||
        params.currentDataUrl ||
        params.currentCanvas
      );
    }
    return params.currentCanvas || q.pageDataUrl || params.currentDataUrl;
  }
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
  result: ISliceResult
): IStagedQuestion[] {
  return list.map((item) =>
    item.id === targetId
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
