/**
 * Spider Math Educational Platform (v2.2)
 * Phase 14 / Phase 7 Unified Assessment & Quiz Studio Models
 */

import {
  AcademicTermCode,
  CalculatorType,
  CurriculumCode,
  IBaseAdminAssessment
} from '@core/models';

export interface AssessmentItem extends IBaseAdminAssessment {
  unitTitle?: string | null;
  lectureTitle?: string | null;
  curriculum: CurriculumCode;
  gradeLevel: string;
  term: AcademicTermCode;
  matchesAllTerms?: boolean;
  passPercentage: number;
  maxAttempts: number;
  availableFrom?: string | null;
  availableUntil?: string | null;
  isScheduled?: boolean;
  totalPoints: number;
  isPublished: boolean;
  isPlacementTest: boolean;
  assessmentType?: 'QUIZ' | 'HOMEWORK' | 'COMPREHENSIVE_EXAM' | string;
  type?: 'QUIZ' | 'HOMEWORK' | 'COMPREHENSIVE_EXAM';
  isFree?: boolean;
  xpReward?: number | null;
  updatedAt?: string | null;
}

export interface AssessmentLectureOption {
  id: string;
  order: number;
  titleAr: string;
}

export interface AssessmentSettingsFormValue {
  assessmentType: 'QUIZ' | 'HOMEWORK' | 'COMPREHENSIVE_EXAM';
  titleAr: string;
  titleEn: string;
  curriculum: CurriculumCode;
  gradeLevel: string;
  term: AcademicTermCode;
  unitPackageId: string | null;
  lectureId: string | null;
  durationMinutes: number;
  isMultiModule: boolean;
  module1TimeMinutes: number;
  module2TimeMinutes: number;
  passPercentage: number;
  maxAttempts: number;
  isScheduled: boolean;
  availableFrom: string | null;
  availableUntil: string | null;
  calculatorType: CalculatorType;
  referenceSheetUrl: string | null;
  isPlacementTest: boolean;
  isFree?: boolean;
  requiresTeacherReview: boolean;
  requiresPassToUnlockNext?: boolean;
  delayedAnswerReveal?: boolean;
  answersRevealedManually?: boolean;
  hideYoutubeSolutionInput?: boolean;
  hideQuestionImageInput?: boolean;
  xpReward?: number | null;
}
