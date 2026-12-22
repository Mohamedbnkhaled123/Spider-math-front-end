/**
 * Spider Math Educational Platform (v2.2)
 * Phase 13: Submission Feedback Viewer Models
 */

import {
  IBaseQuestionMistake,
  IBaseQuestionReview,
  ISolutionImageItem
} from '@core/models';

export interface CustomMistakeItem extends IBaseQuestionMistake {
  questionId?: string;
  questionImageUrl?: string | null;
  studentTextAnswer: string;
  correctAnswerText?: string;
  teacherNote?: string | null;
}

export interface QuestionReviewItem extends IBaseQuestionReview {}

export type EssaySolutionImageItem = ISolutionImageItem;

export interface SubmissionFeedbackData {
  submissionId: string;
  assessmentId?: string;
  unitId?: string;
  maxAttempts?: number;
  completedAttemptsCount?: number;
  canRetake?: boolean;
  assessmentTitleAr: string;
  assessmentTitleEn: string;
  unitTitleAr: string;
  unitTitleEn?: string;
  resultVisibility: 'HIDDEN_PENDING_TEACHER' | 'PUBLISHED_TO_STUDENT_AND_PARENT';
  isResultLocked?: boolean;
  resultLockedUntil?: string | null;
  mcqAutoScore?: number | null;
  essayManualScore?: number | null;
  finalTotalScore?: number | null;
  maxScore: number;
  scorePercentage?: number | null;
  gradedAt?: string;
  gradedAtIso?: string;
  hasEssayQuestions?: boolean;
  isReviewExpired?: boolean;
  reviewExpiresAt?: string | null;
  teacherFeedbackNotes?: string;
  customMistakeCases: CustomMistakeItem[];
  questionsReview: QuestionReviewItem[];
  essaySolutionImages: EssaySolutionImageItem[];
}

