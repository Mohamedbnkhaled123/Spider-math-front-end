/**
 * Spider Math Educational Platform (v2.2)
 * Phase 14: Interactive Grading Studio Models
 */

import {
  IBaseQuestionMistake,
  ISolutionImageItem,
  QuestionType
} from '@core/models';

export interface GradingMistake extends IBaseQuestionMistake {
  id?: string;
  solutionType?: 'VIDEO' | 'POST';
}

export interface QuestionAnswerDetail {
  questionId?: string;
  questionText: string;
  questionType: QuestionType;
  points: number;
  pointsEarned: number;
  isCorrect: boolean;
  // MCQ fields
  selectedOptionIndex?: number;
  correctOptionIndex?: number;
  options?: string[];
  // INPUT_TEXT fields
  studentTextAnswer?: string;
  acceptedAnswers?: string[];
  modelAnswerText?: string;
  // ESSAY / PHOTO fields
  isPendingManualGrading?: boolean;
  gradingDecision?: 'FULL' | 'HALF' | 'ZERO' | 'CUSTOM' | null;
  studentSolutionImages?: ISolutionImageItem[];
  imageUrl?: string | null;
  uploadedImageUrl?: string | null;
}

export interface AllQuizSubmissionItem {
  id: string;
  studentId: string;
  studentName: string;
  haCode: string;
  parentPhone?: string;
  curriculum: string;
  gradeLevel: string;
  academicTerm?: string;
  country?: string;
  assessmentCurriculum?: string;
  assessmentGradeLevel?: string;
  assessmentId: string;
  assessmentTitle: string;
  assessmentType: 'QUIZ' | 'EXAM' | 'HOMEWORK';
  attemptNumber: number;
  totalPoints: number;
  mcqAutoScore: number;
  essayManualScore: number;
  finalTotalScore: number;
  isFinalScoreOverridden?: boolean;
  scorePercentage: number;
  status: 'PENDING' | 'PUBLISHED' | 'IN_PROGRESS';
  hasEssayQuestions: boolean;
  submittedAt: string;
  submittedAtIso?: string;
  startedAt?: string;
  startedAtIso?: string;
  elapsedTimeSec: number;
  isSuspiciousFastSolve: boolean;
  clockTamperDetected: boolean;
  answers: QuestionAnswerDetail[];
  essayAnswers?: Array<{ question_id: string; points_earned: number; decision?: 'FULL' | 'HALF' | 'ZERO' | 'CUSTOM' }>;
  homeworkImages?: ISolutionImageItem[];
  teacherFeedbackNotes?: string;
  hiddenFromTeacher?: boolean;
}

export interface QuizSubmissionStats {
  totalSubmissions: number;
  pendingReviewCount: number;
  publishedCount: number;
  inProgressCount: number;
  hiddenCount?: number;
}

export interface PendingEssayGrading {
  id: string;
  studentId: string;
  studentName: string;
  haCode: string;
  curriculum?: string;
  gradeLevel?: string;
  academicTerm?: string;
  country?: string;
  assessmentId: string;
  assessmentTitle: string;
  questionNumber: number;
  questionText: string;
  studentAnswerImageWebp: string;
  maxScore: number;
  awardedScore: number;
  generalTeacherNote: string;
  mistakes: GradingMistake[];
  status: 'PENDING' | 'PUBLISHED';
  submittedAt: string;
  submittedAtIso?: string;
}

export interface StudentQuizGroup {
  studentKey: string;
  studentId: string;
  haCode: string;
  studentName: string;
  gradeLevel: string;
  curriculum: string;
  academicTerm?: string;
  country?: string;
  parentPhone?: string;
  totalQuizzes: number;
  publishedQuizzes: number;
  pendingQuizzes: number;
  inProgressQuizzes: number;
  quizzes: AllQuizSubmissionItem[];
}

