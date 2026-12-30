import {
  Component,
  ChangeDetectionStrategy,
  signal,
  computed,
  inject,
  input,
  output,
  effect,
  untracked,
  OnDestroy,
  PLATFORM_ID
} from '@angular/core';
import { CommonModule, isPlatformBrowser } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { AppIconComponent } from '../../../../shared/components/app-icon/app-icon.component';
import { MathFormulaComponent } from '../../../../shared/components/math-formula/math-formula.component';
import { resolveMathTextDirection } from '../../../../shared/components/math-formula/math-formula.models';
import { GraphCalculatorModalComponent } from '../../../../shared/components/graph-calculator-modal/graph-calculator-modal.component';
import { CelebrationModalComponent } from '../../../../shared/components/celebration-modal/celebration-modal.component';
import { YoutubeSolutionModalComponent } from '../../../../shared/components/youtube-solution-modal/youtube-solution-modal.component';
import { ImageLightboxModalComponent } from '../../../../shared/components/image-lightbox-modal/image-lightbox-modal.component';
import { ProgressiveBlurImgDirective } from '../../../../shared/directives/progressive-blur-img.directive';
import { getRandomCelebrationPhrase } from '../../../../shared/components/celebration-modal/celebration-messages.data';
import { LangService } from '../../../../core/seo-theme-i18n/lang.service';
import { ViewTransitionService } from '../../../../core/services/view-transition.service';
import { pickLocalizedLabel } from '../../../../core/utils/bilingual-display.util';
import { extractYoutubeVideoId } from '../../../../core/utils/youtube-url.util';
import { IAdminAssessmentQuestion } from '@core/models';
import { AdminCurriculumCatalogService } from '../../shared/admin-curriculum-catalog.service';
import { AssessmentItem } from '../assessment-studio.models';
import {
  PreviewScoringSummary,
  getAcceptedAnswersForQuestion,
  isEssayQuestion,
  isInputTextQuestion,
  isMcqQuestion,
  isTextAnswerMatch
} from './assessment-preview-modal.models';
import { AssessmentPreviewResultsComponent } from './assessment-preview-results/assessment-preview-results.component';

/**
 * Spider Math Educational Platform (v2.2)
 * Phase 15 - Milestone 3: Teacher Student-Simulation Preview Modal
 * 
 * - Pure client-side sandbox simulating student assessment experience
 * - Zero HTTP network mutations (no submission API calls)
 * - Zero IndexedDB / Dexie writes (isolated from activeQuizzes & syncQueue)
 * - Distinct 3-Question Type Engine:
 *   1. MCQ: Auto-graded against correctOptionIndex.
 *   2. INPUT_TEXT: Auto-graded against teacher's acceptedAnswers with normalization.
 *   3. ESSAY_PHOTO: Exclusively requires teacher manual grading.
 * - Strict R4 compliance (zero Unicode emojis, standard SVG <app-icon> exclusively)
 */
@Component({
  selector: 'app-assessment-preview-modal',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    AppIconComponent,
    MathFormulaComponent,
    GraphCalculatorModalComponent,
    CelebrationModalComponent,
    YoutubeSolutionModalComponent,
    ImageLightboxModalComponent,
    ProgressiveBlurImgDirective,
    AssessmentPreviewResultsComponent
  ],
  templateUrl: './assessment-preview-modal.component.html',
  styleUrl: './assessment-preview-modal.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class AssessmentPreviewModalComponent implements OnDestroy {
  readonly langService = inject(LangService);
  readonly catalog = inject(AdminCurriculumCatalogService);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly viewTransition = inject(ViewTransitionService);

  // Inputs & Outputs
  readonly isOpen = input<boolean>(false);
  readonly assessment = input<AssessmentItem | null>(null);
  readonly close = output<void>();

  // Interactive Simulation State
  readonly currentModule = signal<1 | 2>(1);
  readonly activeQuestionIndex = signal<number>(0);
  readonly selectedMcqAnswers = signal<Record<string, number>>({});
  readonly textAnswers = signal<Record<string, string>>({});
  readonly essayAnswers = signal<Record<string, string>>({});
  readonly essayPhotoAttached = signal<Record<string, boolean>>({});
  readonly isResultsMode = signal<boolean>(false);
  readonly isCelebrationOpen = signal<boolean>(false);
  readonly isEncouragementOpen = signal<boolean>(false);

  // Simulated Timer & Tool States
  readonly simulatedSecondsRemaining = signal<number>(2700);
  readonly isTimerPaused = signal<boolean>(false);
  readonly isCalculatorOpen = signal<boolean>(false);
  readonly isRefSheetOpen = signal<boolean>(false);

  private timerIntervalId: any = null;

  constructor() {
    effect(() => {
      const open = this.isOpen();
      const asm = this.assessment();
      untracked(() => {
        if (open && asm) {
          this.resetSimulation();
        } else {
          this.stopTimer();
        }
      });
    });
  }

  ngOnDestroy(): void {
    this.stopTimer();
  }

  readonly isMultiModule = computed<boolean>(() => {
    return Boolean(this.assessment()?.isMultiModule);
  });

  readonly questions = computed<IAdminAssessmentQuestion[]>(() => {
    return this.assessment()?.questions || [];
  });

  readonly module1Questions = computed<IAdminAssessmentQuestion[]>(() => {
    return this.questions().filter((q) => q.moduleIndex !== 2);
  });

  readonly module2Questions = computed<IAdminAssessmentQuestion[]>(() => {
    return this.questions().filter((q) => q.moduleIndex === 2);
  });

  readonly activeQuestionList = computed<IAdminAssessmentQuestion[]>(() => {
    if (!this.isMultiModule()) return this.questions();
    return this.currentModule() === 2 ? this.module2Questions() : this.module1Questions();
  });

  readonly totalQuestionsCount = computed<number>(() => {
    return this.questions().length;
  });

  readonly activeModuleCount = computed<number>(() => {
    return this.activeQuestionList().length;
  });

  readonly currentQuestion = computed<IAdminAssessmentQuestion | null>(() => {
    const list = this.activeQuestionList();
    const idx = this.activeQuestionIndex();
    return list[idx] || null;
  });

  readonly isCurrentQuestionEssay = computed<boolean>(() => {
    const q = this.currentQuestion();
    return q ? isEssayQuestion(q) : false;
  });

  readonly isCurrentQuestionInputText = computed<boolean>(() => {
    const q = this.currentQuestion();
    return q ? isInputTextQuestion(q) : false;
  });

  readonly isCurrentQuestionMcq = computed<boolean>(() => {
    const q = this.currentQuestion();
    return q ? isMcqQuestion(q) : false;
  });

  getAcceptedAnswersList(q: IAdminAssessmentQuestion): string[] {
    return getAcceptedAnswersForQuestion(q);
  }

  isInputTextCorrect(q: IAdminAssessmentQuestion): boolean {
    if (!q) return false;
    const studentText = (this.textAnswers()[q.id] || '').trim();
    if (!studentText) return false;
    const candidates = this.getAcceptedAnswersList(q);
    if (candidates.length === 0) return false;
    return candidates.some((cand) => isTextAnswerMatch(studentText, cand));
  }

  readonly scoringSummary = computed<PreviewScoringSummary>(() => {
    const qs = this.questions();
    const mcqAnswers = this.selectedMcqAnswers();
    const passPct = this.assessment()?.passPercentage ?? 60;

    let totalPoints = 0;
    let mcqTotalPoints = 0;
    let mcqEarnedPoints = 0;
    let inputTextTotalPoints = 0;
    let inputTextEarnedPoints = 0;
    let essayTotalPoints = 0;
    let mcqCount = 0;
    let inputTextCount = 0;
    let essayCount = 0;

    for (const q of qs) {
      const pts = Number(q.points) || 1;
      totalPoints += pts;

      if (isEssayQuestion(q)) {
        essayCount++;
        essayTotalPoints += pts;
        // Essay questions strictly require manual grading by teacher
      } else if (isInputTextQuestion(q)) {
        inputTextCount++;
        inputTextTotalPoints += pts;
        if (this.isInputTextCorrect(q)) {
          inputTextEarnedPoints += pts;
        }
      } else {
        mcqCount++;
        mcqTotalPoints += pts;
        const selected = mcqAnswers[q.id];
        if (selected !== undefined && selected === q.correctOptionIndex) {
          mcqEarnedPoints += pts;
        }
      }
    }

    const hasEssayQuestions = essayCount > 0;
    const autoTotalPoints = mcqTotalPoints + inputTextTotalPoints;
    const autoEarnedPoints = mcqEarnedPoints + inputTextEarnedPoints;
    const denominator = hasEssayQuestions ? autoTotalPoints : totalPoints;
    const percentage = denominator > 0 ? Math.round((autoEarnedPoints / denominator) * 100) : 0;
    const isPassed = percentage >= passPct;

    return {
      allQuestionsCount: qs.length,
      mcqCount,
      inputTextCount,
      essayCount,
      hasEssayQuestions,
      totalPoints,
      autoTotalPoints,
      autoEarnedPoints,
      mcqTotalPoints,
      mcqEarnedPoints,
      inputTextTotalPoints,
      inputTextEarnedPoints,
      essayTotalPoints,
      percentage,
      isPassed
    };
  });

  // Navigation & Answers
  selectQuestion(idx: number): void {
    if (idx >= 0 && idx < this.activeModuleCount() && idx !== this.activeQuestionIndex()) {
      this.viewTransition.run(() => this.activeQuestionIndex.set(idx));
    }
  }

  nextQuestion(): void {
    if (this.activeQuestionIndex() < this.activeModuleCount() - 1) {
      this.viewTransition.run(() => this.activeQuestionIndex.update((i) => i + 1));
    }
  }

  prevQuestion(): void {
    if (this.activeQuestionIndex() > 0) {
      this.viewTransition.run(() => this.activeQuestionIndex.update((i) => i - 1));
    }
  }

  advanceToModule2(): void {
    if (!this.isMultiModule() || this.currentModule() === 2 || this.module2Questions().length === 0) {
      return;
    }
    this.viewTransition.run(() => {
      this.currentModule.set(2);
      this.activeQuestionIndex.set(0);
      const mod2Duration = this.assessment()?.module2TimeMinutes || 35;
      this.simulatedSecondsRemaining.set(mod2Duration * 60);
    });
  }

  selectOption(questionId: string, optionIndex: number): void {
    this.selectedMcqAnswers.update((prev) => ({
      ...prev,
      [questionId]: optionIndex
    }));
  }

  isOptionSelected(questionId: string, optionIndex: number): boolean {
    return this.selectedMcqAnswers()[questionId] === optionIndex;
  }

  updateTextAnswer(questionId: string, text: string): void {
    this.textAnswers.update((prev) => ({
      ...prev,
      [questionId]: text
    }));
  }

  getTextDirection(text: string | undefined): 'rtl' | 'ltr' {
    return resolveMathTextDirection(text || '', 'auto');
  }

  updateEssayAnswer(questionId: string, text: string): void {
    this.essayAnswers.update((prev) => ({
      ...prev,
      [questionId]: text
    }));
  }

  toggleEssayPhoto(questionId: string): void {
    this.essayPhotoAttached.update((prev) => ({
      ...prev,
      [questionId]: !prev[questionId]
    }));
  }

  isQuestionAnswered(q: IAdminAssessmentQuestion): boolean {
    if (isInputTextQuestion(q)) {
      return Boolean(this.textAnswers()[q.id]?.trim());
    }
    if (isEssayQuestion(q)) {
      const text = this.essayAnswers()[q.id]?.trim();
      const hasPhoto = this.essayPhotoAttached()[q.id];
      return Boolean(text || hasPhoto);
    }
    return this.selectedMcqAnswers()[q.id] !== undefined;
  }

  isQuestionEssayType(q: IAdminAssessmentQuestion): boolean {
    return isEssayQuestion(q);
  }

  isQuestionInputText(q: IAdminAssessmentQuestion): boolean {
    return isInputTextQuestion(q);
  }

  isQuestionMcq(q: IAdminAssessmentQuestion): boolean {
    return isMcqQuestion(q);
  }

  getEarnedPointsForQuestion(q: IAdminAssessmentQuestion): number {
    if (isEssayQuestion(q)) {
      return 0; // Strictly excluded from automated scoring (requires manual teacher review)
    }
    if (isInputTextQuestion(q)) {
      return this.isInputTextCorrect(q) ? Number(q.points || 1) : 0;
    }
    const selected = this.selectedMcqAnswers()[q.id];
    return selected === q.correctOptionIndex ? Number(q.points || 1) : 0;
  }

  readonly isCelebrationEligible = computed<boolean>(() => {
    const s = this.scoringSummary();
    if (s.totalPoints <= 0) return false;
    const overallPct = Math.round((s.autoEarnedPoints / s.totalPoints) * 100);
    // Strict requirement: celebration only if both auto percentage >= 70 AND overall assessment points >= 70.
    // For assessments with essay questions where confirmed score is < 70% of total points (e.g. 5 / 15 = 33%),
    // celebration MUST NEVER trigger.
    return overallPct >= 70 && s.percentage >= 70;
  });

  readonly encouragingPhrase = computed<string>(() => {
    const p = this.scoringSummary().percentage;
    const isAr = this.langService ? this.langService.isArabic() : true;
    return getRandomCelebrationPhrase(p, isAr);
  });

  // Simulation Lifecycle Actions
  finishPreview(): void {
    this.stopTimer();
    this.viewTransition.run(() => {
      this.isResultsMode.set(true);
      if (this.isCelebrationEligible()) {
        this.isCelebrationOpen.set(true);
        this.isEncouragementOpen.set(false);
      } else {
        this.isCelebrationOpen.set(false);
        this.isEncouragementOpen.set(false);
      }
    });
  }

  openCelebrationPreview(): void {
    if (this.isCelebrationEligible()) {
      this.isCelebrationOpen.set(true);
    }
  }

  openEncouragementPreview(): void {
    if (!this.isCelebrationEligible()) {
      this.isEncouragementOpen.set(true);
    }
  }

  closeCelebration(): void {
    this.isCelebrationOpen.set(false);
    this.isEncouragementOpen.set(false);
  }

  resetSimulation(): void {
    this.isCelebrationOpen.set(false);
    this.isEncouragementOpen.set(false);
    this.selectedMcqAnswers.set({});
    this.textAnswers.set({});
    this.essayAnswers.set({});
    this.essayPhotoAttached.set({});
    this.activeQuestionIndex.set(0);
    this.isResultsMode.set(false);
    this.isCalculatorOpen.set(false);
    this.isRefSheetOpen.set(false);
    this.closeInPlatformSolution();
    this.closeImageLightbox();

    const asm = this.assessment();
    if (asm?.isMultiModule) {
      const hasM1 = this.module1Questions().length > 0;
      const hasM2 = this.module2Questions().length > 0;
      if (!hasM1 && hasM2) {
        this.currentModule.set(2);
        this.simulatedSecondsRemaining.set((asm.module2TimeMinutes || 35) * 60);
      } else {
        this.currentModule.set(1);
        this.simulatedSecondsRemaining.set((asm.module1TimeMinutes || 35) * 60);
      }
    } else {
      this.currentModule.set(1);
      const duration = asm?.durationMinutes || 45;
      this.simulatedSecondsRemaining.set(duration * 60);
    }
    this.startTimer();
  }

  closeModal(): void {
    this.isCelebrationOpen.set(false);
    this.isEncouragementOpen.set(false);
    this.closeInPlatformSolution();
    this.closeImageLightbox();
    this.stopTimer();
    this.close.emit();
  }

  // Timer Simulation
  private startTimer(): void {
    this.stopTimer();
    if (isPlatformBrowser(this.platformId)) {
      this.timerIntervalId = setInterval(() => {
        if (!this.isTimerPaused()) {
          this.simulatedSecondsRemaining.update((s) => (s > 0 ? s - 1 : 0));
        }
      }, 1000);
    }
  }

  private stopTimer(): void {
    if (this.timerIntervalId) {
      clearInterval(this.timerIntervalId);
      this.timerIntervalId = null;
    }
  }

  toggleTimerPause(): void {
    this.isTimerPaused.update((p) => !p);
  }

  formatTime(totalSeconds: number): string {
    const mins = Math.floor(totalSeconds / 60);
    const secs = totalSeconds % 60;
    const mStr = mins < 10 ? '0' + mins : '' + mins;
    const sStr = secs < 10 ? '0' + secs : '' + secs;
    return `${mStr}:${sStr}`;
  }

  // Desmos & Ref Sheet
  openCalculator(): void {
    this.isCalculatorOpen.set(true);
  }

  closeCalculator(): void {
    this.isCalculatorOpen.set(false);
  }

  openRefSheet(): void {
    this.isRefSheetOpen.set(true);
  }

  closeRefSheet(): void {
    this.isRefSheetOpen.set(false);
  }

  readonly activeSolutionUrl = signal<string | null>(null);
  readonly activeSolutionTitle = signal<string | null>(null);
  readonly lightboxImageUrl = signal<string | null>(null);

  openImageLightbox(url: string | null | undefined): void {
    if (!url) return;
    this.lightboxImageUrl.set(url);
  }

  closeImageLightbox(): void {
    this.lightboxImageUrl.set(null);
  }

  openInPlatformSolution(url?: string | null, title?: string): void {
    const trimmed = url?.trim();
    if (!trimmed) return;
    this.activeSolutionUrl.set(trimmed);
    this.activeSolutionTitle.set(title || null);
  }

  closeInPlatformSolution(): void {
    this.activeSolutionUrl.set(null);
    this.activeSolutionTitle.set(null);
  }

  extractYoutubeId(url: string): string | null {
    return extractYoutubeVideoId(url);
  }

  isYoutubePost(url?: string | null): boolean {
    if (!url) return false;
    return !extractYoutubeVideoId(url) && (url.includes('/post/') || url.includes('/community'));
  }

  getAssessmentTitle(asm: Pick<AssessmentItem, 'titleAr' | 'titleEn'>): string {
    const isAr = this.langService.isArabic();
    const fallback = isAr ? 'معاينة الامتحان' : 'Assessment';
    return pickLocalizedLabel(isAr, asm.titleAr, asm.titleEn, fallback) || fallback;
  }
}
