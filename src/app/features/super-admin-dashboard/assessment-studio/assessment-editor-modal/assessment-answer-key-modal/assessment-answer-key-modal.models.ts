export type AnswerKeyModuleFilter = 'ALL' | 1 | 2;

export interface IAnswerKeyMatchQuestionInput {
  readonly questionId: string;
  readonly order: number;
  readonly moduleIndex?: 1 | 2;
  readonly moduleQuestionNumber?: number;
  readonly questionType: 'MCQ' | 'ESSAY_PHOTO' | 'ESSAY' | 'INPUT_TEXT';
  readonly questionText: string;
  readonly options: string[];
}

export interface IMatchedAnswerKeyResultItem {
  readonly questionId: string;
  readonly order: number;
  readonly matched: boolean;
  readonly correct_option_index?: number;
  readonly accepted_answers?: string[];
  readonly model_answer_text?: string;
  readonly answer_key_value?: string;
}

export interface IAnswerKeyMatchResponse {
  readonly matches: IMatchedAnswerKeyResultItem[];
  readonly matchedCount: number;
  readonly totalCount: number;
}

export interface IReviewableMatchedAnswer {
  readonly questionId: string;
  readonly order: number;
  readonly moduleIndex?: 1 | 2;
  readonly moduleQuestionNumber?: number;
  readonly questionType: 'MCQ' | 'ESSAY_PHOTO' | 'ESSAY' | 'INPUT_TEXT';
  readonly questionText: string;
  readonly options: string[];
  readonly matched: boolean;
  readonly checked: boolean;
  readonly correctOptionIndex?: number;
  readonly acceptedAnswers?: string[];
  readonly modelAnswerText?: string;
  readonly answerKeyValue?: string;
}

export interface IAppliedAnswerKeyUpdate {
  readonly questionId: string;
  readonly correctOptionIndex?: number;
  readonly acceptedAnswers?: string[];
  readonly explanationAr?: string;
}
