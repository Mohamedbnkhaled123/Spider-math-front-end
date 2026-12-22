/**
 * Spider Math Educational Platform (v2.2)
 * Phase 12: Offline-First Quiz Engine & Dexie.js Database Models
 */

import { ISolutionImageItem, ModuleIndex } from '@core/models';

export type UrgencyState = 'CALM' | 'WARNING' | 'ORANGE_WARNING' | 'CRITICAL' | 'EXPIRED';

export type SyncStatus = 'IDLE' | 'QUEUED_OFFLINE' | 'SYNCING' | 'SYNCED_ONLINE' | 'FAILED';

export interface CachedQuestionOption {
  option_index: number;
  text_ar: string;
  text_en: string;
  image_url?: string | null;
}

export interface CachedQuestion {
  id?: string;
  _id: string;
  question_order: number;
  question_type?: string;
  question_text_ar: string;
  question_text_en: string;
  question_image_url?: string;
  options: CachedQuestionOption[];
  points: number;
  module_index?: ModuleIndex;
  requires_desmos?: boolean;
}

export interface ActiveQuizRecord {
  assessmentId: string;
  submissionId?: string;
  attemptNumber?: number;
  idempotencyKey?: string;
  title: string;
  unitId?: string;
  graphCalculator?: 'NONE' | 'DESMOS';
  referenceSheetUrl?: string | null;
  durationMinutes: number;
  // Multi-Module Additive Fields
  isMultiModule?: boolean;
  module1DurationMinutes?: number;
  module2DurationMinutes?: number;
  currentModule?: ModuleIndex;
  module1Locked?: boolean;
  module1ElapsedSeconds?: number;
  module2StartedAt?: string;
  questions: CachedQuestion[];
  elapsedSeconds: number;
  selectedAnswers: Record<string, number>;
  textAnswers?: Record<string, string>;
  uploadedImages: ISolutionImageItem[];
  clientStartedAt: string;
  serverStartedAt?: string;
  assessmentUpdatedAt?: string | null;
  cachedAt: number;
  lastSavedAt: number;
  isCompleted: boolean;
}

export interface SyncQueueRecord {
  idempotencyKey: string;
  assessmentId: string;
  studentId?: string;
  mcqAnswers: Array<{
    question_id: string;
    selected_option_index: number;
  }>;
  textAnswers?: Array<{
    question_id: string;
    text_answer: string;
  }>;
  uploadedSolutionImgs: Array<{
    question_id?: string;
    image_url: string;
    size_kb?: number;
    rotation_deg?: number;
  }>;
  clientStartedAt: string;
  clientSubmittedAt: string;
  elapsedTimeSec: number;
  questionTimings?: Array<{
    question_id: string;
    time_spent_sec: number;
  }>;
  tabSwitchCount?: number;
  lastTabSwitchAt?: string | null;
  isAutoSubmit?: boolean;
  isOfflineCached: boolean;
  offlineDisconnectCount: number;
  status: SyncStatus;
  retryCount: number;
  createdAt: number;
  lastAttemptAt?: number;
  errorMessage?: string;
}

export interface AssessmentStartResponse {
  assessment_id?: string;
  title?: string;
  unit_id?: string;
  duration_minutes?: number;
  questions?: CachedQuestion[];
  client_started_at?: string;
  server_started_at?: string;
  serverStartedAt?: string;
  assessmentUpdatedAt?: string | null;
  submissionId?: string;
  attemptNumber?: number;
  idempotencyKey?: string;
  isResumed?: boolean;
  savedMcqAnswers?: Record<string, number>;
  savedTextAnswers?: Record<string, string>;
  savedSolutionImages?: Array<{ questionId?: string; imageUrl: string; rotationDeg?: number; sizeKb?: number }>;
  assessment?: any;
}

export interface SubmissionSyncResponse {
  submission_id: string;
  idempotency_key: string;
  status: 'GRADED_AUTO' | 'PENDING_TEACHER_REVIEW';
  score_achieved?: number;
  total_score?: number;
  xp_awarded?: number;
  message?: string;
}
