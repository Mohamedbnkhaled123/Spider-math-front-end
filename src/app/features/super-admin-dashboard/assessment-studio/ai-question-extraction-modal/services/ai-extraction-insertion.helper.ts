import { HttpClient } from '@angular/common/http';
import { IAdminAssessmentQuestion, IStagedQuestion } from '@core/models';
import { uploadBlobToCloudinary } from '../../../../../shared/utils/box2d-cropper.util';
import { sanitizeMcqOptionsForSave } from '../../../shared/admin-math-answer.util';

async function dataUrlToBlob(dataUrl: string | null | undefined): Promise<Blob | null> {
  if (!dataUrl || !dataUrl.startsWith('data:image/')) return null;
  try {
    const commaIdx = dataUrl.indexOf(',');
    if (commaIdx === -1) return null;
    const header = dataUrl.slice(0, commaIdx);
    const body = dataUrl.slice(commaIdx + 1);
    const mimeMatch = header.match(/^data:([^;]+)/i);
    const mime = mimeMatch ? mimeMatch[1] : 'image/webp';
    if (/;base64/i.test(header)) {
      const binary = atob(body);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) {
        bytes[i] = binary.charCodeAt(i);
      }
      return new Blob([bytes], { type: mime });
    }
    return new Blob([decodeURIComponent(body)], { type: mime });
  } catch {
    try {
      return await fetch(dataUrl).then((r) => r.blob());
    } catch {
      return null;
    }
  }
}

export function optimizeCanvasForAiPayload(
  canvas: HTMLCanvasElement | null,
  fallbackDataUrl: string | null,
  isBrowser: boolean,
  maxDim = 1800,
  quality = 0.9
): string {
  if (
    !canvas ||
    !isBrowser ||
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

export function formatAiExtractionError(err: unknown, isArabic: boolean): string {
  const errObj = typeof err === 'object' && err !== null ? (err as Record<string, unknown>) : null;
  const status = typeof errObj?.['status'] === 'number' ? errObj['status'] : undefined;
  const innerErr = errObj?.['error'];
  let raw = 'Server error';
  if (typeof innerErr === 'object' && innerErr !== null) {
    const innerObj = innerErr as Record<string, unknown>;
    const nestedErr = innerObj['error'] as Record<string, unknown> | undefined;
    raw = String(nestedErr?.['message'] || innerObj['message'] || errObj?.['message'] || raw);
  } else if (typeof innerErr === 'string' && innerErr.trim().length > 0) {
    raw = innerErr.trim();
  } else if (typeof errObj?.['message'] === 'string' && errObj['message']) {
    raw = errObj['message'];
  }

  if (status === 504 || /504|timeout|error occurred with your deployment/i.test(raw)) {
    return isArabic
      ? 'انتهت مهلة الاستجابة من الخادم (504). يرجى المحاولة مرة أخرى أو تقليل عدد الصفحات المحددة.'
      : 'Server gateway timeout (504). Please try again or reduce the number of selected pages.';
  }
  return raw;
}

export function buildFinalQuestionsFromStaged(
  checked: IStagedQuestion[],
  isMultiModule: boolean,
  targetModuleIndex: 1 | 2,
  isArabic: boolean
): IAdminAssessmentQuestion[] {
  return checked.map((q) => {
    const finalImageUrl = q.question_image_url || null;
    const isMcq = q.type === 'MCQ';
    const isInputText = q.type === 'INPUT_TEXT';
    const sanitizedMcq = isMcq
      ? sanitizeMcqOptionsForSave(q.options, q.correct_option_index, isArabic, q.option_image_urls)
      : { options: [] as string[], optionImageUrls: undefined, correctIndex: 0 };

    const validAccepted = isInputText
      ? (q.acceptedAnswers || q.accepted_answers || [])
          .map((a) => (a || '').trim())
          .filter(Boolean)
      : undefined;

    return {
      id: `q_ai_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`,
      order: 0,
      type: q.type,
      textAr:
        q.question_text.trim() ||
        (finalImageUrl
          ? isArabic
            ? 'حل المسألة الآتية'
            : 'Solve the following problem'
          : ''),
      questionImageUrl: finalImageUrl,
      options: sanitizedMcq.options,
      ...(sanitizedMcq.optionImageUrls ? { optionImageUrls: sanitizedMcq.optionImageUrls } : {}),
      correctOptionIndex: sanitizedMcq.correctIndex,
      acceptedAnswers: isInputText
        ? validAccepted && validAccepted.length > 0
          ? validAccepted
          : []
        : undefined,
      points: q.points > 0 ? q.points : 1,
      topicId: q.topicId || null,
      topicKey: q.topicKey || null,
      explanationAr: (q.model_answer_text || '').trim(),
      ...(typeof q.pageNumber === 'number' && q.pageNumber >= 1
        ? { sourcePageNumber: Math.floor(q.pageNumber) }
        : {}),
      ...(Array.isArray(q.box_2d) && q.box_2d.length === 4
        ? { sourceBox2d: [...q.box_2d] as [number, number, number, number] }
        : {}),
      moduleIndex: isMultiModule
        ? q.moduleIndex === 2
          ? 2
          : q.moduleIndex === 1
            ? 1
            : targetModuleIndex === 2
              ? 2
              : 1
        : 1
    };
  });
}

/**
 * Uploads all pending question and option crops directly to Cloudinary.
 * Never falls back to raw base64 data URLs — propagates upload/conversion errors cleanly.
 */
export async function uploadAndPrepareStagedQuestions(
  checked: IStagedQuestion[],
  isMultiModule: boolean,
  targetModuleIndex: 1 | 2,
  isArabic: boolean,
  http: HttpClient
): Promise<IAdminAssessmentQuestion[]> {
  for (const q of checked) {
    if (
      !q.question_image_url &&
      (q.localCropBlob || q.localCropPreviewUrl?.startsWith('data:image/'))
    ) {
      const blobToUpload = q.localCropBlob || (await dataUrlToBlob(q.localCropPreviewUrl));
      if (!blobToUpload) {
        throw new Error('FAILED_TO_CONVERT_QUESTION_CROP_TO_BLOB');
      }
      q.question_image_url = await uploadBlobToCloudinary(
        blobToUpload,
        'question',
        http,
        q.isManualCrop ? { maxWidth: 1600 } : undefined
      );
    }

    if (
      q.type === 'MCQ' &&
      (q.localOptionCropBlobs?.some(Boolean) || q.localOptionCropPreviewUrls?.some(Boolean))
    ) {
      const optLen = Math.max(
        q.options?.length || 0,
        q.localOptionCropBlobs?.length || 0,
        q.localOptionCropPreviewUrls?.length || 0,
        q.option_image_urls?.length || 0
      );
      const nextOptUrls: Array<string | null> = Array.from(
        { length: optLen },
        (_, idx) => q.option_image_urls?.[idx] || null
      );
      for (let optIdx = 0; optIdx < optLen; optIdx++) {
        if (nextOptUrls[optIdx]) continue;
        const localBlob = q.localOptionCropBlobs?.[optIdx] || null;
        const localPreview = q.localOptionCropPreviewUrls?.[optIdx] || null;
        if (!localBlob && !localPreview?.startsWith('data:image/')) continue;
        const blobToUpload = localBlob || (await dataUrlToBlob(localPreview));
        if (!blobToUpload) {
          throw new Error('FAILED_TO_CONVERT_OPTION_CROP_TO_BLOB');
        }
        nextOptUrls[optIdx] = await uploadBlobToCloudinary(blobToUpload, 'question', http, {
          maxWidth: 900
        });
      }
      q.option_image_urls = nextOptUrls.some(Boolean) ? nextOptUrls : undefined;
    }
  }

  return buildFinalQuestionsFromStaged(checked, isMultiModule, targetModuleIndex, isArabic);
}
