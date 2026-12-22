import { CachedQuestion } from '../offline-db/quiz-cache.models';
import { optimizeCloudinaryUrl } from './cloudinary-url.util';

export type NormalizedQuestionType = 'MCQ' | 'INPUT_TEXT' | 'ESSAY';
export type PlacementQuestionType = 'MCQ' | 'INPUT_TEXT' | 'ESSAY_PHOTO';

export interface INormalizedPlacementOption {
  readonly option_id: string;
  readonly option_text: string;
}

export interface INormalizedPlacementQuestion {
  readonly question_id: string;
  readonly question_type: PlacementQuestionType;
  readonly question_text: string;
  readonly question_image_url?: string | null;
  readonly points: number;
  readonly has_desmos_calculator: boolean;
  readonly options: INormalizedPlacementOption[];
}

/**
 * Resolves a raw question payload's canonical question type (`MCQ` | `INPUT_TEXT` | `ESSAY`).
 * Honors explicit `question_type`/`questionType`/`type`, `accepted_answers`, and `options` presence.
 */
export function resolveCanonicalQuestionType(rawQuestion: any): NormalizedQuestionType {
  const rawType = String(
    rawQuestion?.question_type || rawQuestion?.questionType || rawQuestion?.type || ''
  ).toUpperCase();

  const hasAccepted =
    (Array.isArray(rawQuestion?.accepted_answers) && rawQuestion.accepted_answers.length > 0) ||
    (Array.isArray(rawQuestion?.acceptedAnswers) && rawQuestion.acceptedAnswers.length > 0);

  const hasOptions = Array.isArray(rawQuestion?.options) && rawQuestion.options.length > 0;

  if (rawType === 'INPUT_TEXT' || rawType === 'SHORT_ANSWER' || hasAccepted) {
    return 'INPUT_TEXT';
  }
  if (rawType === 'ESSAY_PHOTO' || rawType === 'ESSAY' || (!hasOptions && !hasAccepted)) {
    return 'ESSAY';
  }
  return 'MCQ';
}

/**
 * Normalizes a raw backend assessment question into the offline `CachedQuestion` contract
 * used by `QuizCacheService` and `AssessmentAttemptViewComponent`.
 */
export function normalizeCachedQuestion(rawQuestion: any, index: number): CachedQuestion {
  const canonicalId = rawQuestion?.id || rawQuestion?._id || `q_${index}`;
  const rawImageUrl = rawQuestion?.question_image_url || rawQuestion?.questionImageUrl || null;
  const rawOptImgs: Array<string | null> = Array.isArray(rawQuestion?.option_image_urls)
    ? rawQuestion.option_image_urls
    : Array.isArray(rawQuestion?.optionImageUrls)
      ? rawQuestion.optionImageUrls
      : [];

  return {
    id: canonicalId,
    _id: canonicalId,
    question_order: rawQuestion?.question_order ?? rawQuestion?.order ?? index + 1,
    question_type: resolveCanonicalQuestionType(rawQuestion),
    question_text_ar: rawQuestion?.question_text_ar || rawQuestion?.question_text || rawQuestion?.textAr || '',
    question_text_en: rawQuestion?.question_text_en || rawQuestion?.textEn || '',
    question_image_url: rawImageUrl ? optimizeCloudinaryUrl(rawImageUrl, 960) : undefined,
    options: (rawQuestion?.options || []).map((opt: any, oIdx: number) => {
      const optImgRaw =
        (typeof opt === 'object' ? (opt?.imageUrl || opt?.image_url) : null) ||
        rawOptImgs[oIdx] ||
        null;
      return {
        option_index: typeof opt === 'object' ? (opt.optionIndex ?? opt.option_index ?? oIdx) : oIdx,
        text_ar: typeof opt === 'string' ? opt : (opt?.textAr || opt?.text_ar || opt?.text || ''),
        text_en: typeof opt === 'string' ? opt : (opt?.textEn || opt?.text_en || opt?.text || ''),
        ...(optImgRaw ? { image_url: optimizeCloudinaryUrl(optImgRaw, 640) } : {})
      };
    }),
    points: rawQuestion?.points ?? 1,
    module_index: rawQuestion?.module_index === 2 || rawQuestion?.moduleIndex === 2 ? 2 : 1,
    requires_desmos: !!(rawQuestion?.requires_desmos || rawQuestion?.requiresDesmos)
  };
}

/**
 * Normalizes a raw placement-test question payload into the public placement runner contract.
 */
export function normalizePlacementQuestion(
  rawQuestion: any,
  index: number,
  defaultDesmos: boolean = false
): INormalizedPlacementQuestion {
  const rawType = String(
    rawQuestion?.question_type || rawQuestion?.questionType || rawQuestion?.type || ''
  ).toUpperCase();
  const hasAccepted =
    (Array.isArray(rawQuestion?.accepted_answers) && rawQuestion.accepted_answers.length > 0) ||
    (Array.isArray(rawQuestion?.acceptedAnswers) && rawQuestion.acceptedAnswers.length > 0);
  const hasOpts = Array.isArray(rawQuestion?.options) && rawQuestion.options.length > 0;

  const questionType: PlacementQuestionType =
    rawType === 'INPUT_TEXT' || rawType === 'SHORT_ANSWER' || hasAccepted
      ? 'INPUT_TEXT'
      : rawType === 'ESSAY_PHOTO' || rawType === 'ESSAY' || !hasOpts
        ? 'ESSAY_PHOTO'
        : 'MCQ';

  const rawImageUrl = rawQuestion?.question_image_url || rawQuestion?.questionImageUrl || null;

  return {
    question_id: rawQuestion?.question_id || rawQuestion?.id || `q_${index}`,
    question_type: questionType,
    question_text: rawQuestion?.question_text || rawQuestion?.questionText || '',
    question_image_url: rawImageUrl ? optimizeCloudinaryUrl(rawImageUrl, 960) : undefined,
    points: rawQuestion?.points || 5,
    has_desmos_calculator: rawQuestion?.has_desmos_calculator ?? defaultDesmos,
    options: (rawQuestion?.options || []).map((opt: any, optIdx: number) => {
      if (typeof opt === 'string') {
        return { option_id: `opt_${optIdx}`, option_text: opt };
      }
      return {
        option_id: opt?.option_id || `opt_${optIdx}`,
        option_text: opt?.option_text || opt?.text || String(opt)
      };
    })
  };
}
