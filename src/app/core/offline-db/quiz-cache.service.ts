import { Injectable, inject, signal, computed, PLATFORM_ID, OnDestroy } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { Observable, catchError, from, map, of, switchMap, throwError } from 'rxjs';
import {
  ActiveQuizRecord,
  AssessmentStartResponse,
  UrgencyState
} from './quiz-cache.models';
import {
  buildActiveQuizRecordFromStart,
  buildDraftSyncPayload,
  QuizStorageAdapter,
  resolveMonotonicQuizTiming
} from './quiz-storage.adapter';
import { ISolutionImageItem } from '@core/models';

/**
 * Offline-First Quiz Cache & Monotonic Clock Service.
 * Delegates Dexie/localStorage persistence & reconciliation to `QuizStorageAdapter`.
 */
@Injectable({
  providedIn: 'root'
})
export class QuizCacheService implements OnDestroy {
  private readonly http = inject(HttpClient);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly storage = inject(QuizStorageAdapter);
  private readonly apiBase = '/api/v1/assessments';

  readonly activeQuiz = signal<ActiveQuizRecord | null>(null);
  readonly elapsedSeconds = signal<number>(0);
  readonly isTimerRunning = signal<boolean>(false);

  private startPerformanceNow = 0;
  private baseElapsedSeconds = 0;
  private timerIntervalId: ReturnType<typeof setInterval> | null = null;
  private draftSyncTimerId: ReturnType<typeof setTimeout> | null = null;

  readonly remainingSeconds = computed(() => {
    const quiz = this.activeQuiz();
    if (!quiz) return 0;
    let totalSeconds =
      (quiz.durationMinutes !== undefined && quiz.durationMinutes !== null
        ? quiz.durationMinutes
        : 30) * 60;
    if (quiz.isMultiModule) {
      const activeMins =
        quiz.currentModule === 2
          ? quiz.module2DurationMinutes || 35
          : quiz.module1DurationMinutes || 35;
      totalSeconds = activeMins * 60;
    }
    return Math.max(0, totalSeconds - this.elapsedSeconds());
  });

  readonly urgencyState = computed<UrgencyState>(() => {
    const remaining = this.remainingSeconds();
    if (remaining <= 0) return 'EXPIRED';
    if (remaining <= 60) return 'CRITICAL';
    if (remaining <= 120) return 'ORANGE_WARNING';
    if (remaining <= 300) return 'WARNING';
    return 'CALM';
  });

  readonly formattedRemainingTime = computed<string>(() => {
    const sec = this.remainingSeconds();
    const hours = Math.floor(sec / 3600);
    const mins = Math.floor((sec % 3600) / 60);
    const secs = sec % 60;
    const pad = (n: number) => n.toString().padStart(2, '0');
    return hours > 0 ? `${pad(hours)}:${pad(mins)}:${pad(secs)}` : `${pad(mins)}:${pad(secs)}`;
  });

  ngOnDestroy(): void {
    this.stopMonotonicClock();
    this.clearDraftSyncTimer();
  }

  startAndCache(assessmentId: string): Observable<ActiveQuizRecord> {
    const localSession = this.storage.getLocalSession(assessmentId);
    const localDurationMins = localSession?.isMultiModule
      ? localSession.currentModule === 2
        ? localSession.module2DurationMinutes || 35
        : localSession.module1DurationMinutes || 35
      : localSession?.durationMinutes || 30;
    const isLocalStaleOrExpired =
      !localSession ||
      Boolean(localSession.isCompleted) ||
      (localSession.elapsedSeconds ?? 0) >= localDurationMins * 60;
    const initialClientStartedAt =
      !isLocalStaleOrExpired && localSession?.clientStartedAt
        ? localSession.clientStartedAt
        : new Date().toISOString();

    return this.http
      .post<{ success: boolean; data: AssessmentStartResponse }>(
        `${this.apiBase}/${assessmentId}/start-and-cache`,
        { client_started_at: initialClientStartedAt }
      )
      .pipe(
        switchMap(async (response) => {
          const data: any = response.data;
          const rawCached = await this.storage.getReconciledState(assessmentId);

          const isNewAttempt =
            data.isResumed === false ||
            Boolean(rawCached?.isCompleted) ||
            (Boolean(data.idempotencyKey) &&
              Boolean(rawCached?.idempotencyKey) &&
              data.idempotencyKey !== rawCached?.idempotencyKey) ||
            (Boolean(data.submissionId) &&
              Boolean(rawCached?.submissionId) &&
              data.submissionId !== rawCached?.submissionId);

          if (isNewAttempt && rawCached) {
            this.storage.deleteRecordFireAndForget(assessmentId);
          }

          const { record, activeDurationMinutes, isExpired } = buildActiveQuizRecordFromStart(
            assessmentId,
            data,
            isNewAttempt ? undefined : rawCached,
            initialClientStartedAt
          );

          await this.storage.saveRecord(record);
          this.activeQuiz.set(record);
          this.elapsedSeconds.set(record.elapsedSeconds);

          if (isExpired) {
            this.stopMonotonicClock();
          } else {
            this.startMonotonicClock(record.elapsedSeconds, activeDurationMinutes);
          }
          return record;
        }),
        catchError((err) => {
          if (err && (err.status === 403 || err.status === 400 || err.status === 404)) {
            return throwError(() => err);
          }
          console.warn('Network call failed, attempting fallback to Dexie cache:', err);
          return from(this.loadCachedQuiz(assessmentId)).pipe(
            map((cached) => {
              if (cached) return cached;
              throw new Error('Assessment not available offline and no cache found.');
            })
          );
        })
      );
  }

  async loadCachedQuiz(assessmentId: string): Promise<ActiveQuizRecord | undefined> {
    if (!isPlatformBrowser(this.platformId)) return undefined;
    try {
      const record = await this.storage.getReconciledState(assessmentId);
      if (record) {
        const { activeDurationMinutes, finalElapsedSec, isExpired } =
          resolveMonotonicQuizTiming(record);
        record.elapsedSeconds = finalElapsedSec;
        this.activeQuiz.set(record);
        this.elapsedSeconds.set(finalElapsedSec);

        if (isExpired) {
          this.stopMonotonicClock();
        } else {
          this.startMonotonicClock(finalElapsedSec, activeDurationMinutes);
        }
        await this.storage.saveRecord(record);
      }
      return record;
    } catch (err) {
      console.error('Failed to load cached quiz from Dexie/localStorage:', err);
      return undefined;
    }
  }

  async transitionToModule2(assessmentId: string): Promise<ActiveQuizRecord | undefined> {
    let record: ActiveQuizRecord | null | undefined = this.activeQuiz();
    if (!record || record.assessmentId !== assessmentId) {
      record = await this.storage.getReconciledState(assessmentId);
    }
    if (!record) return undefined;

    record.module1ElapsedSeconds = record.elapsedSeconds || 0;
    record.currentModule = 2;
    record.module1Locked = true;
    record.module2StartedAt = new Date().toISOString();
    record.elapsedSeconds = 0;
    record.lastSavedAt = Date.now();

    this.stopMonotonicClock();
    this.activeQuiz.set({ ...record });
    this.elapsedSeconds.set(0);
    this.startMonotonicClock(0, record.module2DurationMinutes || 35);

    await this.storage.saveRecord(record);
    return record;
  }

  async recordAnswer(questionId: string, optionIndex: number): Promise<void> {
    const current = this.activeQuiz();
    if (!current) return;

    const updatedAnswers = { ...current.selectedAnswers, [questionId]: optionIndex };
    current.selectedAnswers = updatedAnswers;
    current.lastSavedAt = Date.now();
    this.activeQuiz.set({ ...current });

    this.scheduleDraftSync();
    await this.storage.updateFields(
      current,
      { selectedAnswers: updatedAnswers, lastSavedAt: current.lastSavedAt },
      'persist MCQ answer'
    );
  }

  async recordTextAnswer(questionId: string, text: string): Promise<void> {
    const current = this.activeQuiz();
    if (!current) return;

    const updatedTextAnswers = { ...(current.textAnswers || {}), [questionId]: text };
    current.textAnswers = updatedTextAnswers;
    current.lastSavedAt = Date.now();
    this.activeQuiz.set({ ...current });

    this.scheduleDraftSync();
    await this.storage.updateFields(
      current,
      { textAnswers: updatedTextAnswers, lastSavedAt: current.lastSavedAt },
      'persist text answer'
    );
  }

  async recordHomeworkImages(images: ISolutionImageItem[], questionId?: string): Promise<void> {
    const current = this.activeQuiz();
    if (!current) return;

    const normalizedIncoming: ISolutionImageItem[] = images.map((img) => ({
      questionId: questionId ?? img.questionId,
      imageUrl: img.imageUrl,
      rotationDeg: Number(img.rotationDeg ?? (img as any).rotation ?? 0) || 0,
      sizeKb: img.sizeKb
    }));

    const existing = current.uploadedImages || [];
    current.uploadedImages = questionId
      ? [
          ...existing.filter((img) => Boolean(img.questionId) && img.questionId !== questionId),
          ...normalizedIncoming
        ]
      : normalizedIncoming;
    current.lastSavedAt = Date.now();
    this.activeQuiz.set({ ...current });

    this.scheduleDraftSync(true);
    await this.storage.updateFields(
      current,
      { uploadedImages: current.uploadedImages, lastSavedAt: current.lastSavedAt },
      'persist homework images'
    );
  }

  async removeHomeworkImage(questionId: string, imageUrl: string): Promise<void> {
    const current = this.activeQuiz();
    if (!current) return;

    current.uploadedImages = (current.uploadedImages || []).filter(
      (img) => !(img.questionId === questionId && img.imageUrl === imageUrl)
    );
    current.lastSavedAt = Date.now();
    this.activeQuiz.set({ ...current });

    this.scheduleDraftSync(true);
    await this.storage.updateFields(
      current,
      { uploadedImages: current.uploadedImages, lastSavedAt: current.lastSavedAt },
      'update removed image'
    );
  }

  async completeQuizLocally(): Promise<ActiveQuizRecord | null> {
    const current = this.activeQuiz();
    if (!current) return null;

    this.stopMonotonicClock();
    current.isCompleted = true;
    current.lastSavedAt = Date.now();
    this.activeQuiz.set({ ...current });

    await this.storage.updateFields(
      current,
      { isCompleted: true, lastSavedAt: current.lastSavedAt },
      'update completed status'
    );
    return current;
  }

  async clearQuiz(assessmentId: string): Promise<void> {
    this.stopMonotonicClock();
    this.clearDraftSyncTimer();
    if (this.activeQuiz()?.assessmentId === assessmentId) {
      this.activeQuiz.set(null);
      this.elapsedSeconds.set(0);
    }
    await this.storage.deleteRecord(assessmentId);
  }

  private startMonotonicClock(initialElapsedSeconds: number, durationMinutes: number): void {
    if (!isPlatformBrowser(this.platformId)) return;
    this.stopMonotonicClock();

    this.baseElapsedSeconds = initialElapsedSeconds;
    this.startPerformanceNow = performance.now();
    this.elapsedSeconds.set(initialElapsedSeconds);
    this.isTimerRunning.set(true);

    this.timerIntervalId = setInterval(() => {
      const deltaMs = performance.now() - this.startPerformanceNow;
      const currentElapsed = this.baseElapsedSeconds + Math.floor(deltaMs / 1000);
      const totalSec = durationMinutes * 60;
      const nextElapsed = currentElapsed >= totalSec ? totalSec : currentElapsed;

      this.elapsedSeconds.set(nextElapsed);
      const quiz = this.activeQuiz();
      if (quiz) {
        quiz.elapsedSeconds = nextElapsed;
        quiz.lastSavedAt = Date.now();
        this.storage.updateElapsedFireAndForget(quiz, nextElapsed);
      }

      if (currentElapsed >= totalSec) {
        this.stopMonotonicClock();
      }
    }, 1000);
  }

  private stopMonotonicClock(): void {
    if (this.timerIntervalId) {
      clearInterval(this.timerIntervalId);
      this.timerIntervalId = null;
    }
    this.isTimerRunning.set(false);
  }

  private clearDraftSyncTimer(): void {
    if (this.draftSyncTimerId) {
      clearTimeout(this.draftSyncTimerId);
      this.draftSyncTimerId = null;
    }
  }

  private dispatchDraftSyncNow(): void {
    const quiz = this.activeQuiz();
    if (!quiz || quiz.isCompleted || !quiz.idempotencyKey || navigator.onLine === false) return;

    this.http
      .patch(
        `${this.apiBase}/${quiz.assessmentId}/save-draft`,
        buildDraftSyncPayload(quiz, this.elapsedSeconds())
      )
      .pipe(catchError(() => of(null)))
      .subscribe();
  }

  private scheduleDraftSync(immediate = false): void {
    if (!isPlatformBrowser(this.platformId) || navigator.onLine === false) return;
    this.clearDraftSyncTimer();
    if (immediate) {
      this.dispatchDraftSyncNow();
      return;
    }
    this.draftSyncTimerId = setTimeout(() => {
      this.draftSyncTimerId = null;
      this.dispatchDraftSyncNow();
    }, 1500);
  }
}
