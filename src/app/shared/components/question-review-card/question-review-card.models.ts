import { ISolutionImageItem, QuestionType } from '@core/models';

export type QuestionReviewCardMode = 'STUDENT' | 'TEACHER';

export interface IQuestionReviewCardItem {
  readonly questionId?: string;
  readonly questionOrder: number;
  readonly questionType: QuestionType;
  readonly questionText: string;
  readonly questionImageUrl?: string | null;
  readonly points: number;
  readonly pointsEarned?: number | null;
  readonly isCorrect?: boolean | null;
  // MCQ fields
  readonly options?: ReadonlyArray<string>;
  readonly optionImageUrls?: ReadonlyArray<string | null>;
  readonly selectedOptionIndex?: number | null;
  readonly correctOptionIndex?: number;
  // INPUT_TEXT fields
  readonly studentTextAnswer?: string;
  readonly acceptedAnswers?: ReadonlyArray<string>;
  readonly correctAnswerText?: string;
  // ESSAY / ESSAY_PHOTO fields
  readonly isPendingManualGrading?: boolean;
  readonly gradingDecision?: 'FULL' | 'HALF' | 'ZERO' | 'CUSTOM' | null;
  readonly studentSolutionImages?: ReadonlyArray<ISolutionImageItem>;
  // Shared step-by-step model answer
  readonly modelAnswerText?: string | null;
}
