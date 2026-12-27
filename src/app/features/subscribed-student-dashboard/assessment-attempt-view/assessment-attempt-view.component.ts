import {
  Component,
  ChangeDetectionStrategy,
  ElementRef,
  signal,
  computed,
  inject,
  effect,
  viewChild,
  OnInit,
  OnDestroy,
  PLATFORM_ID
} from '@angular/core';
import { CommonModule, isPlatformBrowser } from '@angular/common';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { StudentAssessmentApiService } from '../services/student-assessment-api.service';
import { firstValueFrom } from 'rxjs';
import { AppIconComponent } from '../../../shared/components/app-icon/app-icon.component';
import { GraphCalculatorModalComponent } from '../../../shared/components/graph-calculator-modal/graph-calculator-modal.component';
import {
  ExamQuestionCardComponent,
  IExamQuestionOption
} from '../../../shared/components/exam-question-card/exam-question-card.component';
import { ExamTimerBadgeComponent } from '../../../shared/components/exam-timer-badge/exam-timer-badge.component';
import { QuizCacheService } from '../../../core/offline-db/quiz-cache.service';
import { OfflineSyncQueueService } from '../../../core/offline-db/offline-sync-queue.service';
import { LangService } from '../../../core/seo-theme-i18n/lang.service';
import { ConfirmDialogService } from '../../../core/services/confirm-dialog.service';
import { IStudentAssessmentQuestion } from '@core/models';
import { AssessmentAttemptBundle } from './assessment-attempt-view.models';
import { ExamTelemetryTracker } from '../../../shared/utils/exam-telemetry-tracker.util';
import { clearExamStudyToolsState } from '../../../shared/utils/exam-study-tools.util';
import { UploadedHomeworkImage } from '../../../shared/components/image-compressor-uploader/image-compressor-uploader.models';
import {
  buildAssessmentSubmissionPayload,
  clearSavedExamQuestionIndex,
  formatUnansweredQuestionsWarning,
  mapCachedQuestionsToStudentQuestions,
  mergeUploadedQuestionImages,
  readSavedExamQuestionIndex,
  resolveAssessmentStartError,
  resolveOnlineSubmissionClientError,
  saveExamQuestionIndex
} from './assessment-submission.helper';

/**
 * Spider Math Educational Platform (v2.2)
 * Phase 13: Assessment Attempt View Component
 *
 * - Full offline-first assessment execution with Dexie.js cache
 * - Tamper-proof monotonic clock (performance.now()) with 4 urgency states
 * - 500-Concurrent Request Jitter Shield integration (OfflineSyncQueueService)
 * - Draggable Desmos-Only Graphing Calculator modal
 * - Auto-submission on time expiration (even with unanswered questions)
 * - Toggleable timer visibility with hour/min/sec precision formatting
 */
@Component({
  selector: 'app-assessment-attempt-view',
  standalone: true,
  imports: [
    CommonModule,
    RouterLink,
    AppIconComponent,
    GraphCalculatorModalComponent,
    ExamQuestionCardComponent,
    ExamTimerBadgeComponent
  ],
  templateUrl: './assessment-attempt-view.component.html',
  styleUrl: './assessment-attempt-view.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class AssessmentAttemptViewComponent implements OnInit, OnDestroy {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly studentAssessmentApi = inject(StudentAssessmentApiService);
  private readonly platformId = inject(PLATFORM_ID);
  readonly quizCache = inject(QuizCacheService);
  readonly syncQueue = inject(OfflineSyncQueueService);
  readonly langService = inject(LangService);
  readonly confirmDialogService = inject(ConfirmDialogService);
  readonly telemetryTracker = new ExamTelemetryTracker();

  readonly questionCardAnchor = viewChild<ElementRef<HTMLElement>>('questionCardAnchor');

  // Modal & Calculator State
  readonly isLoadingQuestions = signal<boolean>(true);
  readonly isDesmosOpen = signal<boolean>(false);
  readonly isReferenceOpen = signal<boolean>(false);
  readonly isTimerVisible = signal<boolean>(true);
  readonly activeQuestionIdx = signal<number>(0);
  readonly isSubmitting = signal<boolean>(false);
  readonly isSubmissionCompleted = signal<boolean>(false);
  readonly returnToHome = computed<boolean>(() => this.route.snapshot.queryParamMap.get('returnToHome') === 'true');

  // Multi-Module State
  readonly currentModule = signal<1 | 2>(1);
  readonly isModule1Locked = signal<boolean>(false);
  readonly isTransitioningModule = signal<boolean>(false);

  constructor() {
    effect(() => {
      const urgency = this.quizCache.urgencyState();
      const isCompleted = this.isSubmissionCompleted();
      const submitting = this.isSubmitting();
      const transitioning = this.isTransitioningModule();
      const hasQuestions = this.bundle().questions.length > 0;
      const isMulti = this.bundle().isMultiModule;
      const currMod = this.currentModule();

      if (urgency === 'EXPIRED' && !isCompleted && !submitting && !transitioning && hasQuestions) {
        if (isMulti && currMod === 1) {
          this.confirmDialogService.close();
          this.transitionToModule2(true);
        } else {
          this.submitAssessment(true);
        }
      }
    });

    effect(() => {
      const curr = this.currentQuestion();
      const assessmentId = this.bundle().assessmentId;
      const completed = this.isSubmissionCompleted();
      if (!assessmentId || completed) return;
      this.telemetryTracker.start(`assessment_${assessmentId}`, curr?.id ?? null);
      this.telemetryTracker.setActiveQuestion(curr?.id ?? null);
    });
  }

  ngOnDestroy(): void {
    this.telemetryTracker.stop(false);
  }

  // Bundle Data
  readonly bundle = signal<AssessmentAttemptBundle>({
    assessmentId: '',
    unitId: '',
    titleAr: '',
    titleEn: '',
    graphCalculator: 'NONE',
    durationMinutes: 30,
    questions: []
  });

  readonly isDesmosEnabled = computed<boolean>(() => this.bundle().graphCalculator === 'DESMOS');

  readonly module1Questions = computed(() =>
    this.bundle().questions.filter(q => (q.moduleIndex ?? 1) === 1)
  );

  readonly module2Questions = computed(() =>
    this.bundle().questions.filter(q => q.moduleIndex === 2)
  );

  readonly activeModuleQuestions = computed(() => {
    if (!this.bundle().isMultiModule) {
      return this.bundle().questions;
    }
    return this.currentModule() === 1 ? this.module1Questions() : this.module2Questions();
  });

  readonly currentQuestion = computed<IStudentAssessmentQuestion | null>(() => {
    const list = this.activeModuleQuestions();
    const idx = this.activeQuestionIdx();
    return list[idx] || (list.length > 0 ? list[0] : null);
  });

  readonly currentQuestionOptions = computed<IExamQuestionOption[]>(() => {
    const curr = this.currentQuestion();
    if (!curr) return [];
    return (curr.options || []).map((o) => ({
      optionIndex: o.optionIndex,
      text: o.textAr,
      ...(o.imageUrl ? { imageUrl: o.imageUrl } : {})
    }));
  });

  readonly currentSelectedOption = computed<number | undefined>(() => {
    const curr = this.currentQuestion();
    if (!curr) return undefined;
    return this.quizCache.activeQuiz()?.selectedAnswers?.[curr.id];
  });

  readonly currentUploadedImageUrls = computed<string[]>(() => {
    const curr = this.currentQuestion();
    if (!curr) return [];
    return this.getQuestionImages(curr.id).map((img) => img.imageUrl);
  });

  readonly currentModuleLabel = computed<string | null>(() => {
    if (!this.bundle().isMultiModule) return null;
    if (this.langService.isArabic()) {
      return this.currentModule() === 1 ? 'الموديول الأول' : 'الموديول الثاني';
    }
    return this.currentModule() === 1 ? 'Module 1' : 'Module 2';
  });

  readonly totalQuestionsCount = computed(() => this.activeModuleQuestions().length);

  readonly unansweredQuestions = computed(() => {
    const list = this.activeModuleQuestions();
    const active = this.quizCache.activeQuiz();
    if (!active || list.length === 0) return [];

    return list
      .map((q, idx) => ({
        index: idx,
        order: q.order || idx + 1,
        id: q.id,
        type: q.type,
        isAnswered: this.isQuestionAnswered(q.id)
      }))
      .filter((q) => !q.isAnswered);
  });

  readonly blockingUnansweredQuestions = computed(() =>
    this.unansweredQuestions().filter((q) => q.type !== 'ESSAY' && (q.type as string) !== 'ESSAY_PHOTO')
  );

  readonly blockingUnansweredCount = computed(() => this.blockingUnansweredQuestions().length);

  readonly unansweredEssayCount = computed(() =>
    this.unansweredQuestions().filter((q) => q.type === 'ESSAY' || (q.type as string) === 'ESSAY_PHOTO').length
  );

  readonly unansweredCount = computed(() => this.unansweredQuestions().length);
  readonly answeredCount = computed(() => Math.max(0, this.totalQuestionsCount() - this.unansweredCount()));
  readonly submissionWarning = signal<string>('');

  ngOnInit(): void {
    this.scrollToExamTop(false);
    const assessmentId = this.route.snapshot.paramMap.get('id');
    if (!assessmentId) {
      this.isLoadingQuestions.set(false);
      return;
    }

    this.isLoadingQuestions.set(true);
    this.quizCache.startAndCache(assessmentId).subscribe({
      next: (record) => {
        this.scrollToExamTop(false);
        const isMultiModule = !!(record.isMultiModule ?? (record as any).is_multi_module);
        const module1TimeMinutes = record.module1DurationMinutes ?? (record as any).module_1_time_minutes ?? 35;
        const module2TimeMinutes = record.module2DurationMinutes ?? (record as any).module_2_time_minutes ?? 35;

        this.bundle.set({
          assessmentId: record.assessmentId,
          unitId: record.unitId || '',
          titleAr: record.title || 'تقييم تدريبي',
          titleEn: '',
          graphCalculator:
            record.graphCalculator === 'DESMOS' || (record as any).graph_calculator === 'DESMOS'
              ? 'DESMOS'
              : 'NONE',
          referenceSheetUrl: record.referenceSheetUrl || null,
          durationMinutes: record.durationMinutes || 30,
          isMultiModule,
          module1TimeMinutes,
          module2TimeMinutes,
          questions: mapCachedQuestionsToStudentQuestions(record.questions || [])
        });

        if (isMultiModule) {
          if (record.currentModule === 2 || record.module1Locked) {
            this.currentModule.set(2);
            this.isModule1Locked.set(true);
          } else {
            this.currentModule.set(1);
            this.isModule1Locked.set(false);
          }
        }
        const savedIdx = readSavedExamQuestionIndex(record.assessmentId, this.currentModule());
        const maxIdx = Math.max(0, this.activeModuleQuestions().length - 1);
        const restoredIdx = Math.min(savedIdx, maxIdx);
        this.activeQuestionIdx.set(restoredIdx);
        this.isLoadingQuestions.set(false);
        if (restoredIdx > 0) {
          this.scrollToActiveQuestion(false);
        }
      },
      error: async (err) => {
        console.error('Failed to load assessment questions', err);
        this.isLoadingQuestions.set(false);
        const action = resolveAssessmentStartError(err, this.langService.isArabic());
        if (action.redirectFeedbackId) {
          this.router.navigate(['/student/submissions', action.redirectFeedbackId, 'feedback']);
          return;
        }
        if (action.alertMessage) {
          await this.confirmDialogService.confirm({
            title: this.langService.isArabic() ? 'تنبيه' : 'Notice',
            message: action.alertMessage,
            confirmLabel: this.langService.isArabic() ? 'حسناً' : 'OK',
            hideCancel: true,
            icon: 'alert-triangle',
            isDestructive: false
          });
        }
        this.router.navigate(['/student']);
      }
    });
  }

  selectOption(optionIndex: number): void {
    const curr = this.currentQuestion();
    if (!curr) return;
    this.submissionWarning.set('');
    this.quizCache.recordAnswer(curr.id, optionIndex);
  }

  isOptionSelected(optionIndex: number): boolean {
    const curr = this.currentQuestion();
    if (!curr) return false;
    return this.quizCache.activeQuiz()?.selectedAnswers[curr.id] === optionIndex;
  }

  clearOption(): void {
    const curr = this.currentQuestion();
    if (!curr) return;
    const currentQuiz = this.quizCache.activeQuiz();
    if (!currentQuiz) return;
    const updated = { ...currentQuiz.selectedAnswers };
    delete updated[curr.id];
    currentQuiz.selectedAnswers = updated;
    this.quizCache.activeQuiz.set({ ...currentQuiz });
  }

  getTextAnswer(questionId: string): string {
    return this.quizCache.activeQuiz()?.textAnswers?.[questionId] || '';
  }

  recordTextAnswer(questionId: string, event: Event): void {
    const val = (event.target as HTMLInputElement).value;
    this.onTextAnswerChanged(questionId, val);
  }

  onTextAnswerChanged(questionId: string, val: string): void {
    this.submissionWarning.set('');
    this.quizCache.recordTextAnswer(questionId, val);
  }

  isQuestionAnswered(questionId: string): boolean {
    const active = this.quizCache.activeQuiz();
    if (!active) return false;
    const hasOption = active.selectedAnswers?.[questionId] !== undefined;
    const hasImage = (active.uploadedImages || []).some(img => img.questionId === questionId);
    const hasText = Boolean(active.textAnswers?.[questionId]?.trim());
    return hasOption || hasImage || hasText;
  }

  getQuestionImages(questionId: string) {
    const active = this.quizCache.activeQuiz();
    return (active?.uploadedImages || []).filter(img => img.questionId === questionId);
  }

  onHomeworkUploaded(items: UploadedHomeworkImage[]): void {
    const curr = this.currentQuestion();
    if (!curr) return;
    this.onQuestionHomeworkUploaded(curr.id, items);
  }

  onQuestionHomeworkUploaded(questionId: string, items: UploadedHomeworkImage[]): void {
    if (!items || items.length === 0) return;
    const currQuestion = this.bundle().questions.find(q => q.id === questionId) || this.currentQuestion();
    const isMcq = currQuestion?.type === 'MCQ';
    const allItems = mergeUploadedQuestionImages(this.getQuestionImages(questionId), questionId, items, isMcq);
    this.submissionWarning.set('');
    this.quizCache.recordHomeworkImages(allItems, questionId);
  }

  removeQuestionImage(questionId: string, imageUrl: string): void {
    this.quizCache.removeHomeworkImage(questionId, imageUrl);
  }

  prevQuestion(): void {
    if (this.activeQuestionIdx() > 0) {
      this.activeQuestionIdx.update(i => i - 1);
      saveExamQuestionIndex(this.bundle().assessmentId, this.currentModule(), this.activeQuestionIdx());
      this.scrollToActiveQuestion(true);
    }
  }

  nextQuestion(): void {
    if (this.activeQuestionIdx() < this.totalQuestionsCount() - 1) {
      this.activeQuestionIdx.update(i => i + 1);
      saveExamQuestionIndex(this.bundle().assessmentId, this.currentModule(), this.activeQuestionIdx());
      this.scrollToActiveQuestion(true);
    }
  }

  selectQuestion(idx: number): void {
    if (idx >= 0 && idx < this.totalQuestionsCount()) {
      this.activeQuestionIdx.set(idx);
      saveExamQuestionIndex(this.bundle().assessmentId, this.currentModule(), idx);
      this.scrollToActiveQuestion(true);
    }
  }

  private scrollToActiveQuestion(smooth: boolean = true): void {
    if (!isPlatformBrowser(this.platformId)) return;
    requestAnimationFrame(() => {
      const el = this.questionCardAnchor()?.nativeElement;
      if (!el) {
        this.scrollToExamTop(smooth);
        return;
      }
      const headerOffset = 84;
      const top = el.getBoundingClientRect().top + window.scrollY - headerOffset;
      window.scrollTo({ top: Math.max(0, top), left: 0, behavior: smooth ? 'smooth' : 'auto' });
    });
  }

  private scrollToExamTop(smooth: boolean = true): void {
    if (!isPlatformBrowser(this.platformId)) return;
    window.scrollTo({ top: 0, left: 0, behavior: smooth ? 'smooth' : 'auto' });
  }

  toggleDesmos(): void {
    if (!this.isDesmosEnabled()) {
      this.isDesmosOpen.set(false);
      return;
    }
    this.isDesmosOpen.update(v => !v);
  }

  toggleReference(): void {
    this.isReferenceOpen.update(v => !v);
  }

  toggleTimerVisibility(): void {
    this.isTimerVisible.update(v => !v);
  }

  async transitionToModule2(isAutoTransition: boolean = false): Promise<void> {
    if (this.currentModule() !== 1 || this.isModule1Locked() || this.isTransitioningModule()) return;

    if (!isAutoTransition) {
      const unanswered = this.blockingUnansweredQuestions();
      if (unanswered.length > 0) {
        this.submissionWarning.set(
          formatUnansweredQuestionsWarning(unanswered.map((u) => u.order), this.langService.isArabic())
        );
        this.activeQuestionIdx.set(unanswered[0].index);
        this.scrollToActiveQuestion(true);
        return;
      }

      const missingEssay = this.unansweredEssayCount();
      const confirmed = await this.confirmDialogService.confirm({
        title: this.langService.isArabic() ? 'تسليم الموديول الأول' : 'Submit Module 1',
        message:
          missingEssay > 0
            ? this.langService.isArabic()
              ? `تسليم الموديول الأول؟ (توجد ${missingEssay} أسئلة مقالية بدون صورة حل — يمكنك إرسالها للمعلمة لاحقاً)`
              : `Submit Module 1? (${missingEssay} essay question(s) have no uploaded photo — you can send it to your teacher later)`
            : this.langService.isArabic()
              ? 'تسليم الموديول الأول؟'
              : 'Submit Module 1?',
        confirmLabel: this.langService.isArabic() ? 'الانتقال للموديول الثاني' : 'Proceed to Module 2',
        cancelLabel: this.langService.isArabic() ? 'مراجعة الموديول الأول' : 'Review Module 1',
        icon: 'alert-triangle',
        isDestructive: false
      });

      if (!confirmed) return;
    } else {
      this.confirmDialogService.close();
    }

    this.isTransitioningModule.set(true);
    try {
      await this.quizCache.transitionToModule2(this.bundle().assessmentId);
      this.submissionWarning.set('');
      this.isModule1Locked.set(true);
      this.currentModule.set(2);
      this.activeQuestionIdx.set(0);
      saveExamQuestionIndex(this.bundle().assessmentId, 2, 0);
      this.scrollToActiveQuestion(true);
    } finally {
      this.isTransitioningModule.set(false);
    }
  }

  async submitAssessment(isAutoSubmit: boolean = false): Promise<void> {
    if (this.isSubmitting() || this.isSubmissionCompleted()) return;

    if (!isAutoSubmit) {
      const unanswered = this.blockingUnansweredQuestions();
      if (unanswered.length > 0) {
        this.submissionWarning.set(
          formatUnansweredQuestionsWarning(unanswered.map((u) => u.order), this.langService.isArabic())
        );
        this.activeQuestionIdx.set(unanswered[0].index);
        this.scrollToActiveQuestion(true);
        return;
      }

      const missingEssay = this.unansweredEssayCount();
      const confirmed = await this.confirmDialogService.confirm({
        title: this.langService.isArabic() ? 'تسليم التقييم' : 'Submit Assessment',
        message:
          missingEssay > 0
            ? this.langService.isArabic()
              ? `تسليم التقييم نهائياً؟ (توجد ${missingEssay} أسئلة مقالية بدون صورة حل — يمكنك إرسالها للمعلمة لاحقاً)`
              : `Submit assessment? (${missingEssay} essay question(s) have no uploaded photo — you can send it to your teacher later)`
            : this.langService.isArabic()
              ? 'تسليم التقييم نهائياً؟'
              : 'Submit assessment?',
        confirmLabel: this.langService.isArabic() ? 'تسليم التقييم' : 'Submit Assessment',
        cancelLabel: this.langService.isArabic() ? 'مراجعة الإجابات' : 'Review Answers',
        icon: 'check-circle',
        isDestructive: false
      });

      if (!confirmed) return;
    } else {
      this.confirmDialogService.close();
    }

    this.submissionWarning.set('');
    this.isSubmitting.set(true);

    try {
      const active = this.quizCache.activeQuiz();
      const idempotencyKey = active?.idempotencyKey || this.syncQueue.generateUUIDv4();
      const telemetrySnapshot = this.telemetryTracker.getSnapshot();
      const built = buildAssessmentSubmissionPayload(active, idempotencyKey, isAutoSubmit, telemetrySnapshot);
      const returnToHome = this.route.snapshot.queryParamMap.get('returnToHome') === 'true';
      const navExtras = returnToHome ? { queryParams: { returnToHome: 'true' } } : undefined;

      if (!isAutoSubmit && typeof navigator !== 'undefined' && navigator.onLine) {
        try {
          const res = await firstValueFrom(
            this.studentAssessmentApi.syncSubmissionOnline(
              this.bundle().assessmentId,
              built.payload
            )
          );
          await this.quizCache.completeQuizLocally();
          await this.quizCache.clearQuiz(this.bundle().assessmentId);
          clearSavedExamQuestionIndex(this.bundle().assessmentId);
          clearExamStudyToolsState(`assessment_${this.bundle().assessmentId}`);
          this.telemetryTracker.stop(true);
          this.isSubmissionCompleted.set(true);
          const subId = res?.data?.submissionId || this.bundle().assessmentId;
          this.router.navigate(['/student/submissions', subId, 'feedback'], navExtras);
          return;
        } catch (onlineErr) {
          const clientRejectionMsg = resolveOnlineSubmissionClientError(
            onlineErr,
            this.langService.isArabic()
          );
          if (clientRejectionMsg) {
            this.submissionWarning.set(clientRejectionMsg);
            return;
          }
          console.warn('Direct online submission failed, falling back to sync queue:', onlineErr);
        }
      }

      await this.quizCache.completeQuizLocally();
      await this.syncQueue.queueAttempt(
        this.bundle().assessmentId,
        built.mcqAnswers,
        built.homeworkImgs,
        built.clientStartedAt,
        built.totalElapsedSec,
        idempotencyKey,
        built.textAnswers,
        telemetrySnapshot,
        isAutoSubmit
      );
      await this.quizCache.clearQuiz(this.bundle().assessmentId);
      clearSavedExamQuestionIndex(this.bundle().assessmentId);
      clearExamStudyToolsState(`assessment_${this.bundle().assessmentId}`);
      this.telemetryTracker.stop(true);

      this.isSubmissionCompleted.set(true);
      this.router.navigate(
        ['/student/submissions', this.bundle().assessmentId, 'feedback'],
        { queryParams: { ...(returnToHome ? { returnToHome: 'true' } : {}), queued: 'true' } }
      );
    } finally {
      this.isSubmitting.set(false);
    }
  }
}
