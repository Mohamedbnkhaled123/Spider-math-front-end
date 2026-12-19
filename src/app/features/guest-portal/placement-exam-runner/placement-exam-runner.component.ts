import {
  Component, ChangeDetectionStrategy, ElementRef, signal, computed, inject, viewChild, OnInit, OnDestroy, PLATFORM_ID
} from '@angular/core';
import { CommonModule, isPlatformBrowser } from '@angular/common';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Subscription } from 'rxjs';

import { AppIconComponent } from '../../../shared/components/app-icon/app-icon.component';
import { GraphCalculatorModalComponent } from '../../../shared/components/graph-calculator-modal/graph-calculator-modal.component';
import { CelebrationModalComponent } from '../../../shared/components/celebration-modal/celebration-modal.component';
import {
  ExamQuestionCardComponent, ExamQuestionCardType, IExamQuestionOption
} from '../../../shared/components/exam-question-card/exam-question-card.component';
import {
  ExamTimerBadgeComponent, ExamTimerUrgencyState
} from '../../../shared/components/exam-timer-badge/exam-timer-badge.component';
import { getRandomCelebrationPhrase } from '../../../shared/components/celebration-modal/celebration-messages.data';
import { PublicDiscoveryService } from '../../../core/services/public-discovery.service';
import {
  IPlacementQuestion, IPlacementTestResponse, ISubmitPlacementResult,
  IGradeItemData
} from '../../../core/services/public-discovery.models';
import {
  CANONICAL_CURRICULUM_TREE, GULF_COUNTRIES_DATA, INTERNATIONAL_DIVISIONS_DATA,
  CurriculumCode, AcademicTermCode, groupGradesByStage, getGulfCountryShortName, IStageGroupedGrades
} from '../../../core/constants/curriculum-tree.constant';
import { LangService } from '../../../core/seo-theme-i18n/lang.service';
import { AuthService } from '../../../core/auth/auth.service';
import { ConfirmDialogService } from '../../../core/services/confirm-dialog.service';
import { SwrCacheService } from '../../../core/services/swr-cache.service';
import {
  IPendingPlacementResult, savePendingPlacementResult, getPendingPlacementResult,
  clearPendingPlacementResult, isValidMongoObjectId
} from '../../../core/utils/pending-placement.util';
import {
  PlacementResultReportComponent, IPlacementFinalResult
} from './placement-result-report/placement-result-report.component';
import {
  PlacementGulfCountry, PlacementIntlDivision, PlacementResultPayload,
  resolvePlacementQuestionCardType, mapPlacementQuestionOptions, formatExamCountdown,
  resolveExamTimerUrgency, isPlacementQuestionAnswered, countAnsweredPlacementQuestions,
  buildPlacementSubmitAnswers, parsePlacementGuestQueryParams, createEmptyPlacementTestFallback,
  createPlacementSubmitFallback, buildPendingPlacementSnapshot, buildGuestPlacementLoginQueryParams,
  buildPlacementSubmitConfirmConfig, loadPlacementProgress, savePlacementProgress,
  clearPlacementProgress, resolveRestoredPlacementTimerSec, mapPlacementResultSnapshot
} from './placement-exam-runner.helpers';

@Component({
  selector: 'app-placement-exam-runner',
  standalone: true,
  imports: [
    CommonModule, RouterLink, AppIconComponent,
    GraphCalculatorModalComponent, CelebrationModalComponent, ExamQuestionCardComponent,
    ExamTimerBadgeComponent, PlacementResultReportComponent
  ],
  templateUrl: './placement-exam-runner.component.html',
  styleUrl: './placement-exam-runner.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class PlacementExamRunnerComponent implements OnInit, OnDestroy {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly discoveryService = inject(PublicDiscoveryService);
  private readonly platformId = inject(PLATFORM_ID);
  readonly langService = inject(LangService);
  readonly authService = inject(AuthService);
  readonly confirmDialogService = inject(ConfirmDialogService);
  private readonly swrCache = inject(SwrCacheService);

  readonly curriculumTree = CANONICAL_CURRICULUM_TREE;
  readonly gulfCountries = GULF_COUNTRIES_DATA;
  readonly intlDivisions = INTERNATIONAL_DIVISIONS_DATA;

  readonly curriculum = signal<CurriculumCode>('EGYPTIAN');
  readonly selectedGulfCountry = signal<PlacementGulfCountry>('SA');
  readonly selectedIntlDivision = signal<PlacementIntlDivision>('AMERICAN_CURRICULUM');
  readonly gradeLevel = signal<string>('SEC_3');
  readonly term = signal<AcademicTermCode>('TERM_1');

  readonly curriculumTitleDisplay = computed(() => {
    const code = this.curriculum();
    const matched = this.curriculumTree.find((c) => c.code === code);
    if (matched) return this.langService.isArabic() ? matched.titleAr : matched.titleEn;
    return code;
  });

  readonly gradeTitleDisplay = computed(() => {
    const code = this.gradeLevel();
    return this.discoveryService.getGradeTitle(this.curriculum(), code, this.langService.isArabic()) || (code || '').replace(/_/g, ' ');
  });

  readonly isStudentLoggedIn = computed(() => this.authService.isAuthenticated() && this.authService.isStudent());
  readonly currentStudentName = computed(() => this.authService.currentUser()?.full_name || 'طالب سبايدر ماث');
  readonly studentExamFinished = signal<boolean>(false);
  readonly studentFinalResult = signal<IPlacementFinalResult | null>(null);
  readonly isCelebrationOpen = signal<boolean>(false);
  readonly isEncouragementOpen = signal<boolean>(false);

  readonly encouragingPhrase = computed<string>(() =>
    getRandomCelebrationPhrase(this.studentFinalResult()?.percentage ?? 0, this.langService ? this.langService.isArabic() : true)
  );

  readonly availableGradesForCurriculum = computed(() => {
    const curr = this.curriculum();
    const subFilter = curr === 'GULF'
      ? this.selectedGulfCountry()
      : (curr === 'INTERNATIONAL' ? this.selectedIntlDivision() : undefined);
    const activeGrades = this.discoveryService.getAvailableGradesForCurriculum(curr, true, subFilter);
    const selectedCode = this.gradeLevel();
    if (!selectedCode || activeGrades.some((g) => g.code === selectedCode)) {
      return activeGrades;
    }
    const allGrades = this.discoveryService.getAvailableGradesForCurriculum(curr, false, subFilter);
    const matchedSelected = allGrades.find((g) => g.code === selectedCode);
    return matchedSelected ? [...activeGrades, matchedSelected] : activeGrades;
  });

  readonly groupedAvailableGrades = computed<readonly IStageGroupedGrades<IGradeItemData>[]>(() =>
    groupGradesByStage(this.availableGradesForCurriculum(), this.langService.isArabic())
  );

  readonly examData = signal<IPlacementTestResponse | null>(null);
  readonly currentQuestionIdx = signal<number>(0);
  readonly selectedAnswers = signal<Record<string, number>>({});
  readonly textAnswers = signal<Record<string, string>>({});
  readonly uploadedImages = signal<Record<string, string[]>>({});
  readonly timeRemainingSec = signal<number>(15 * 60);
  readonly isLoading = signal<boolean>(true);
  readonly isSubmitting = signal<boolean>(false);
  readonly isDesmosActive = signal<boolean>(false);
  readonly isTimerVisible = signal<boolean>(true);
  readonly submissionResult = signal<ISubmitPlacementResult | null>(null);

  private timerInterval: ReturnType<typeof setInterval> | null = null;
  private examEndsAtMs = 0;
  private queryParamsSub: Subscription | null = null;
  private examLoadSub: Subscription | null = null;
  private examLoadGeneration = 0;
  private hasExplicitOrUserGrade = false;

  readonly hasValidTest = computed<boolean>(() => {
    const data = this.examData();
    return Boolean(data && data.hasTest !== false && Array.isArray(data.questions) && data.questions.length > 0);
  });
  readonly currentQuestion = computed<IPlacementQuestion | null>(() =>
    (this.examData()?.questions ?? [])[this.currentQuestionIdx()] ?? null
  );
  readonly currentQuestionOptions = computed<IExamQuestionOption[]>(() => mapPlacementQuestionOptions(this.currentQuestion()));
  readonly currentQuestionCardType = computed<ExamQuestionCardType>(() => resolvePlacementQuestionCardType(this.currentQuestion()));
  readonly totalQuestionsCount = computed<number>(() => this.examData()?.questions?.length ?? 0);
  readonly answeredQuestionsCount = computed<number>(() =>
    countAnsweredPlacementQuestions(
      this.examData()?.questions ?? [],
      this.selectedAnswers(),
      this.textAnswers(),
      this.uploadedImages()
    )
  );
  readonly progressPercentage = computed<number>(() => {
    const total = this.totalQuestionsCount();
    return total === 0 ? 0 : Math.round(((this.currentQuestionIdx() + 1) / total) * 100);
  });
  readonly formattedTime = computed<string>(() => formatExamCountdown(this.timeRemainingSec()));
  readonly timerUrgencyState = computed<ExamTimerUrgencyState>(() => resolveExamTimerUrgency(this.timeRemainingSec()));

  isQuestionAnswered(q: IPlacementQuestion): boolean {
    return isPlacementQuestionAnswered(q, this.selectedAnswers(), this.textAnswers(), this.uploadedImages());
  }

  getTextAnswer(questionId: string): string {
    return this.textAnswers()[questionId] ?? '';
  }

  onTextAnswerInput(questionId: string, event: Event): void {
    this.onTextAnswerValueChange(questionId, (event.target as HTMLInputElement | HTMLTextAreaElement)?.value ?? '');
  }

  onTextAnswerValueChange(questionId: string, value: string): void {
    this.textAnswers.update((prev) => ({ ...prev, [questionId]: value }));
    this.persistProgress();
  }

  getQuestionImages(questionId: string): string[] { return this.uploadedImages()[questionId] ?? []; }

  onHomeworkImagesUploaded(questionId: string, urls: string[]): void {
    if (!urls || urls.length === 0) return;
    this.uploadedImages.update((prev) => {
      const existing = prev[questionId] ?? [];
      return { ...prev, [questionId]: [...existing, ...urls.filter((u) => !existing.includes(u))].slice(-2) };
    });
    this.persistProgress();
  }

  removeQuestionImage(questionId: string, imageUrl: string): void {
    this.uploadedImages.update((prev) => ({ ...prev, [questionId]: (prev[questionId] ?? []).filter((u) => u !== imageUrl) }));
    this.persistProgress();
  }

  toggleTimerVisibility(): void {
    this.isTimerVisible.update((v) => !v);
  }

  ngOnInit(): void {
    const initialQp = this.route.snapshot.queryParams;
    const initialGradeParam = initialQp['gradeLevel'] || initialQp['grade'];
    if (initialGradeParam) {
      this.hasExplicitOrUserGrade = true;
    }

    this.discoveryService.loadActiveGradesAndTracks().subscribe(() => {
      if (!this.hasExplicitOrUserGrade && !this.studentExamFinished()) {
        const prevGrade = this.gradeLevel();
        this.syncAvailableGradeSelection();
        if (this.gradeLevel() !== prevGrade) this.loadExam();
      }
    });

    const student = this.authService.currentUser();
    const isAuthenticatedUser = this.authService.isAuthenticated() && Boolean(student);

    if (isAuthenticatedUser && student) {
      const pending = getPendingPlacementResult();
      const hasExplicitSelectionParams = Boolean(initialGradeParam || initialQp['curriculum']);
      const shouldRestoreResult =
        initialQp['showResult'] === 'true' ||
        Boolean(initialQp['attemptId']) ||
        (Boolean(pending) && !hasExplicitSelectionParams);

      if (shouldRestoreResult) {
        if (student.curriculum) this.curriculum.set(student.curriculum as CurriculumCode);
        if (student.grade_level) {
          this.hasExplicitOrUserGrade = true;
          this.gradeLevel.set(student.grade_level);
        }
        if (student.academic_term) this.term.set(student.academic_term as AcademicTermCode);
        this.restoreAuthenticatedPlacementResult(initialQp['attemptId'], pending);
        return;
      }
    }

    this.queryParamsSub = this.route.queryParams.subscribe((params) => {
      const defaultCurriculum = (
        isAuthenticatedUser && student?.curriculum ? student.curriculum : this.curriculum()
      ) as CurriculumCode;
      const parsed = parsePlacementGuestQueryParams(params, defaultCurriculum);

      // Explicit URL query params ALWAYS take precedence over logged-in profile defaults
      // so admins, teachers, and students previewing/taking a chosen grade see that exact exam.
      if (parsed.curriculum) {
        this.curriculum.set(parsed.curriculum);
      } else if (isAuthenticatedUser && student?.curriculum) {
        this.curriculum.set(student.curriculum as CurriculumCode);
      }

      if (parsed.gulfCountry) this.selectedGulfCountry.set(parsed.gulfCountry);
      if (parsed.intlDivision) this.selectedIntlDivision.set(parsed.intlDivision);

      if (parsed.gradeLevel) {
        this.hasExplicitOrUserGrade = true;
        this.gradeLevel.set(parsed.gradeLevel);
      } else if (isAuthenticatedUser && student?.grade_level && !parsed.curriculum) {
        this.hasExplicitOrUserGrade = true;
        this.gradeLevel.set(student.grade_level);
      } else {
        this.hasExplicitOrUserGrade = false;
        this.syncAvailableGradeSelection();
      }

      if (parsed.term) {
        this.term.set(parsed.term);
      } else if (isAuthenticatedUser && student?.academic_term) {
        this.term.set(student.academic_term as AcademicTermCode);
      }

      this.loadExam();
      if (this.currentQuestionIdx() === 0) this.scrollToTop(false);
    });
  }

  onCurriculumSelected(newCurr: CurriculumCode): void {
    this.curriculum.set(newCurr);
    this.syncAvailableGradeSelection();
    this.loadExam();
  }

  onGulfCountrySelected(countryCode: PlacementGulfCountry): void {
    this.selectedGulfCountry.set(countryCode);
    this.syncAvailableGradeSelection();
    this.loadExam();
  }

  onIntlDivisionSelected(divCode: PlacementIntlDivision): void {
    this.selectedIntlDivision.set(divCode);
    this.syncAvailableGradeSelection();
    this.loadExam();
  }

  getGulfCountryShortLabel(code: PlacementGulfCountry): string {
    return getGulfCountryShortName(code, this.langService.isArabic());
  }

  onGradeSelected(newGrade: string): void {
    this.hasExplicitOrUserGrade = true;
    this.gradeLevel.set(newGrade);
    this.loadExam();
  }

  ngOnDestroy(): void {
    this.clearTimer();
    this.queryParamsSub?.unsubscribe();
    this.queryParamsSub = null;
    this.examLoadSub?.unsubscribe();
    this.examLoadSub = null;
  }

  loadExam(): void {
    this.examLoadSub?.unsubscribe();
    const generation = ++this.examLoadGeneration;
    const reqCurriculum = this.curriculum();
    const reqGrade = this.gradeLevel();
    const reqTerm = this.term();
    const cacheKey = `pub_placement_${reqCurriculum}_${reqGrade}_${reqTerm}`;
    const cached = this.swrCache.get<IPlacementTestResponse>(cacheKey);

    const saved = loadPlacementProgress(reqCurriculum, reqGrade, reqTerm);
    this.selectedAnswers.set(saved?.selectedAnswers ?? {});
    this.textAnswers.set(saved?.textAnswers ?? {});
    this.uploadedImages.set(saved?.uploadedImages ?? {});
    this.currentQuestionIdx.set(saved?.currentQuestionIdx ?? 0);
    this.studentExamFinished.set(false);
    this.studentFinalResult.set(null);
    this.clearTimer();

    const applyLoadedExam = (data: IPlacementTestResponse) => {
      this.examData.set(data);
      this.isLoading.set(false);
      if (data.hasTest !== false && data.questions?.length > 0) {
        if (saved?.assessmentId && data.assessment_id && saved.assessmentId !== data.assessment_id) {
          this.selectedAnswers.set({});
          this.textAnswers.set({});
          this.uploadedImages.set({});
          this.currentQuestionIdx.set(0);
          clearPlacementProgress(reqCurriculum, reqGrade, reqTerm);
        } else {
          const clampedIdx = Math.min(this.currentQuestionIdx(), Math.max(0, data.questions.length - 1));
          this.currentQuestionIdx.set(clampedIdx);
          if (clampedIdx > 0) this.scrollToActiveQuestion(false);
        }
        if (!this.timerInterval) {
          const hasAnswers =
            Object.keys(this.selectedAnswers()).length > 0 ||
            Object.keys(this.textAnswers()).length > 0 ||
            Object.keys(this.uploadedImages()).length > 0;
          const timerState = resolveRestoredPlacementTimerSec(data.time_limit_minutes, saved?.endsAtMs, hasAnswers);
          this.examEndsAtMs = timerState.endsAtMs;
          this.timeRemainingSec.set(timerState.remainingSec);
          this.persistProgress();
          this.startTimer();
        }
      }
    };

    if (cached && cached.hasTest !== false && cached.questions?.length > 0) applyLoadedExam(cached);
    else this.isLoading.set(true);

    this.examLoadSub = this.discoveryService.getPlacementTest(reqCurriculum, reqGrade, reqTerm).subscribe({
      next: (data) => {
        if (generation !== this.examLoadGeneration) return;
        this.swrCache.set(cacheKey, data);
        applyLoadedExam(data);
      },
      error: () => {
        if (generation !== this.examLoadGeneration) return;
        if (!this.swrCache.has(cacheKey)) this.examData.set(createEmptyPlacementTestFallback(reqCurriculum, reqGrade, reqTerm));
        this.isLoading.set(false);
      }
    });
  }

  selectOption(optionIndex: number): void {
    const q = this.currentQuestion();
    if (!q) return;
    this.selectedAnswers.update((curr) => ({ ...curr, [q.question_id]: optionIndex }));
    this.persistProgress();
  }

  readonly questionCardAnchor = viewChild<ElementRef<HTMLElement>>('questionCardAnchor');

  nextQuestion(): void {
    if (this.currentQuestionIdx() < this.totalQuestionsCount() - 1) {
      this.currentQuestionIdx.update((i) => i + 1);
      this.persistProgress();
      this.scrollToActiveQuestion(true);
    }
  }

  prevQuestion(): void {
    if (this.currentQuestionIdx() > 0) {
      this.currentQuestionIdx.update((i) => i - 1);
      this.persistProgress();
      this.scrollToActiveQuestion(true);
    }
  }

  jumpToQuestion(idx: number): void {
    if (idx >= 0 && idx < this.totalQuestionsCount()) {
      this.currentQuestionIdx.set(idx);
      this.persistProgress();
      this.scrollToActiveQuestion(true);
    }
  }

  readonly isDesmosEnabled = computed<boolean>(() => this.examData()?.graph_calculator === 'DESMOS');
  toggleDesmosCalculator(): void { this.isDesmosActive.set(this.isDesmosEnabled() ? !this.isDesmosActive() : false); }

  async submitExam(isAutoSubmit: boolean = false): Promise<void> {
    const answers = buildPlacementSubmitAnswers(this.selectedAnswers(), this.textAnswers(), this.uploadedImages());

    if (!isAutoSubmit) {
      if (answers.length === 0) {
        const curr = this.currentQuestion();
        if (!curr || !curr.question_type || curr.question_type === 'MCQ') this.selectOption(0);
        return;
      }

      const confirmed = await this.confirmDialogService.confirm(
        buildPlacementSubmitConfirmConfig(this.langService.isArabic())
      );
      if (!confirmed) return;
    } else {
      this.confirmDialogService.close();
    }

    this.isSubmitting.set(true);
    this.clearTimer();

    this.discoveryService
      .submitAnonymousPlacement({
        curriculum: this.curriculum(),
        gradeLevel: this.gradeLevel(),
        academicTerm: this.term(),
        answers
      })
      .subscribe({
        next: (result) => this.handleSubmissionOutcome(result),
        error: () => this.handleSubmissionOutcome(createPlacementSubmitFallback(this.totalQuestionsCount()))
      });
  }

  openCelebration(): void { if ((this.studentFinalResult()?.percentage ?? 0) >= 70) this.isCelebrationOpen.set(true); }
  openEncouragementCard(): void { if ((this.studentFinalResult()?.percentage ?? 0) < 70) this.isEncouragementOpen.set(true); }
  closeCelebration(): void { this.isCelebrationOpen.set(false); this.isEncouragementOpen.set(false); }
  onCelebrationReturn(): void { this.closeCelebration(); this.router.navigate([this.authService.isAuthenticated() ? '/student' : '/']); }

  retakeExam(): void {
    clearPendingPlacementResult();
    clearPlacementProgress(this.curriculum(), this.gradeLevel(), this.term());
    this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { showResult: null, attemptId: null },
      queryParamsHandling: 'merge',
      replaceUrl: true
    });
    this.loadExam();
  }

  applyPlacementResult(res: PlacementResultPayload, shouldScrollTop: boolean = false): void {
    if (res.curriculum) this.curriculum.set(res.curriculum as CurriculumCode);
    if (res.gradeLevel) this.gradeLevel.set(res.gradeLevel);
    if (res.academicTerm) this.term.set(res.academicTerm as AcademicTermCode);

    const snapshot = mapPlacementResultSnapshot(res);
    this.studentFinalResult.set(snapshot);
    this.studentExamFinished.set(true);
    this.isLoading.set(false);
    const shouldCelebrate = snapshot.percentage >= 70;
    this.isCelebrationOpen.set(shouldCelebrate);
    this.isEncouragementOpen.set(!shouldCelebrate);
    clearPendingPlacementResult();
    if (shouldScrollTop) this.scrollToTop(false);
  }

  private handleSubmissionOutcome(result: ISubmitPlacementResult): void {
    this.isSubmitting.set(false);
    clearPlacementProgress(this.curriculum(), this.gradeLevel(), this.term());
    if (this.authService.isAuthenticated()) this.applyPlacementResult(result, false);
    else this.redirectGuestToLoginWithResult(result);
  }

  private persistProgress(): void {
    if (!isPlatformBrowser(this.platformId) || this.studentExamFinished()) return;
    const endsAtMs = this.examEndsAtMs || (this.timeRemainingSec() > 0 ? Date.now() + this.timeRemainingSec() * 1000 : 0);
    savePlacementProgress(this.curriculum(), this.gradeLevel(), this.term(), {
      assessmentId: this.examData()?.assessment_id || undefined,
      selectedAnswers: this.selectedAnswers(),
      textAnswers: this.textAnswers(),
      uploadedImages: this.uploadedImages(),
      currentQuestionIdx: this.currentQuestionIdx(),
      endsAtMs
    });
  }

  private redirectGuestToLoginWithResult(result: ISubmitPlacementResult): void {
    this.submissionResult.set(result);
    savePendingPlacementResult(buildPendingPlacementSnapshot(result, this.curriculum(), this.gradeLevel(), this.term(), this.selectedGulfCountry(), this.selectedIntlDivision()));
    this.router.navigate(['/login'], {
      queryParams: buildGuestPlacementLoginQueryParams(result.attemptId, this.curriculum(), this.gradeLevel(), this.term(), this.selectedGulfCountry(), this.selectedIntlDivision())
    });
  }

  private restoreAuthenticatedPlacementResult(
    queryAttemptId: string | undefined,
    pending: IPendingPlacementResult | null
  ): void {
    this.clearTimer();

    if (pending && (!queryAttemptId || pending.attemptId === queryAttemptId)) {
      const needsServerScore = pending.isLocked || pending.score == null || pending.percentage == null;
      if (needsServerScore && isValidMongoObjectId(pending.attemptId)) {
        this.isLoading.set(true);
        this.discoveryService
          .claimPlacementAttempt(pending.attemptId, pending.unlockToken)
          .subscribe((claimed) => {
            if (claimed) {
              this.applyPlacementResult(claimed, true);
            } else {
              this.loadExam();
              this.scrollToTop(false);
            }
          });
        return;
      }

      this.applyPlacementResult(pending, true);
      if (isValidMongoObjectId(pending.attemptId)) {
        this.discoveryService.claimPlacementAttempt(pending.attemptId, pending.unlockToken).subscribe((claimed) => {
          if (claimed && claimed.score != null && claimed.percentage != null) {
            this.studentFinalResult.set(mapPlacementResultSnapshot(claimed));
          }
        });
      }
      return;
    }

    const request$ = isValidMongoObjectId(queryAttemptId)
      ? this.discoveryService.claimPlacementAttempt(queryAttemptId!, pending?.unlockToken)
      : this.discoveryService.getMyPlacementAttempt();

    this.isLoading.set(true);
    request$.subscribe((restored) => {
      if (restored) this.applyPlacementResult(restored, true);
      else { this.loadExam(); this.scrollToTop(false); }
    });
  }

  private syncAvailableGradeSelection(): void {
    const grades = this.availableGradesForCurriculum();
    if (grades.length > 0 && !grades.some((g) => g.code === this.gradeLevel())) this.gradeLevel.set(grades[0].code);
  }

  private scrollToActiveQuestion(smooth: boolean = true): void {
    if (!isPlatformBrowser(this.platformId)) return;
    requestAnimationFrame(() => {
      const el = this.questionCardAnchor()?.nativeElement;
      if (!el) { this.scrollToTop(smooth); return; }
      const top = el.getBoundingClientRect().top + window.scrollY - 84;
      window.scrollTo({ top: Math.max(0, top), left: 0, behavior: smooth ? 'smooth' : 'auto' });
    });
  }

  private scrollToTop(smooth: boolean = true): void {
    if (isPlatformBrowser(this.platformId)) window.scrollTo({ top: 0, left: 0, behavior: smooth ? 'smooth' : 'auto' });
  }

  private startTimer(): void {
    if (!isPlatformBrowser(this.platformId)) return;
    this.clearTimer();
    this.timerInterval = setInterval(() => {
      this.timeRemainingSec.update((t) => {
        if (t <= 1) {
          this.clearTimer();
          this.submitExam(true);
          return 0;
        }
        return t - 1;
      });
    }, 1000);
  }

  private clearTimer(): void {
    if (this.timerInterval) {
      clearInterval(this.timerInterval);
      this.timerInterval = null;
    }
  }
}
