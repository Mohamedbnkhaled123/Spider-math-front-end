import {
  Component,
  ChangeDetectionStrategy,
  signal,
  computed,
  effect,
  inject,
  OnInit,
  OnDestroy,
  PLATFORM_ID
} from '@angular/core';
import { registerEscapeKeyHandler } from '../../../shared/utils/escape-key.util';
import { CommonModule, isPlatformBrowser } from '@angular/common';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { StudentAssessmentApiService } from '../services/student-assessment-api.service';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { EMPTY, Subscription, finalize, of, switchMap } from 'rxjs';
import { AppIconComponent } from '../../../shared/components/app-icon/app-icon.component';
import { MathFormulaComponent } from '../../../shared/components/math-formula/math-formula.component';
import { CelebrationModalComponent } from '../../../shared/components/celebration-modal/celebration-modal.component';
import { YoutubeSolutionModalComponent } from '../../../shared/components/youtube-solution-modal/youtube-solution-modal.component';
import { ImageLightboxModalComponent } from '../../../shared/components/image-lightbox-modal/image-lightbox-modal.component';
import { getRandomCelebrationPhrase } from '../../../shared/components/celebration-modal/celebration-messages.data';
import { LangService } from '../../../core/seo-theme-i18n/lang.service';
import { SwrCacheService } from '../../../core/services/swr-cache.service';
import { hasArabicChars, pickLocalizedLabel } from '../../../core/utils/bilingual-display.util';
import { formatLocalDateTimeWithZone } from '../../../shared/utils/format-date.util';
import {
  extractYoutubeVideoId,
  isYoutubeCommunityPost,
  safeYoutubeEmbedUrl
} from '../../../core/utils/youtube-url.util';
import { AuthService } from '../../../core/auth/auth.service';
import { OfflineSyncQueueService } from '../../../core/offline-db/offline-sync-queue.service';
import { SubmissionFeedbackData } from './submission-feedback-viewer.models';
import { FeedbackQuestionReviewListComponent } from './feedback-question-review-list/feedback-question-review-list.component';

/**
 * Spider Math Educational Platform (v2.2)
 * Phase 13: Submission Feedback Viewer Component
 *
 * - Conditional view depending on result_visibility:
 *   * HIDDEN_PENDING_TEACHER: Reassuring pending card while Eng. Heba grades the essay
 *   * PUBLISHED_TO_STUDENT_AND_PARENT: Full MCQ + Essay score breakdown
 * - Renders Eng. Heba Abdel-Wahab's written error_note + direct YouTube solution links
 *   per mistake case (RULES.md Section 5.1: Zero Image Bloat policy).
 * - Zero-Score False Positive Bug Fix: Only display full mark congratulation when
 *   final score equals maximum score and totalPoints > 0.
 */
@Component({
  selector: 'app-submission-feedback-viewer',
  standalone: true,
  imports: [
    CommonModule,
    RouterLink,
    AppIconComponent,
    MathFormulaComponent,
    CelebrationModalComponent,
    YoutubeSolutionModalComponent,
    ImageLightboxModalComponent,
    FeedbackQuestionReviewListComponent
  ],
  templateUrl: './submission-feedback-viewer.component.html',
  styleUrl: './submission-feedback-viewer.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class SubmissionFeedbackViewerComponent implements OnInit, OnDestroy {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly studentAssessmentApi = inject(StudentAssessmentApiService);
  private readonly sanitizer = inject(DomSanitizer);
  readonly langService = inject(LangService);
  private readonly swrCache = inject(SwrCacheService);
  private readonly authService = inject(AuthService);
  private readonly syncQueue = inject(OfflineSyncQueueService);
  private readonly platformId = inject(PLATFORM_ID);
  private feedbackSub?: Subscription;

  readonly isLoading = signal<boolean>(true);
  readonly loadError = signal<string | null>(null);
  readonly isQueuedSync = signal<boolean>(false);
  readonly submissionId = signal<string>('');
  readonly returnToHome = computed<boolean>(() => this.route.snapshot.queryParamMap.get('returnToHome') === 'true');
  readonly isParentViewer = computed<boolean>(() => this.authService.currentUser()?.role === 'PARENT');
  readonly backLink = computed<string>(() =>
    this.returnToHome() ? '/' : this.isParentViewer() ? '/parent' : '/student'
  );
  readonly backLabel = computed<string>(() => {
    const isAr = this.langService.isArabic();
    if (this.returnToHome()) return isAr ? 'الرئيسية' : 'Home';
    if (this.isParentViewer()) return isAr ? 'بوابة ولي الأمر' : 'Parent Portal';
    return isAr ? 'لوحة الطالب' : 'Dashboard';
  });

  constructor() {
    registerEscapeKeyHandler(() => this.onEscapePressed());
    effect(() => {
      const shieldState = this.syncQueue.syncShieldState();
      const currentId = this.submissionId();
      if (this.isQueuedSync() && shieldState === 'SYNCED_ONLINE' && currentId) {
        this.isQueuedSync.set(false);
        this.fetchFeedback(currentId);
      }
    });
  }

  // Celebration / Encouragement Modal State
  readonly isCelebrationOpen = signal<boolean>(false);
  readonly isEncouragementOpen = signal<boolean>(false);
  readonly studentName = computed(() => this.authService.currentUser()?.full_name || 'طالب متميز');
  readonly earnedXp = computed(() => {
    const f = this.feedback();
    return Math.max(50, ((f.finalTotalScore ?? 0)) * 10);
  });

  readonly encouragingPhrase = computed(() => {
    const p = this.scorePercentage();
    const isAr = this.langService ? this.langService.isArabic() : true;
    return getRandomCelebrationPhrase(p, isAr);
  });

  readonly feedback = signal<SubmissionFeedbackData>({
    submissionId: '',
    assessmentId: '',
    unitId: '',
    maxAttempts: 1,
    completedAttemptsCount: 1,
    canRetake: false,
    assessmentTitleAr: 'تقييم دراسي',
    assessmentTitleEn: 'Assessment Feedback',
    unitTitleAr: 'الوحدة الدراسية',
    unitTitleEn: 'Course Unit',
    resultVisibility: 'HIDDEN_PENDING_TEACHER',
    mcqAutoScore: 0,
    essayManualScore: 0,
    finalTotalScore: 0,
    maxScore: 20,
    scorePercentage: 0,
    gradedAt: '',
    hasEssayQuestions: false,
    isReviewExpired: false,
    reviewExpiresAt: null,
    teacherFeedbackNotes: '',
    customMistakeCases: [],
    questionsReview: [],
    essaySolutionImages: []
  });

  readonly activeReviewTab = signal<'ALL_QUESTIONS' | 'MISTAKES_ONLY'>('ALL_QUESTIONS');
  readonly previewImageUrl = signal<string | null>(null);

  readonly isPublished = computed(
    () =>
      !this.feedback().isResultLocked &&
      this.feedback().resultVisibility === 'PUBLISHED_TO_STUDENT_AND_PARENT'
  );

  readonly isResultLocked = computed(() => Boolean(this.feedback().isResultLocked));

  readonly formattedResultLockedUntil = computed(() => {
    const iso = this.feedback().resultLockedUntil;
    if (!iso) return '';
    return formatLocalDateTimeWithZone(iso, this.langService.isArabic(), {
      includeZone: true,
      dateStyle: 'medium',
      timeStyle: 'short'
    });
  });

  readonly canReportIssue = computed(
    () =>
      this.isPublished() &&
      !this.isResultLocked() &&
      !this.isReviewExpired() &&
      Boolean(this.feedback().assessmentId) &&
      this.authService.currentUser()?.role === 'STUDENT'
  );

  readonly canRetake = computed(
    () => !this.isParentViewer() && !!this.feedback().canRetake && !!this.feedback().assessmentId
  );

  readonly remainingAttempts = computed(() =>
    Math.max(0, (this.feedback().maxAttempts || 1) - (this.feedback().completedAttemptsCount || 1))
  );

  readonly isReviewExpired = computed(
    () => !!this.feedback().isReviewExpired
  );

  readonly hasEssayQuestions = computed(
    () => !!this.feedback().hasEssayQuestions
  );

  readonly reviewTimeRemaining = computed(() => {
    const f = this.feedback();
    if (!f.hasEssayQuestions || !f.reviewExpiresAt || f.isReviewExpired) return null;
    const isAr = this.langService.isArabic();
    const diff = new Date(f.reviewExpiresAt).getTime() - Date.now();
    if (diff <= 0) return isAr ? 'انتهت' : 'Expired';
    const hours = Math.floor(diff / (1000 * 60 * 60));
    const days = Math.floor(hours / 24);
    const remainingHours = hours % 24;
    if (days > 0) {
      return isAr ? `${days} يوم و ${remainingHours} ساعة` : `${days}d ${remainingHours}h`;
    }
    return isAr ? `${hours} ساعة` : `${hours}h`;
  });

  readonly formattedGradedAt = computed(() => {
    const f = this.feedback();
    const isAr = this.langService.isArabic();
    if (f.gradedAtIso) {
      return new Date(f.gradedAtIso).toLocaleString(isAr ? 'ar-EG' : 'en-US');
    }
    if (!f.gradedAt) return '';
    if (isAr) return f.gradedAt;
    return hasArabicChars(f.gradedAt) ? '' : f.gradedAt;
  });

  pickText(arVal?: string | null, enVal?: string | null, englishFallback = ''): string {
    return pickLocalizedLabel(this.langService.isArabic(), arVal, enVal, englishFallback);
  }

  readonly totalQuestionsCount = computed(() => this.feedback().questionsReview.length);
  readonly correctQuestionsCount = computed(
    () => this.feedback().questionsReview.filter((q) => q.isCorrect === true).length
  );
  readonly mistakesCount = computed(
    () => this.feedback().customMistakeCases.length || this.feedback().questionsReview.filter((q) => q.isCorrect === false).length
  );
  readonly unlinkedCustomMistakes = computed(
    () => this.feedback().customMistakeCases.filter((m) => !m.questionId)
  );

  readonly scorePercentage = computed(() => {
    const f = this.feedback();
    if (!this.isPublished() || f.finalTotalScore === null || f.finalTotalScore === undefined) return 0;
    return f.maxScore > 0 ? Math.round((f.finalTotalScore / f.maxScore) * 100) : 0;
  });

  readonly isFullMark = computed(() => {
    const f = this.feedback();
    return this.isPublished() && f.finalTotalScore !== null && f.finalTotalScore === f.maxScore && f.maxScore > 0;
  });

  readonly scoreColorClass = computed(() => {
    const p = this.scorePercentage();
    if (p >= 85) return 'text-emerald-500 bg-emerald-500/10 border-emerald-500/20';
    if (p >= 50) return 'text-amber-500 bg-amber-500/10 border-amber-500/20';
    return 'text-rose-500 bg-rose-500/10 border-rose-500/20';
  });

  readonly scoreTextClass = computed(() => {
    const p = this.scorePercentage();
    if (p >= 85) return 'text-emerald-600 dark:text-emerald-400';
    if (p >= 50) return 'text-amber-600 dark:text-amber-400';
    return 'text-rose-600 dark:text-rose-400';
  });

  openImagePreview(url: string): void {
    this.previewImageUrl.set(url);
  }

  closeImagePreview(): void {
    this.previewImageUrl.set(null);
  }

  setReviewTab(tab: 'ALL_QUESTIONS' | 'MISTAKES_ONLY'): void {
    this.activeReviewTab.set(tab);
  }

  ngOnInit(): void {
    const id = this.route.snapshot.paramMap.get('id');
    const isQueued = this.route.snapshot.queryParamMap.get('queued') === 'true';
    if (this.route.snapshot.queryParamMap.get('tab') === 'mistakes') {
      this.activeReviewTab.set('MISTAKES_ONLY');
    }
    if (id) {
      this.submissionId.set(id);
      if (isQueued) {
        this.isQueuedSync.set(true);
        this.isLoading.set(false);
        return;
      }
      this.fetchFeedback(id);
    } else {
      this.isLoading.set(false);
    }
  }

  ngOnDestroy(): void {
    this.feedbackSub?.unsubscribe();
  }

  private normalizeFeedbackData(data: any, fallbackId: string): SubmissionFeedbackData {
    const mappedEssaySolutionImages = (data.essaySolutionImages || []).map((img: any) => ({
      questionId: img.questionId || img.question_id || undefined,
      imageUrl: img.imageUrl,
      rotationDeg: Number(img.rotationDeg ?? img.rotation ?? 0) || 0,
      sizeKb: img.sizeKb
    }));
    const rawQuestionsReview: any[] = data.questionsReview || [];
    const totalEssay = rawQuestionsReview.filter(
      (q: any) => q.questionType === 'ESSAY_PHOTO' || q.questionType === 'ESSAY' || q.question_type === 'ESSAY_PHOTO'
    ).length;
    const hasTaggedImgs = mappedEssaySolutionImages.some((img: any) => Boolean(img.questionId));

    const gradedAtIso = data.gradedAtIso || data.gradedAt || undefined;

    return {
      submissionId: data.submissionId || fallbackId,
      assessmentId: data.assessmentId || '',
      unitId: data.unitId || '',
      maxAttempts: data.maxAttempts ?? 1,
      completedAttemptsCount: data.completedAttemptsCount ?? 1,
      canRetake: data.canRetake ?? false,
      assessmentTitleAr: data.assessmentTitleAr || 'تقييم دراسي',
      assessmentTitleEn: data.assessmentTitleEn || 'Assessment Feedback',
      unitTitleAr: data.unitTitleAr || 'الوحدة الدراسية',
      unitTitleEn: data.unitTitleEn || 'Course Unit',
      resultVisibility: data.resultVisibility || 'HIDDEN_PENDING_TEACHER',
      isResultLocked: Boolean(data.isResultLocked),
      resultLockedUntil: data.resultLockedUntil || data.result_locked_until || null,
      mcqAutoScore: data.isResultLocked ? null : (data.mcqAutoScore ?? 0),
      essayManualScore: data.isResultLocked ? null : (data.essayManualScore ?? 0),
      finalTotalScore: data.isResultLocked ? null : (data.finalTotalScore ?? 0),
      maxScore: data.maxScore ?? 20,
      scorePercentage: data.isResultLocked ? null : (data.scorePercentage ?? 0),
      gradedAt: gradedAtIso
        ? new Date(gradedAtIso).toLocaleString(this.langService.isArabic() ? 'ar-EG' : 'en-US')
        : (data.gradedAt || ''),
      gradedAtIso,
      hasEssayQuestions: data.hasEssayQuestions ?? false,
      isReviewExpired: data.isReviewExpired ?? false,
      reviewExpiresAt: data.reviewExpiresAt || null,
      teacherFeedbackNotes: data.teacherFeedbackNotes || '',
      customMistakeCases: (data.customMistakeCases || []).map((m: any, idx: number) => ({
        questionId: m.questionId,
        questionOrder: m.questionOrder ?? idx + 1,
        questionPromptText: m.questionPromptText || '',
        questionImageUrl: m.questionImageUrl || m.question_image_url || m.imageUrl || null,
        studentTextAnswer: m.studentTextAnswer ?? m.studentAnswerText ?? '',
        correctAnswerText: m.correctAnswerText || '',
        modelAnswerText: m.modelAnswerText || '',
        teacherNote: m.teacherNote || null,
        errorNote: m.errorNote || '',
        youtubeSolutionUrl: m.youtubeSolutionUrl || null
      })),
      questionsReview: rawQuestionsReview.map((q: any, idx: number) => {
        const qType = q.questionType || q.question_type || q.type || 'MCQ';
        const qIdStr = q.questionId ? String(q.questionId) : '';
        const isEssay = qType === 'ESSAY_PHOTO' || qType === 'ESSAY';
        const perQuestionImgs = Array.isArray(q.studentSolutionImages)
          ? q.studentSolutionImages.map((img: any) => ({
              questionId: img.questionId || qIdStr,
              imageUrl: img.imageUrl,
              rotationDeg: Number(img.rotationDeg ?? img.rotation ?? 0) || 0,
              sizeKb: img.sizeKb
            }))
          : mappedEssaySolutionImages.filter((img: any) => {
              if (img.questionId) {
                return String(img.questionId) === qIdStr;
              }
              return !hasTaggedImgs && totalEssay === 1 && isEssay;
            });

        const rawPointsEarned = q.pointsEarned ?? q.awardedPoints;

        return {
          questionId: q.questionId,
          questionOrder: q.questionOrder ?? idx + 1,
          questionType: qType,
          questionText: q.questionText || '',
          questionImageUrl: q.questionImageUrl || q.question_image_url || q.imageUrl || null,
          options: q.options || [],
          ...(Array.isArray(q.optionImageUrls || q.option_image_urls) &&
          (q.optionImageUrls || q.option_image_urls).some(Boolean)
            ? {
                optionImageUrls: (q.optionImageUrls || q.option_image_urls).map((u: unknown) =>
                  typeof u === 'string' && u.trim() ? u.trim() : null
                )
              }
            : {}),
          selectedOptionIndex: q.selectedOptionIndex ?? q.studentSelectedOptionIndex ?? null,
          studentTextAnswer: q.studentTextAnswer ?? q.studentAnswerText ?? '',
          correctOptionIndex: q.correctOptionIndex,
          correctAnswerText: q.correctAnswerText || '',
          modelAnswerText: q.modelAnswerText || '',
          topicKey: q.topicKey || null,
          isCorrect: q.isCorrect,
          points: Number(q.points) || 1,
          pointsEarned:
            rawPointsEarned !== undefined && rawPointsEarned !== null
              ? Number(rawPointsEarned)
              : undefined,
          youtubeSolutionUrl: q.youtubeSolutionUrl || null,
          teacherNote: q.teacherNote || null,
          studentSolutionImages: perQuestionImgs
        };
      }),
      essaySolutionImages: mappedEssaySolutionImages
    };
  }

  fetchFeedback(id: string): void {
    const cacheKey = `sub_feedback_${id}`;
    this.feedbackSub?.unsubscribe();
    this.isLoading.set(true);

    const fetcher$ = this.studentAssessmentApi
      .getSubmissionFeedback(id)
      .pipe(
        switchMap((res) => {
          const data = res?.data || res;
          if (!data) {
            return EMPTY;
          }
          return of(this.normalizeFeedbackData(data, id));
        }),
        finalize(() => this.isLoading.set(false))
      );

    this.feedbackSub = this.swrCache.execute<SubmissionFeedbackData>(cacheKey, fetcher$, {
      onData: (data, fromCache) => {
        const normalized = fromCache ? this.normalizeFeedbackData(data, id) : data;
        this.feedback.set(normalized);
        this.isQueuedSync.set(false);
        this.loadError.set(null);
        this.isLoading.set(false);

        if (!fromCache && this.isPublished() && !this.isParentViewer() && isPlatformBrowser(this.platformId)) {
          const openTierModal = () => {
            if (this.scorePercentage() >= 70) {
              this.isCelebrationOpen.set(true);
            } else {
              this.isEncouragementOpen.set(true);
            }
          };
          try {
            const celebrationKey = `sm_celebration_shown_${id}`;
            if (!sessionStorage.getItem(celebrationKey)) {
              sessionStorage.setItem(celebrationKey, 'true');
              openTierModal();
            }
          } catch {
            openTierModal();
          }
        }
      },
      onError: (err) => {
        void this.syncQueue.hasPendingForAssessment(id).then((hasPending) => {
          if (hasPending) {
            this.isQueuedSync.set(true);
            this.loadError.set(null);
            return;
          }
          console.warn('Failed to load real submission feedback:', err);
          this.loadError.set(err?.error?.error?.message || 'لا يوجد تسليم معتمد.');
        });
      }
    });
  }
  onEscapePressed(): void {
    if (this.previewImageUrl()) {
      this.closeImagePreview();
    }
    if (this.activeInPlatformSolution()) {
      this.closeInPlatformSolution();
    }
  }

  openCelebration(): void {
    if (this.scorePercentage() >= 70) {
      this.isCelebrationOpen.set(true);
    }
  }

  openEncouragementCard(): void {
    if (this.scorePercentage() < 70) {
      this.isEncouragementOpen.set(true);
    }
  }

  closeCelebration(): void {
    this.isCelebrationOpen.set(false);
    this.isEncouragementOpen.set(false);
  }

  onCelebrationReturn(): void {
    this.isCelebrationOpen.set(false);
    this.isEncouragementOpen.set(false);
    this.router.navigate([this.backLink()]);
  }

  onCelebrationReviewAnswers(): void {
    this.isCelebrationOpen.set(false);
    this.isEncouragementOpen.set(false);
  }

  readonly activeInPlatformSolution = signal<{
    rawUrl: string;
    embedUrl?: SafeResourceUrl | null;
    type: 'VIDEO' | 'POST';
    title: string;
  } | null>(null);

  openInPlatformSolution(url: string | null | undefined, title?: string): void {
    if (!url) return;
    const trimmed = url.trim();
    const videoId = extractYoutubeVideoId(trimmed);

    if (videoId) {
      this.activeInPlatformSolution.set({
        rawUrl: trimmed,
        embedUrl: safeYoutubeEmbedUrl(videoId, this.sanitizer, { autoplay: true }),
        type: 'VIDEO',
        title: title || (this.langService.isArabic() ? 'فيديو الحل النموذجي' : 'Video Solution')
      });
    } else {
      this.activeInPlatformSolution.set({
        rawUrl: trimmed,
        embedUrl: null,
        type: 'POST',
        title: title || (this.langService.isArabic() ? 'منشور الحل النموذجي' : 'Post Solution')
      });
    }
  }

  closeInPlatformSolution(): void {
    this.activeInPlatformSolution.set(null);
  }

  isYoutubePost(url?: string | null): boolean {
    return isYoutubeCommunityPost(url);
  }

  openSolutionVideo(url: string | null | undefined): void {
    this.openInPlatformSolution(url);
  }
}
