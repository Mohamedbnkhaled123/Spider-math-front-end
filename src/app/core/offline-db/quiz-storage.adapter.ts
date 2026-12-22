import { Injectable, PLATFORM_ID, inject } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { ISolutionImageItem } from '@core/models';
import { optimizeCloudinaryUrl } from '@core/utils/cloudinary-url.util';
import { normalizeCachedQuestion } from '@core/utils/quiz-question-normalizer.util';
import { spiderMathDb } from './spider-math-db';
import { ActiveQuizRecord, CachedQuestion } from './quiz-cache.models';

export interface IReconciledQuizStartResult {
  readonly record: ActiveQuizRecord;
  readonly activeDurationMinutes: number;
  readonly isExpired: boolean;
}

/**
 * Pure helper resolving active duration and monotonic elapsed seconds for an active quiz record.
 */
export function resolveMonotonicQuizTiming(record: ActiveQuizRecord): {
  activeDurationMinutes: number;
  finalElapsedSec: number;
  isExpired: boolean;
} {
  let authoritativeStart = record.serverStartedAt || record.clientStartedAt;
  let activeDurationMinutes = record.durationMinutes || 30;

  if (record.isMultiModule) {
    if (record.currentModule === 2) {
      activeDurationMinutes = record.module2DurationMinutes || 35;
      if (record.module2StartedAt) authoritativeStart = record.module2StartedAt;
    } else {
      activeDurationMinutes = record.module1DurationMinutes || 35;
    }
  }

  let finalElapsedSec = record.elapsedSeconds || 0;
  if (authoritativeStart) {
    const startMs = new Date(authoritativeStart).getTime();
    if (!isNaN(startMs)) {
      const realElapsedSec = Math.max(0, Math.floor((Date.now() - startMs) / 1000));
      finalElapsedSec = Math.max(realElapsedSec, record.elapsedSeconds || 0);
    }
  }

  const totalDurationSec = activeDurationMinutes * 60;
  const isExpired = finalElapsedSec >= totalDurationSec;
  return {
    activeDurationMinutes,
    finalElapsedSec: isExpired ? totalDurationSec : finalElapsedSec,
    isExpired
  };
}

/**
 * Reconciles backend `/start-and-cache` response payload with local cached state into a fresh ActiveQuizRecord.
 */
export function buildActiveQuizRecordFromStart(
  assessmentId: string,
  data: any,
  cached: ActiveQuizRecord | undefined,
  initialClientStartedAt: string
): IReconciledQuizStartResult {
  const asm = data.assessment || data;
  const questionsList = asm.questions || data.questions || [];
  const sanitizedQuestions: CachedQuestion[] = questionsList.map((q: any, idx: number) =>
    normalizeCachedQuestion(q, idx)
  );

  const isMultiModule = Boolean(
    asm.is_multi_module ?? asm.isMultiModule ?? data.isMultiModule ?? cached?.isMultiModule
  );
  const module1DurationMinutes =
    asm.module_1_time_minutes ??
    asm.module1TimeMinutes ??
    data.module1TimeMinutes ??
    cached?.module1DurationMinutes ??
    undefined;
  const module2DurationMinutes =
    asm.module_2_time_minutes ??
    asm.module2TimeMinutes ??
    data.module2TimeMinutes ??
    cached?.module2DurationMinutes ??
    undefined;
  const currentModule: 1 | 2 = cached?.currentModule === 2 ? 2 : 1;
  const module1Locked = Boolean(cached?.module1Locked);
  const module1ElapsedSeconds = cached?.module1ElapsedSeconds ?? 0;
  const module2StartedAt = cached?.module2StartedAt;

  const preservedAnswers: Record<string, number> = {
    ...(data.savedMcqAnswers || {}),
    ...(cached?.selectedAnswers ?? {})
  };
  const preservedTextAnswers: Record<string, string> = {
    ...(data.savedTextAnswers || {}),
    ...(cached?.textAnswers ?? {})
  };
  const serverImgs: ISolutionImageItem[] = Array.isArray(data.savedSolutionImages)
    ? data.savedSolutionImages
    : [];
  const preservedImages =
    cached?.uploadedImages && cached.uploadedImages.length > 0
      ? cached.uploadedImages
      : serverImgs;

  const serverStartedAt = data.serverStartedAt || data.server_started_at || cached?.serverStartedAt;
  const clientStartedAt =
    cached?.clientStartedAt ||
    data.clientStartedAt ||
    data.client_started_at ||
    initialClientStartedAt;
  const durationMinutes =
    asm.time_limit_minutes ||
    asm.duration_minutes ||
    data.durationMinutes ||
    data.duration_minutes ||
    cached?.durationMinutes ||
    30;

  const draftRecord: ActiveQuizRecord = {
    assessmentId,
    submissionId: data.submissionId || cached?.submissionId,
    attemptNumber: data.attemptNumber || cached?.attemptNumber,
    idempotencyKey: data.idempotencyKey || cached?.idempotencyKey || undefined,
    title: asm.title_ar || asm.titleAr || data.title || cached?.title || 'Interactive Assessment',
    unitId: asm.unit_package_id || asm.unit_id || data.unit_id || cached?.unitId,
    graphCalculator:
      (asm.graph_calculator ?? asm.graphCalculator ?? asm.calculator_mode ?? cached?.graphCalculator) === 'DESMOS'
        ? 'DESMOS'
        : 'NONE',
    referenceSheetUrl: optimizeCloudinaryUrl(
      asm.reference_sheet_url ||
        asm.referenceSheetUrl ||
        data.reference_sheet_url ||
        cached?.referenceSheetUrl ||
        null,
      1280
    ),
    durationMinutes,
    isMultiModule,
    module1DurationMinutes,
    module2DurationMinutes,
    currentModule,
    module1Locked,
    module1ElapsedSeconds,
    module2StartedAt,
    questions: sanitizedQuestions.length > 0 ? sanitizedQuestions : cached?.questions || [],
    elapsedSeconds: cached?.elapsedSeconds ?? 0,
    selectedAnswers: preservedAnswers,
    textAnswers: preservedTextAnswers,
    uploadedImages: preservedImages,
    clientStartedAt,
    serverStartedAt,
    assessmentUpdatedAt:
      data.assessmentUpdatedAt ||
      asm.updatedAt ||
      asm.updated_at ||
      cached?.assessmentUpdatedAt ||
      null,
    cachedAt: cached?.cachedAt || Date.now(),
    lastSavedAt: Date.now(),
    isCompleted: cached?.isCompleted || false
  };

  const timing = resolveMonotonicQuizTiming(draftRecord);
  draftRecord.elapsedSeconds = timing.finalElapsedSec;

  return {
    record: draftRecord,
    activeDurationMinutes: timing.activeDurationMinutes,
    isExpired: timing.isExpired
  };
}

export function buildDraftSyncPayload(quiz: ActiveQuizRecord, elapsedSeconds: number): Record<string, unknown> {
  return {
    idempotency_key: quiz.idempotencyKey,
    ...(quiz.assessmentUpdatedAt ? { assessment_updated_at: quiz.assessmentUpdatedAt } : {}),
    mcq_answers: Object.entries(quiz.selectedAnswers || {}).map(
      ([question_id, selected_option_index]) => ({ question_id, selected_option_index })
    ),
    text_answers: Object.entries(quiz.textAnswers || {})
      .filter(([, text_answer]) => typeof text_answer === 'string' && text_answer.trim().length > 0)
      .map(([question_id, text_answer]) => ({ question_id, text_answer })),
    uploaded_solution_imgs: (quiz.uploadedImages || []).map((img) => ({
      question_id: img.questionId,
      image_url: img.imageUrl,
      size_kb: img.sizeKb,
      rotation_deg: img.rotationDeg ?? 0
    })),
    elapsed_time_sec: elapsedSeconds
  };
}

/**
 * Dual-persistence storage adapter for active quiz attempts.
 * Coordinates Dexie (`spiderMathDb.activeQuizzes`) and synchronous `localStorage` fallback
 * (`sm_exam_session_<id>`, `sm_exam_answers_<id>`) with `lastSavedAt` reconciliation.
 */
@Injectable({
  providedIn: 'root'
})
export class QuizStorageAdapter {
  private readonly platformId = inject(PLATFORM_ID);

  getLocalSession(assessmentId: string): Partial<ActiveQuizRecord> | null {
    if (!isPlatformBrowser(this.platformId)) return null;
    try {
      const raw = localStorage.getItem(`sm_exam_session_${assessmentId}`);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }

  saveLocalSession(record: ActiveQuizRecord): void {
    if (!isPlatformBrowser(this.platformId)) return;
    try {
      localStorage.setItem(`sm_exam_session_${record.assessmentId}`, JSON.stringify(record));
    } catch (err) {
      console.warn('Failed to save exam session to localStorage:', err);
    }
  }

  removeLocalSession(assessmentId: string): void {
    if (!isPlatformBrowser(this.platformId)) return;
    try {
      localStorage.removeItem(`sm_exam_session_${assessmentId}`);
      localStorage.removeItem(`sm_exam_answers_${assessmentId}`);
    } catch (err) {
      console.warn('Failed to clear exam session from localStorage:', err);
    }
  }

  async saveRecord(record: ActiveQuizRecord): Promise<void> {
    if (!isPlatformBrowser(this.platformId)) return;
    this.saveLocalSession(record);
    try {
      await spiderMathDb.activeQuizzes.put(record);
    } catch (err) {
      console.warn('Failed to put quiz record in Dexie:', err);
    }
  }

  async updateFields(
    record: ActiveQuizRecord,
    patch: Partial<ActiveQuizRecord>,
    warnContext: string
  ): Promise<void> {
    if (!isPlatformBrowser(this.platformId)) return;
    this.saveLocalSession(record);
    try {
      await spiderMathDb.activeQuizzes.update(record.assessmentId, patch);
    } catch (err) {
      console.warn(`Failed to ${warnContext} in Dexie:`, err);
    }
  }

  updateElapsedFireAndForget(record: ActiveQuizRecord, elapsedSeconds: number): void {
    if (!isPlatformBrowser(this.platformId)) return;
    this.saveLocalSession(record);
    spiderMathDb.activeQuizzes
      .update(record.assessmentId, { elapsedSeconds, lastSavedAt: record.lastSavedAt })
      .catch(() => {});
  }

  async deleteRecord(assessmentId: string): Promise<void> {
    if (!isPlatformBrowser(this.platformId)) return;
    this.removeLocalSession(assessmentId);
    try {
      await spiderMathDb.activeQuizzes.delete(assessmentId);
    } catch (err) {
      console.warn('Failed to delete quiz from Dexie:', err);
    }
  }

  deleteRecordFireAndForget(assessmentId: string): void {
    this.removeLocalSession(assessmentId);
    if (isPlatformBrowser(this.platformId)) {
      spiderMathDb.activeQuizzes.delete(assessmentId).catch(() => {});
    }
  }

  async getReconciledState(assessmentId: string): Promise<ActiveQuizRecord | undefined> {
    let dexieRecord: ActiveQuizRecord | undefined;
    if (isPlatformBrowser(this.platformId)) {
      try {
        dexieRecord = await spiderMathDb.activeQuizzes.get(assessmentId);
      } catch (err) {
        console.warn('Failed to read active quiz from Dexie:', err);
      }
    }
    const localRecord = this.getLocalSession(assessmentId);

    if (dexieRecord && localRecord) {
      const isLocalFresher = (localRecord.lastSavedAt ?? 0) >= (dexieRecord.lastSavedAt ?? 0);
      const baseRecord = isLocalFresher
        ? { ...dexieRecord, ...localRecord }
        : { ...localRecord, ...dexieRecord };

      const selectedAnswers = isLocalFresher
        ? { ...(dexieRecord.selectedAnswers || {}), ...(localRecord.selectedAnswers || {}) }
        : { ...(localRecord.selectedAnswers || {}), ...(dexieRecord.selectedAnswers || {}) };

      const textAnswers = isLocalFresher
        ? { ...(dexieRecord.textAnswers || {}), ...(localRecord.textAnswers || {}) }
        : { ...(localRecord.textAnswers || {}), ...(dexieRecord.textAnswers || {}) };

      const uploadedImages = isLocalFresher
        ? (localRecord.uploadedImages ?? dexieRecord.uploadedImages ?? [])
        : (dexieRecord.uploadedImages ?? localRecord.uploadedImages ?? []);

      return this.normalizeCachedRecord({
        ...baseRecord,
        selectedAnswers,
        textAnswers,
        uploadedImages
      } as ActiveQuizRecord);
    }

    const single = dexieRecord || (localRecord as ActiveQuizRecord) || undefined;
    return single ? this.normalizeCachedRecord(single) : undefined;
  }

  normalizeCachedRecord(record: ActiveQuizRecord): ActiveQuizRecord {
    const normalizedImages: ISolutionImageItem[] = (record.uploadedImages || []).map((img: any) => ({
      questionId: img.questionId ?? img.question_id,
      imageUrl: img.imageUrl ?? img.image_url ?? '',
      rotationDeg: Number(img.rotationDeg ?? img.rotation ?? img.rotation_deg ?? 0) || 0,
      sizeKb: img.sizeKb ?? img.size_kb
    }));
    const normalizedQuestions: CachedQuestion[] = (record.questions || []).map(
      (q: any, idx: number) => {
        const canonicalId = q.id || q._id || `q_${idx}`;
        return { ...q, id: canonicalId, _id: canonicalId };
      }
    );
    return { ...record, questions: normalizedQuestions, uploadedImages: normalizedImages };
  }
}
