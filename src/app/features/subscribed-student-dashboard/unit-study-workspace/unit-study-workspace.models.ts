/**
 * Spider Math Educational Platform (v2.2)
 * Phase 13: Unit Study Workspace Models
 */

import { AccessScope } from '@core/models';

export interface LessonLectureItem {
  _id: string;
  order: number;
  titleAr: string;
  titleEn: string;
  durationMinutes: number;
  videoDurationSec?: number;
  encryptedVideoId: string;
  googleDrivePdfFileId?: string;
  isPrintAllowed: boolean;
  watchPercentage: number;
  isCompleted: boolean;
  hasAssessment: boolean;
  assessmentId?: string;
  isAccessible?: boolean;
  isFreeTrial?: boolean;
}

export interface UnitAssessmentItem {
  _id: string;
  lectureId?: string | null;
  lectureTitle?: string | null;
  titleAr: string;
  titleEn: string;
  assessmentType: 'QUIZ' | 'HOMEWORK' | 'EXAM';
  totalPoints: number;
  timeLimitMinutes: number;
  maxAttempts: number;
  availableFrom?: string | null;
  availableUntil?: string | null;
  studentAttemptStatus?: {
    completedAttemptsCount: number;
    inProgressSubmissionId: string | null;
    latestSubmissionId: string | null;
    resultVisibility: string | null;
    finalTotalScore: number | null;
    timeWindowState: 'UPCOMING' | 'EXPIRED' | 'OPEN';
  };
}

export interface UnitWorkspaceData {
  unitId: string;
  titleAr: string;
  titleEn: string;
  curriculum: string;
  gradeLevel: string;
  term: string;
  isSubscribed?: boolean;
  accessScope?: AccessScope;
  lectures: LessonLectureItem[];
  assessments: UnitAssessmentItem[];
}
