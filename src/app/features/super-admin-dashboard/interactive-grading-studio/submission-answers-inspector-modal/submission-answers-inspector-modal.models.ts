import type { AllQuizSubmissionItem, QuestionAnswerDetail } from '../interactive-grading-studio.models';

export interface EssayGradeRequest {
  submission: AllQuizSubmissionItem;
  question: QuestionAnswerDetail;
  decision: 'FULL' | 'HALF' | 'ZERO' | 'CUSTOM';
  customScore?: number;
}

export interface QuestionNoteChangeRequest {
  submission: AllQuizSubmissionItem;
  questionId: string;
  note: string;
}

export interface QuestionNoteSaveRequest {
  submission: AllQuizSubmissionItem;
  question: QuestionAnswerDetail;
}
