import type { AllQuizSubmissionItem, QuestionAnswerDetail } from '../interactive-grading-studio.models';

export interface EssayGradeRequest {
  submission: AllQuizSubmissionItem;
  question: QuestionAnswerDetail;
  decision: 'FULL' | 'HALF' | 'ZERO' | 'CUSTOM';
  customScore?: number;
}
