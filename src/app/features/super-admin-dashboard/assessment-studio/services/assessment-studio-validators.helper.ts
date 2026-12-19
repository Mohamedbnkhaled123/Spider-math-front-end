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
    const trimmedOpts = (draft.options || []).map((o) => (o || '').trim());
    if (trimmedOpts.some((o) => !o)) {
      return isArabic ? 'املأ جميع الخيارات الأربعة' : 'Fill all 4 options';
    }
    if (new Set(trimmedOpts).size < trimmedOpts.length) {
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

  for (const q of asm.questions) {
    if (q.type === 'MCQ') {
      const opts = (q.options || []).map((o) => (o || '').trim());
      if (opts.length < 2) {
        return { error: `س${q.order}: أضف خيارين على الأقل`, tab: 'QUESTIONS' };
      }
      if (opts.some((o) => !o)) {
        return { error: `س${q.order}: املأ جميع الخيارات`, tab: 'QUESTIONS' };
      }
      if (new Set(opts).size < opts.length) {
        return { error: `س${q.order}: الخيارات متطابقة`, tab: 'QUESTIONS' };
      }
      if (
        q.correctOptionIndex === undefined ||
        q.correctOptionIndex === null ||
        q.correctOptionIndex < 0 ||
        q.correctOptionIndex >= opts.length
      ) {
        return { error: `س${q.order}: حدد الإجابة الصحيحة`, tab: 'QUESTIONS' };
      }
    } else if (q.type === 'INPUT_TEXT') {
      const answers = (q.acceptedAnswers || []).map((a) => (a || '').trim()).filter(Boolean);
      if (answers.length === 0) {
        return { error: `س${q.order}: أضف إجابة مقبولة`, tab: 'QUESTIONS' };
      }
    }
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
