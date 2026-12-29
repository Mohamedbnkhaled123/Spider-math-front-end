export type AssessmentModelAnswerState = 'COMPLETE' | 'PARTIAL' | 'NONE';

export interface IAssessmentModelAnswerStatus {
  readonly state: AssessmentModelAnswerState;
  readonly answeredCount: number;
  readonly totalCount: number;
  readonly labelAr: string;
  readonly labelEn: string;
  readonly badgeClass: string;
}

export interface IModelAnswerQuestionLike {
  readonly explanationAr?: string | null;
  readonly modelAnswerText?: string | null;
  readonly model_answer_text?: string | null;
}

/**
 * Computes whether a quiz/assessment has worked step-by-step model answers attached
 * (whether uploaded via an official answer key or solved step-by-step with AI).
 * MCQ choices marked only with `correctOptionIndex` and empty solution text count as NONE.
 */
export function computeAssessmentModelAnswerStatus(
  questions?: ReadonlyArray<IModelAnswerQuestionLike> | null
): IAssessmentModelAnswerStatus {
  const list = Array.isArray(questions) ? questions : [];
  const totalCount = list.length;
  let answeredCount = 0;

  for (const q of list) {
    const rawText = q?.explanationAr ?? q?.modelAnswerText ?? q?.model_answer_text ?? '';
    if (typeof rawText === 'string' && rawText.trim().length > 0) {
      answeredCount += 1;
    }
  }

  if (totalCount > 0 && answeredCount === totalCount) {
    return {
      state: 'COMPLETE',
      answeredCount,
      totalCount,
      labelAr: 'بنموذج إجابة',
      labelEn: 'With Model Answer',
      badgeClass:
        'bg-teal-500/12 text-teal-700 dark:text-teal-300 border-teal-500/30'
    };
  }

  if (answeredCount > 0) {
    return {
      state: 'PARTIAL',
      answeredCount,
      totalCount,
      labelAr: `نموذج إجابة جزئي (${answeredCount}/${totalCount})`,
      labelEn: `Partial Model Answer (${answeredCount}/${totalCount})`,
      badgeClass:
        'bg-amber-500/12 text-amber-700 dark:text-amber-300 border-amber-500/30'
    };
  }

  return {
    state: 'NONE',
    answeredCount: 0,
    totalCount,
    labelAr: 'بدون نموذج إجابة',
    labelEn: 'No Model Answer',
    badgeClass:
      'bg-surface-bg text-text-muted border-surface-border'
  };
}
