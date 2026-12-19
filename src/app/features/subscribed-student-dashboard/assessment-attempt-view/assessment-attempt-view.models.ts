/**
 * Spider Math Educational Platform (v2.2)
 * Phase 13: Assessment Attempt View Models
 */

import { IBaseAssessmentTiming, IStudentAssessmentQuestion } from '@core/models';

export interface AssessmentAttemptBundle extends IBaseAssessmentTiming {
  assessmentId: string;
  unitId: string;
  titleAr: string;
  titleEn: string;
  graphCalculator?: 'NONE' | 'DESMOS';
  questions: IStudentAssessmentQuestion[];
}
