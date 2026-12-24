/**
 * Spider Math Educational Platform (v2.2)
 * Phase 13: Child Academic Monitor Models
 */

import { IBaseQuestionMistake } from '@core/models';
import { IStudentXpBreakdown } from '../../../core/services/xp-breakdown.service';
import { ILiveAttendanceSummary } from '../../../core/services/live-attendance.service';
import { IParentInsights } from '../../../core/services/analytics.models';

export type { IParentInsights };

export interface ChildPresenceStatus {
  isOnline: boolean;
  activityTextAr: string;
  activityTextEn: string;
  lastActiveTextAr: string;
  lastActiveTextEn: string;
  lastSeenAt?: string | Date | null;
}

export interface ChildUnitWatchMetric {
  unitId: string;
  order?: number;
  unitTitleAr: string;
  unitTitleEn: string;
  watchPercentage: number;
  completedLectures: number;
  totalLectures: number;
  totalQuizzes?: number;
  accessScope?: string | null;
  subscriptionExpiresAt: string;
  subscriptionExpiresAtIso?: string;
  isExpired: boolean;
  lectures?: Array<{
    lectureId: string;
    order: number;
    titleAr: string;
    titleEn: string;
    hasVideo?: boolean;
    hasPdf?: boolean;
    pdfPagesCount?: number;
    durationMinutes: number;
    videoDurationSec?: number;
    isCompleted: boolean;
    watchPercentage: number;
  }>;
}

export type AssessmentCategoryType = 'ALL' | 'QUIZ' | 'HOMEWORK' | 'EXAM';

export interface ChildSubmissionSummary {
  submissionId: string;
  assessmentTitleAr: string;
  assessmentTitleEn: string;
  unitTitleAr: string;
  unitTitleEn?: string;
  unitId?: string;
  category: 'QUIZ' | 'HOMEWORK' | 'EXAM';
  scorePercentage: number | null;
  finalTotalScore: number | null;
  maxScore: number;
  gradedAt: string;
  status?: string;
  isPendingReview?: boolean;
  isInProgress?: boolean;
  isResultLocked?: boolean;
  resultLockedUntil?: string | null;
  teacherNote?: string;
  mistakeCases: Array<
    Pick<IBaseQuestionMistake, 'questionOrder' | 'errorNote' | 'youtubeSolutionUrl'> & {
      questionId?: string | null;
      teacherNote?: string | null;
    }
  >;
}

export interface ChildAcademicReport {
  studentId: string;
  studentName: string;
  haCode: string;
  curriculum?: string;
  gradeLevel?: string;
  academicTerm?: string | null;
  avatarUrl?: string;
  avatar_url?: string;
  presence: ChildPresenceStatus;
  overallWatchPercentage: number;
  totalXp: number;
  xpBreakdown?: IStudentXpBreakdown | null;
  liveAttendance?: ILiveAttendanceSummary | null;
  insights?: IParentInsights | null;
  units: ChildUnitWatchMetric[];
  submissions: ChildSubmissionSummary[];
}
