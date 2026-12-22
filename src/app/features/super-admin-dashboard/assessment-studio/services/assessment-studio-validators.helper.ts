import { AdminQuestionComposerDraft } from '../../shared/admin-question-composer/admin-question-composer.component';
import { AssessmentItem } from '../assessment-studio.models';

export function validateQuestionDraftHelper(
  draft: AdminQuestionComposerDraft,
  isArabic: boolean
): string | null {
  const text = (draft.textAr || '').trim();
  if (!text && !draft.imageUrl) {
    return isArabic ? 'أدخل نص السؤال أو صورته' : 'Enter question text or image';
  }
  if (draft.type === 'MCQ') {
    const rawOpts = draft.options || [];
    const rawImgs = draft.optionImageUrls || [];
    const trimmedOpts = rawOpts.map((o) => (o || '').trim());
    const trimmedImgs = rawOpts.map((_, idx) => (rawImgs[idx] || '').trim());
    if (trimmedOpts.some((o, idx) => !o && !trimmedImgs[idx])) {
      return isArabic ? 'املأ جميع الخيارات الأربعة (نص أو صورة)' : 'Fill all 4 options (text or image)';
    }
    const uniqueKeys = new Set(trimmedOpts.map((o, idx) => `${o}||${trimmedImgs[idx]}`));
    if (uniqueKeys.size < trimmedOpts.length) {
      return isArabic ? 'الخيارات يجب أن تكون مختلفة' : 'Options must be unique';
    }
  } else if (draft.type === 'INPUT_TEXT') {
    const validAccepted = (draft.acceptedAnswers || []).map((a) => (a || '').trim()).filter(Boolean);
    if (validAccepted.length === 0) {
      return isArabic ? 'أضف إجابة مقبولة' : 'Add accepted answer';
    }
  }
  return null;
}

export function validateAssessmentBeforeSaveHelper(
  asm: AssessmentItem,
  isArabic: boolean
): { error: string; tab: 'SETTINGS' | 'QUESTIONS' } | null {
  const rawTitle = (asm.titleAr || asm.titleEn || '').trim();
  if (!rawTitle) {
    return {
      error: isArabic ? 'أدخل عنوان الامتحان' : 'Enter assessment title',
      tab: 'SETTINGS'
    };
  }

  if (asm.isScheduled) {
    if (!asm.availableFrom && !asm.availableUntil) {
      return { error: 'اضبط موعد الجدولة.', tab: 'SETTINGS' };
    }
    if (asm.availableFrom && asm.availableUntil) {
      const fromDate = new Date(asm.availableFrom);
      const untilDate = new Date(asm.availableUntil);
      if (isNaN(fromDate.getTime()) || isNaN(untilDate.getTime())) {
        return {
          error: isArabic ? 'تاريخ الجدولة غير صالح' : 'Invalid schedule date',
          tab: 'SETTINGS'
        };
      }
      if (untilDate <= fromDate) {
        return { error: 'يجب أن يلي الإغلاق البدء.', tab: 'SETTINGS' };
      }
    }
  }

  if (asm.delayedAnswerReveal) {
    const untilDate = asm.availableUntil ? new Date(asm.availableUntil) : null;
    if (!asm.isScheduled || !untilDate || isNaN(untilDate.getTime())) {
      return {
        error: isArabic
          ? 'يجب تفعيل الجدولة وتحديد موعد إغلاق الامتحان عند تفعيل تأجيل إظهار الدرجات والإجابات.'
          : 'Closing deadline is required when delayed score & answer reveal is enabled.',
        tab: 'SETTINGS'
      };
    }
  }

  if (!asm.questions || asm.questions.length === 0) {
    return {
      error: isArabic ? 'أضف سؤالاً واحداً على الأقل' : 'Add at least one question',
      tab: 'QUESTIONS'
    };
  }

  let firstQuestionError: string | null = null;
  let validQuestionsCount = 0;

  for (let i = 0; i < asm.questions.length; i++) {
    const q = asm.questions[i];
    const order = q.order || i + 1;
    let qErr: string | null = null;

    const text = (q.textAr || '').trim();
    const imgUrl = (q.questionImageUrl || '').trim();
    if (!text && !imgUrl) {
      qErr = isArabic ? `س${order}: أدخل نص السؤال أو صورته` : `Q${order}: Enter text or image`;
    } else if (imgUrl && !/^https:\/\//i.test(imgUrl)) {
      qErr = isArabic
        ? `س${order}: صورة السؤال لم تكتمل عملية رفعها، يرجى إعادة رفع الصورة`
        : `Q${order}: Question image was not uploaded properly`;
    } else if (q.type === 'MCQ') {
      const rawOpts = q.options || [];
      const rawImgs = q.optionImageUrls || [];
      const opts = rawOpts.map((o) => (o || '').trim());
      const optImgs = rawOpts.map((_, idx) => (rawImgs[idx] || '').trim());
      if (opts.length < 2) {
        qErr = `س${order}: أضف خيارين على الأقل`;
      } else if (opts.some((o, idx) => !o && !optImgs[idx])) {
        qErr = `س${order}: املأ جميع الخيارات (نص أو صورة)`;
      } else if (optImgs.some((u) => Boolean(u) && !/^https:\/\//i.test(u))) {
        qErr = isArabic
          ? `س${order}: صورة أحد الاختيارات لم تكتمل عملية رفعها، يرجى إعادة الرفع`
          : `Q${order}: An option image was not uploaded properly`;
      } else if (new Set(opts.map((o, idx) => `${o}||${optImgs[idx]}`)).size < opts.length) {
        qErr = `س${order}: الخيارات متطابقة`;
      } else if (
        q.correctOptionIndex === undefined ||
        q.correctOptionIndex === null ||
        q.correctOptionIndex < 0 ||
        q.correctOptionIndex >= opts.length
      ) {
        qErr = `س${order}: حدد الإجابة الصحيحة`;
      }
    } else if (q.type === 'INPUT_TEXT') {
      const answers = (q.acceptedAnswers || []).map((a) => (a || '').trim()).filter(Boolean);
      if (answers.length === 0) {
        qErr = `س${order}: أضف إجابة مقبولة`;
      }
    }

    if (qErr) {
      if (!firstQuestionError) firstQuestionError = qErr;
    } else {
      validQuestionsCount++;
    }
  }

  // Only block save when EVERY question is invalid; if at least one question is valid,
  // allow backend partial save to persist valid questions and report skipped broken ones.
  if (validQuestionsCount === 0 && firstQuestionError) {
    return { error: firstQuestionError, tab: 'QUESTIONS' };
  }

  return null;
}

export function extractAssessmentHttpErrorHelper(
  err: any,
  fallback: string,
  isArabic: boolean
): string {
  let errorMsg = err?.error?.error?.message || err?.error?.message;
  if (err?.error?.error?.details && Array.isArray(err.error.error.details)) {
    const first = err.error.error.details[0];
    if (first?.message) errorMsg = first.message;
  }
  if (err?.name === 'TimeoutError') {
    return isArabic
      ? 'انتهت مهلة حفظ الامتحان، يرجى التحقق من الاتصال والمحاولة مرة أخرى.'
      : 'Save request timed out. Please check your connection and try again.';
  }
  return errorMsg || fallback;
}
