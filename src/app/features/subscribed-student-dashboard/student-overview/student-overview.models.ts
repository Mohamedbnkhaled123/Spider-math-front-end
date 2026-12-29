import {
  AcademicTermCode,
  AccessScope,
  CurriculumCode,
  INotificationViewModel
} from '@core/models';

/**
 * Spider Math Educational Platform (v2.2)
 * Phase 13: Subscribed Student Overview Models
 */

export interface EnrolledUnitSummary {
  _id: string;
  order?: number;
  titleAr: string;
  titleEn: string;
  descriptionAr: string;
  descriptionEn: string;
  type: 'STUDY_UNIT';
  curriculum: CurriculumCode;
  gradeLevel: string;
  term: AcademicTermCode;
  totalLectures: number;
  completedLectures: number;
  completionPercentage: number;
  totalQuizzes: number;
  completedQuizzes: number;
  thumbnailUrl?: string;
  isActive: boolean;
  accessScope?: AccessScope;
  subscriptionExpiresAt?: string;
  subscriptionExpiresAtIso?: string;
  isExpired?: boolean;
  lectures?: Array<{
    id: string;
    order: number;
    titleAr: string;
    titleEn?: string;
    hasVideo?: boolean;
    hasPdf?: boolean;
    pdfPagesCount?: number;
    durationMinutes: number;
    videoDurationSec?: number;
    isWatched: boolean;
    watchProgressPercentage: number;
    actionUrl: string;
  }>;
}

export interface LeaderboardRankEntry {
  rank: number;
  studentId: string;
  studentName: string;
  haCode: string;
  totalXp: number;
  avatarSeed?: string;
  isCurrentUser: boolean;
}

export type StudentNotificationItem = INotificationViewModel;

export interface StudentLectureItem {
  id: string;
  order?: number;
  unitId: string;
  unitTitleAr: string;
  unitTitleEn?: string;
  titleAr: string;
  titleEn?: string;
  hasVideo?: boolean;
  hasPdf?: boolean;
  pdfPagesCount?: number;
  durationMinutes: number;
  videoDurationSec?: number;
  isWatched: boolean;
  watchProgressPercentage: number;
  xpReward: number;
  actionUrl: string;
}

export interface StudentDueQuizItem {
  id: string;
  lectureId?: string;
  unitId?: string;
  unitOrder?: number;
  orderIndex?: number;
  createdAtMs?: number;
  titleAr: string;
  titleEn?: string;
  unitTitleAr: string;
  unitTitleEn?: string;
  categoryType: 'LECTURE_QUIZ' | 'HOMEWORK' | 'COMPREHENSIVE_EXAM' | 'GENERAL_QUIZ';
  categoryLabelAr: string;
  categoryLabelEn?: string;
  questionsCount: number;
  totalPoints: number;
  xpReward: number;
  dueDateAr: string;
  dueDateEn?: string;
  isUrgent?: boolean;
  canStart?: boolean;
  statusNote?: string;
  statusNoteEn?: string;
  assessmentUrl: string;
  isCompleted?: boolean;
  isInProgress?: boolean;
  submissionId?: string;
  score?: number | null;
  maxScore?: number;
  status?: string;
  isPending?: boolean;
  isResultLocked?: boolean;
  resultLockedUntil?: string | null;
  feedbackUrl?: string;
  maxAttempts?: number;
  completedAttemptsCount?: number;
  canRetake?: boolean;
}

export interface StudentCompletedGradeItem {
  id: string;
  submissionId?: string;
  assessmentId?: string;
  maxAttempts?: number;
  attemptNumber?: number;
  titleAr: string;
  titleEn?: string;
  unitTitleAr: string;
  unitTitleEn?: string;
  score: number | null;
  maxScore: number;
  percentage: number | null;
  gradeLabelAr: string;
  gradeLabelEn?: string;
  status?: string;
  syncQueueStatus?: string;
  isInProgress?: boolean;
  isPending?: boolean;
  isResultLocked?: boolean;
  resultLockedUntil?: string | null;
  gradedBy: string;
  gradedByAr?: string;
  gradedByEn?: string;
  gradedDateAr: string;
  gradedDateEn?: string;
  gradedAtIso?: string;
  feedbackUrl: string;
}

