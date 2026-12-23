/**
 * Spider Math Educational Platform (v2.2)
 * Phase 13: Unit Study Workspace Models
 */

import { AccessScope } from '@core/models';

export interface BlockingAssessmentInfo {
  readonly id: string;
  readonly titleAr: string;
  readonly titleEn: string;
  readonly lectureId: string;
  readonly lectureOrder: number;
  readonly lectureTitleAr: string;
  readonly lectureTitleEn: string;
  readonly passPercentage: number;
  readonly assessmentType: string;
}

export interface LecturePdfAttachment {
  readonly id: string;
  readonly title: string;
  readonly fileId: string;
  readonly isPrintAllowed: boolean;
}

export interface LessonLectureItem {
  _id: string;
  order: number;
  titleAr: string;
  titleEn: string;
  durationMinutes: number;
  videoDurationSec?: number;
  hasVideo?: boolean;
  hasPdf?: boolean;
  encryptedVideoId: string;
  googleDrivePdfFileId?: string;
  pdfMaterials?: LecturePdfAttachment[];
  isPrintAllowed: boolean;
  watchPercentage: number;
  isCompleted: boolean;
  hasAssessment: boolean;
  assessmentId?: string;
  assessmentIds?: string[];
  isAccessible?: boolean;
  isFreeTrial?: boolean;
  lockedByQuiz?: boolean;
  lockReason?: 'QUIZ_REQUIRED' | 'SUBSCRIPTION_REQUIRED' | null;
  blockingAssessments?: BlockingAssessmentInfo[];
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
  isFree?: boolean;
  isAccessible?: boolean;
  requiresPassToUnlockNext?: boolean;
  hasUnlimitedAttempts?: boolean;
  availableFrom?: string | null;
  availableUntil?: string | null;
  studentAttemptStatus?: {
    completedAttemptsCount: number;
    inProgressSubmissionId: string | null;
    latestSubmissionId: string | null;
    resultVisibility: string | null;
    finalTotalScore: number | null;
    timeWindowState: 'UPCOMING' | 'EXPIRED' | 'OPEN';
    isPassed?: boolean;
    isGatingNextLecture?: boolean;
  };
}

export interface UnitWorkspaceData {
  unitId: string;
  serverNow?: string | null;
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
