/**
 * Spider Math Educational Platform
 * Core Domain Models — Assessments, Questions, Grading & Review Contracts
 * Uses Interface Inheritance (extends) & Utility Types (Omit) for strict role safety.
 */

import {
  CalculatorType,
  ModuleIndex,
  QuestionType,
  StudentQuestionType
} from './academic.models';
import { IAssessmentExtractionSource } from './ai-extraction-session.models';

export interface IBaseAssessmentQuestion {
  id: string;
  order: number;
  type: QuestionType;
  textAr: string;
  textEn?: string;
  questionImageUrl?: string | null;
  points: number;
  moduleIndex?: ModuleIndex;
  topicId?: string | null;
  topicKey?: string | null;
}

export type NormalizedSourceBox2d = [number, number, number, number];

export function normalizeSourcePageNumber(raw: unknown): number | null {
  const num = Number(raw);
  return Number.isFinite(num) && num >= 1 ? Math.floor(num) : null;
}

export function normalizeSourceBox2d(raw: unknown): NormalizedSourceBox2d | null {
  if (!Array.isArray(raw) || raw.length !== 4) return null;
  const parsed = raw.map((n) => Number(n));
  if (!parsed.every((n) => Number.isFinite(n))) return null;
  return parsed.map((n) => Math.max(0, Math.min(1000, Math.round(n)))) as NormalizedSourceBox2d;
}

/**
 * Full question contract owned by Super Admin studios
 * (Curriculum Studio, Assessment Studio, Preview Modal, Auto-save Drafts).
 */
export interface IAdminAssessmentQuestion extends IBaseAssessmentQuestion {
  options: string[];
  optionImageUrls?: (string | null)[];
  correctOptionIndex: number;
  acceptedAnswers?: string[];
  explanationAr?: string;
  youtubeSolutionUrl?: string | null;
  sourcePageNumber?: number | null;
  sourceBox2d?: NormalizedSourceBox2d | null;
}

export interface IStudentQuestionOption {
  optionIndex: number;
  textAr: string;
  textEn: string;
  imageUrl?: string | null;
}

/**
 * Sanitized question contract served to Students during an active attempt.
 * Derived via Omit to guarantee answer keys never exist on student-facing models.
 */
export interface IStudentAssessmentQuestion
  extends Omit<
    IAdminAssessmentQuestion,
    'type' | 'options' | 'correctOptionIndex' | 'acceptedAnswers' | 'explanationAr' | 'youtubeSolutionUrl'
  > {
  type: StudentQuestionType;
  textEn: string;
  options: IStudentQuestionOption[];
  requiresDesmos: boolean;
}

export interface IBaseQuestionMistake {
  questionOrder: number;
  questionPromptText: string;
  errorNote: string;
  modelAnswerText?: string;
  youtubeSolutionUrl?: string | null;
}

export interface ISolutionImageItem {
  questionId?: string;
  imageUrl: string;
  rotationDeg: number;
  sizeKb?: number;
}

export interface IBaseQuestionReview {
  questionId: string;
  questionOrder: number;
  questionType: QuestionType;
  questionText: string;
  questionImageUrl?: string | null;
  topicId?: string | null;
  topicKey?: string | null;
  options: string[];
  optionImageUrls?: (string | null)[];
  selectedOptionIndex?: number | null;
  studentTextAnswer: string;
  correctOptionIndex?: number;
  correctAnswerText?: string;
  modelAnswerText?: string;
  isCorrect?: boolean | null;
  points: number;
  pointsEarned?: number | null;
  youtubeSolutionUrl?: string | null;
  teacherNote?: string | null;
  studentSolutionImages?: ISolutionImageItem[];
}

export interface IBaseAssessmentTiming {
  durationMinutes: number;
  isMultiModule?: boolean;
  module1TimeMinutes?: number;
  module2TimeMinutes?: number;
  referenceSheetUrl?: string | null;
}

export interface IBaseAdminAssessment extends IBaseAssessmentTiming {
  id: string;
  unitId?: string | null;
  lectureId?: string | null;
  titleAr: string;
  titleEn?: string;
  calculatorType: CalculatorType;
  requiresTeacherReview?: boolean;
  requiresPassToUnlockNext?: boolean;
  delayedAnswerReveal?: boolean;
  answersRevealedManually?: boolean;
  hideYoutubeSolutionInput?: boolean;
  hideQuestionImageInput?: boolean;
  extractionSource?: IAssessmentExtractionSource | null;
  submissionsCount: number;
  questions: IAdminAssessmentQuestion[];
}
