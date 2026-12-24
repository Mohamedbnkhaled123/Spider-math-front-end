import { ISolutionImageItem, IStudentAssessmentQuestion, StudentQuestionType } from '@core/models';
import { ActiveQuizRecord } from '../../../core/offline-db/quiz-cache.models';
import { normalizeCachedQuestion, resolveCanonicalQuestionType } from '../../../core/utils/quiz-question-normalizer.util';
import { UploadedHomeworkImage } from '../../../shared/components/image-compressor-uploader/image-compressor-uploader.models';
import { IExamTelemetrySnapshot, IQuestionTimingEntry } from '../../../shared/utils/exam-telemetry-tracker.util';

export interface IBuiltAssessmentSubmission {
  readonly mcqAnswers: Array<{ question_id: string; selected_option_index: number }>;
  readonly textAnswers: Array<{ question_id: string; text_answer: string }>;
  readonly homeworkImgs: Array<{
    question_id?: string;
    image_url: string;
    size_kb?: number;
    rotation_deg: number;
  }>;
  readonly totalElapsedSec: number;
  readonly clientStartedAt: string;
  readonly payload: {
    idempotency_key: string;
    mcq_answers: Array<{ question_id: string; selected_option_index: number }>;
    text_answers: Array<{ question_id: string; text_answer: string }>;
    uploaded_solution_imgs: Array<{
      question_id?: string;
      image_url: string;
      size_kb?: number;
      rotation_deg: number;
    }>;
    client_started_at: string;
    client_submitted_at: string;
    elapsed_time_sec: number;
    question_timings: IQuestionTimingEntry[];
    tab_switch_count: number;
    last_tab_switch_at: string | null;
    is_auto_submit: boolean;
    is_offline_cached: boolean;
    offline_disconnect_count: number;
    assessment_updated_at?: string | null;
  };
}

export interface IAssessmentStartErrorAction {
  readonly redirectFeedbackId?: string;
  readonly alertMessage?: string;
}

/**
 * Maps cached/raw assessment questions to the student runner question contract
 * using the canonical shared question normalizer.
 */
export function mapCachedQuestionsToStudentQuestions(
  rawQuestions: ReadonlyArray<any> = []
): IStudentAssessmentQuestion[] {
  return rawQuestions.map((raw, idx) => {
    const normalized = normalizeCachedQuestion(raw, idx);
    return {
      id: normalized.id || normalized._id,
      order: normalized.question_order ?? idx + 1,
      textAr: normalized.question_text_ar,
      textEn: normalized.question_text_en,
      questionImageUrl: normalized.question_image_url || null,
      options: (normalized.options || []).map((opt) => ({
        optionIndex: opt.option_index,
        textAr: opt.text_ar,
        textEn: opt.text_en,
        ...(opt.image_url ? { imageUrl: opt.image_url } : {})
      })),
      points: normalized.points || 1,
      requiresDesmos: !!normalized.requires_desmos,
      type: (normalized.question_type || resolveCanonicalQuestionType(raw)) as StudentQuestionType,
      moduleIndex: normalized.module_index === 2 ? 2 : 1
    };
  });
}

function normalizePositiveSizeKb(value: unknown): number | undefined {
  if (typeof value !== 'number' && typeof value !== 'string') return undefined;
  if (typeof value === 'string' && !value.trim()) return undefined;
  const numeric = Number(value);
  return Number.isFinite(numeric) && numeric > 0 ? numeric : undefined;
}

function normalizeNonNegativeElapsedSec(value: unknown): number {
  const numeric = Number(value);
  return Number.isFinite(numeric) && numeric > 0 ? numeric : 0;
}

function normalizeRotationDeg(value: unknown): number {
  const numeric = Number(value);
  return Number.isFinite(numeric) ? numeric : 0;
}

/**
 * Merges newly uploaded solution photos (with real size and rotation metadata)
 * into existing per-question images. MCQ keeps only the latest photo; Essay preserves up to 2 pages.
 */
export function mergeUploadedQuestionImages(
  existingImages: ReadonlyArray<ISolutionImageItem>,
  questionId: string,
  uploadedItems: ReadonlyArray<UploadedHomeworkImage>,
  isMcq: boolean
): ISolutionImageItem[] {
  const newItems: ISolutionImageItem[] = uploadedItems
    .filter((item) => typeof item?.url === 'string' && item.url.trim().length > 0)
    .map((item) => {
      const sizeKb = normalizePositiveSizeKb(item.sizeKb);
      return {
        questionId,
        imageUrl: item.url.trim(),
        rotationDeg: normalizeRotationDeg(item.rotationDeg),
        ...(sizeKb !== undefined ? { sizeKb } : {})
      };
    });

  if (newItems.length === 0) {
    return existingImages.map((ex) => {
      const sizeKb = normalizePositiveSizeKb(ex.sizeKb);
      return {
        questionId,
        imageUrl: ex.imageUrl,
        rotationDeg: normalizeRotationDeg(ex.rotationDeg ?? (ex as any).rotation),
        ...(sizeKb !== undefined ? { sizeKb } : {})
      };
    });
  }

  if (isMcq) {
    return newItems.slice(-1);
  }

  const newUrls = new Set(newItems.map((item) => item.imageUrl));
  const existingFiltered: ISolutionImageItem[] = existingImages
    .filter((ex) => !newUrls.has(ex.imageUrl))
    .map((ex) => {
      const sizeKb = normalizePositiveSizeKb(ex.sizeKb);
      return {
        questionId,
        imageUrl: ex.imageUrl,
        rotationDeg: normalizeRotationDeg(ex.rotationDeg ?? (ex as any).rotation),
        ...(sizeKb !== undefined ? { sizeKb } : {})
      };
    });

  return [...existingFiltered, ...newItems].slice(-2);
}

/**
 * Constructs the online/offline assessment submission payload from a completed Dexie quiz record.
 */
export function buildAssessmentSubmissionPayload(
  record: ActiveQuizRecord | null | undefined,
  idempotencyKey: string,
  isAutoSubmit: boolean,
  telemetry?: IExamTelemetrySnapshot
): IBuiltAssessmentSubmission {
  const mcqAnswers = Object.entries(record?.selectedAnswers ?? {}).map(
    ([question_id, selected_option_index]) => ({
      question_id,
      selected_option_index: Number(selected_option_index)
    })
  );

  const textAnswers = Object.entries(record?.textAnswers ?? {}).map(
    ([question_id, text_answer]) => ({
      question_id,
      text_answer: String(text_answer)
    })
  );

  const homeworkImgs = (record?.uploadedImages ?? []).map((img) => {
    const sizeKb = normalizePositiveSizeKb(img.sizeKb);
    return {
      question_id: img.questionId,
      image_url: img.imageUrl,
      ...(sizeKb !== undefined ? { size_kb: sizeKb } : {}),
      rotation_deg: normalizeRotationDeg(img.rotationDeg ?? (img as any).rotation)
    };
  });

  const module1Elapsed = normalizeNonNegativeElapsedSec(record?.module1ElapsedSeconds);
  const currentModuleElapsed = normalizeNonNegativeElapsedSec(record?.elapsedSeconds);
  const totalElapsedSec = Math.round(module1Elapsed + currentModuleElapsed);
  const clientStartedAt = record?.clientStartedAt ?? new Date().toISOString();

  return {
    mcqAnswers,
    textAnswers,
    homeworkImgs,
    totalElapsedSec,
    clientStartedAt,
    payload: {
      idempotency_key: idempotencyKey,
      mcq_answers: mcqAnswers,
      text_answers: textAnswers,
      uploaded_solution_imgs: homeworkImgs,
      client_started_at: clientStartedAt,
      client_submitted_at: new Date().toISOString(),
      elapsed_time_sec: totalElapsedSec,
      question_timings: telemetry?.question_timings ?? [],
      tab_switch_count: telemetry?.tab_switch_count ?? 0,
      last_tab_switch_at: telemetry?.last_tab_switch_at ?? null,
      is_auto_submit: isAutoSubmit,
      is_offline_cached: false,
      offline_disconnect_count: 0,
      ...(record?.assessmentUpdatedAt ? { assessment_updated_at: record.assessmentUpdatedAt } : {})
    }
  };
}

/**
 * Resolves the user-facing error handling action when starting an assessment fails.
 */
export function resolveAssessmentStartError(err: any, isArabic: boolean): IAssessmentStartErrorAction {
  const errorCode = err?.error?.error?.code;
  const latestSubId = err?.error?.error?.details?.latestSubmissionId;

  if (errorCode === 'MAX_ATTEMPTS_EXCEEDED' && latestSubId) {
    return { redirectFeedbackId: latestSubId };
  }

  if (errorCode === 'NO_ACTIVE_SUBSCRIPTION_403') {
    return {
      alertMessage:
        err?.error?.error?.message ||
        (isArabic ? 'هذا الاختبار للمشتركين فقط.' : 'Assessment is for subscribers only.')
    };
  }

  if (errorCode === 'FORBIDDEN_403') {
    return {
      alertMessage:
        err?.error?.error?.message ||
        (isArabic ? 'هذا الاختبار غير متاح لصفك.' : 'Not available for your grade.')
    };
  }

  if (errorCode === 'ASSESSMENT_NOT_STARTED_YET') {
    return { alertMessage: isArabic ? 'لم يحن موعد الاختبار.' : 'Not open yet.' };
  }

  if (errorCode === 'ASSESSMENT_EXPIRED') {
    return {
      alertMessage: isArabic
        ? 'انتهى موعد تسليم هذا الاختبار.'
        : 'Submission deadline has passed.'
    };
  }

  return {
    alertMessage:
      err?.error?.error?.message ||
      err?.error?.message ||
      (isArabic ? 'تعذر بدء الاختبار حالياً.' : 'Unable to start assessment.')
  };
}

/**
 * Returns a user-facing error message when the backend explicitly rejects an online
 * submission with a deterministic 4xx client/validation error (400/403/404/409).
 * Returns null for transient network/5xx/429 failures that should fall back to offline sync.
 */
export function resolveOnlineSubmissionClientError(err: unknown, isArabic: boolean): string | null {
  const errObj = err as {
    status?: number;
    error?: { error?: { message?: string }; message?: string };
  } | null;
  const status = Number(errObj?.status);
  if (status !== 400 && status !== 403 && status !== 404 && status !== 409) {
    return null;
  }
  const serverMessage =
    typeof errObj?.error?.error?.message === 'string' && errObj.error.error.message.trim()
      ? errObj.error.error.message.trim()
      : typeof errObj?.error?.message === 'string' && errObj.error.message.trim()
        ? errObj.error.message.trim()
        : '';
  if (serverMessage) {
    return serverMessage;
  }
  return isArabic
    ? 'تعذر تسليم التقييم. يرجى مراجعة الإجابات والمحاولة مرة أخرى.'
    : 'Unable to submit assessment. Please review your answers and try again.';
}

/**
 * Formats the unanswered questions warning message before module transition or submission.
 */
export function formatUnansweredQuestionsWarning(
  unansweredOrders: ReadonlyArray<number>,
  isArabic: boolean
): string {
  const numbersList = unansweredOrders.join('، ');
  return isArabic ? `أجب عن الأسئلة: (${numbersList})` : `Answer remaining: (${numbersList})`;
}

const EXAM_QIDX_PREFIX = 'sm_exam_qidx_v1_';

export function readSavedExamQuestionIndex(assessmentId: string, moduleNum: 1 | 2): number {
  if (!assessmentId || typeof window === 'undefined' || !window.sessionStorage) return 0;
  try {
    const raw = window.sessionStorage.getItem(`${EXAM_QIDX_PREFIX}${assessmentId}_m${moduleNum}`);
    const parsed = raw ? Number.parseInt(raw, 10) : 0;
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
  } catch {
    return 0;
  }
}

export function saveExamQuestionIndex(assessmentId: string, moduleNum: 1 | 2, idx: number): void {
  if (!assessmentId || typeof window === 'undefined' || !window.sessionStorage) return;
  try {
    window.sessionStorage.setItem(`${EXAM_QIDX_PREFIX}${assessmentId}_m${moduleNum}`, String(Math.max(0, idx)));
  } catch {
    // Ignore storage errors
  }
}

export function clearSavedExamQuestionIndex(assessmentId: string): void {
  if (!assessmentId || typeof window === 'undefined' || !window.sessionStorage) return;
  try {
    window.sessionStorage.removeItem(`${EXAM_QIDX_PREFIX}${assessmentId}_m1`);
    window.sessionStorage.removeItem(`${EXAM_QIDX_PREFIX}${assessmentId}_m2`);
  } catch {
    // Ignore storage errors
  }
}
