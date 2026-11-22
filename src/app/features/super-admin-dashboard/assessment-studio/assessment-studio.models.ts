/**
 * Spider Math Educational Platform (v2.2)
 * Phase 14: Dedicated Assessment & Quiz Studio Models
 */

import {
  AcademicTermCode,
  CurriculumCode,
  IBaseAdminAssessment
} from '@core/models';

export interface AssessmentItem extends IBaseAdminAssessment {
  unitTitle?: string | null;
  lectureTitle?: string | null;
  curriculum: CurriculumCode;
  gradeLevel: string;
  term: AcademicTermCode;
  passPercentage: number;
  maxAttempts: number;
  availableFrom?: string | null;
  availableUntil?: string | null;
  isScheduled?: boolean;
  totalPoints: number;
  isPublished: boolean;
  isPlacementTest: boolean;
  assessmentType?: 'QUIZ' | 'HOMEWORK' | 'COMPREHENSIVE_EXAM' | string;
  isFree?: boolean;
}
