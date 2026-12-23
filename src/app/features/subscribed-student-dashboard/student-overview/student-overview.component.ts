import {
  Component,
  ChangeDetectionStrategy,
  effect,
  signal,
  computed,
  inject,
  viewChild,
  OnInit,
  PLATFORM_ID
} from '@angular/core';
import { CommonModule, isPlatformBrowser } from '@angular/common';
import { Router } from '@angular/router';
import { AppIconComponent } from '../../../shared/components/app-icon/app-icon.component';
import { ComingSoonModalComponent } from '../../../shared/components/coming-soon-modal/coming-soon-modal.component';
import { DailyMotivationalBannerComponent } from '../../../shared/components/daily-motivational-banner/daily-motivational-banner.component';
import { XpSourceBreakdownComponent } from '../../../shared/components/xp-source-breakdown/xp-source-breakdown.component';
import { LiveAttendanceCardComponent } from '../../../shared/components/live-attendance-card/live-attendance-card.component';
import { ConfirmDialogService } from '../../../core/services/confirm-dialog.service';
import { AuthService } from '../../../core/auth/auth.service';
import { LangService } from '../../../core/seo-theme-i18n/lang.service';
import { SwrCacheService } from '../../../core/services/swr-cache.service';
import { IStudentXpBreakdown, XpBreakdownService } from '../../../core/services/xp-breakdown.service';
import {
  ILiveAttendanceSummary,
  LiveAttendanceService
} from '../../../core/services/live-attendance.service';
import { IResolvedDailyMessage } from '../../../core/services/analytics.models';
import { StudentAnalyticsService } from '../../../core/services/student-analytics.service';
import { PublicDiscoveryService } from '../../../core/services/public-discovery.service';
import { resolveGradeTitle } from '../../../core/services/curriculum-track-grades.util';
import { resolveLocalDailyMessage } from '../../../core/services/public-discovery.defaults';
import { ViewTransitionService } from '../../../core/services/view-transition.service';
import { UiReloadStateService } from '../../../core/services/ui-reload-state.service';
import { ScrollRestorationService } from '../../../core/services/scroll-restoration.service';
import { pickLocalizedLabel } from '../../../core/utils/bilingual-display.util';
import {
  AcademicTermCode,
  findCurriculumByCode,
  findGradeByCode
} from '../../../core/constants/curriculum-tree.constant';
import { isUnitContentEmpty } from '../../../core/utils/unit-math-art.util';
import { STUDENT_PRESET_AVATARS } from '../../../core/constants/student-avatars.constant';
import {
  EnrolledUnitSummary,
  LeaderboardRankEntry,
  StudentDueQuizItem
} from './student-overview.models';
import { StudentOverviewFacadeService } from './student-overview-facade.service';
import { StudentProfileEditorModalComponent } from './student-profile-editor-modal/student-profile-editor-modal.component';
import { StudentUnitsSectionComponent } from './student-units-section/student-units-section.component';

/**
 * Spider Math Educational Platform (v2.2)
 * Phase 13: Subscribed Student Overview Component (Decomposed Shell)
 */
@Component({
  selector: 'app-student-overview',
  standalone: true,
  imports: [
    CommonModule,
    AppIconComponent,
    ComingSoonModalComponent,
    DailyMotivationalBannerComponent,
    XpSourceBreakdownComponent,
    LiveAttendanceCardComponent,
    StudentProfileEditorModalComponent,
    StudentUnitsSectionComponent
  ],
  providers: [StudentOverviewFacadeService],
  templateUrl: './student-overview.component.html',
  styleUrl: './student-overview.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class StudentOverviewComponent implements OnInit {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly router = inject(Router);
  private readonly swrCache = inject(SwrCacheService);
  readonly facade = inject(StudentOverviewFacadeService);
  private readonly xpBreakdownService = inject(XpBreakdownService);
  private readonly liveAttendanceService = inject(LiveAttendanceService);
  private readonly studentAnalyticsService = inject(StudentAnalyticsService);
  private readonly discoveryService = inject(PublicDiscoveryService);
  readonly authService = inject(AuthService);
  readonly langService = inject(LangService);
  readonly confirmDialogService = inject(ConfirmDialogService);
  private readonly viewTransition = inject(ViewTransitionService);
  private readonly reloadState = inject(UiReloadStateService);
  private readonly scrollRestoration = inject(ScrollRestorationService);
  private hasInitializedReloadSync = false;

  readonly profileModal = viewChild(StudentProfileEditorModalComponent);

  readonly presetAvatars = STUDENT_PRESET_AVATARS;

  // Delegated facade signals (preserves external component contract)
  readonly selectedTerm = this.facade.selectedTerm;
  readonly isLoadingLeaderboard = this.facade.isLoadingLeaderboard;
  readonly isLoadingActiveGrades = this.facade.isLoadingActiveGrades;
  readonly activeGrades = this.facade.activeGrades;
  readonly isLoadingUnits = this.facade.isLoadingUnits;
  readonly units = this.facade.units;
  readonly filteredUnits = this.facade.filteredUnits;
  readonly overallWatchPercentage = this.facade.overallWatchPercentage;
  readonly lectures = this.facade.lectures;
  readonly dueQuizzes = this.facade.dueQuizzes;
  readonly lectureLinkedQuizzes = computed(() =>
    this.dueQuizzes().filter((q) => Boolean(q.lectureId))
  );
  private readonly rawAssessmentsList = this.facade.rawAssessmentsList;
  readonly isSubmissionsSynced = this.facade.isSubmissionsSynced;
  readonly completedGrades = this.facade.completedGrades;
  readonly gradedCompletedCount = this.facade.gradedCompletedCount;
  readonly averageScorePercentage = this.facade.averageScorePercentage;
  readonly averageScoreRating = this.facade.averageScoreRating;
  readonly leaderboard = this.facade.leaderboard;
  readonly topThreePodium = this.facade.topThreePodium;
  readonly currentUserRank = this.facade.currentUserRank;
  readonly hasAcademicTerms = this.facade.hasAcademicTerms;
  readonly isCurrentGradeActive = this.facade.isCurrentGradeActive;

  // Shell UI states
  readonly expandedUnitId = signal<string | null>(null);
  readonly isProfileModalOpen = signal<boolean>(false);
  readonly showComingSoonModal = signal<boolean>(false);
  readonly comingSoonUnitTitle = signal<string>('');
  readonly toastMessage = signal<string | null>(null);
  readonly xpBreakdown = signal<IStudentXpBreakdown | null>(null);
  readonly isLoadingXpBreakdown = signal<boolean>(false);
  readonly isXpBreakdownExpanded = signal<boolean>(false);
  readonly liveAttendance = signal<ILiveAttendanceSummary | null>(null);
  readonly dailyMessage = signal<IResolvedDailyMessage>(resolveLocalDailyMessage());

  // XP Progress Ring Computations (Animation 4.4)
  readonly userTotalXp = computed(() => this.authService.currentUser()?.total_xp ?? 0);
  readonly currentLevel = computed(() => Math.floor(this.userTotalXp() / 500) + 1);
  readonly xpInCurrentLevel = computed(() => this.userTotalXp() % 500);
  readonly xpLevelProgressPct = computed(() => Math.min(100, Math.round((this.xpInCurrentLevel() / 500) * 100)));
  readonly xpRingDashoffset = computed(() => {
    const circumference = 226.19; // 2 * PI * 36
    return circumference - (this.xpLevelProgressPct() / 100) * circumference;
  });

  // Profile modal signal delegates for backward-compatible callers/tests
  editFullName(): string {
    return this.profileModal()?.editFullName() ?? '';
  }

  editAvatarUrl(): string {
    return this.profileModal()?.editAvatarUrl() ?? '';
  }

  isCustomUploadedAvatar(): boolean {
    return this.profileModal()?.isCustomUploadedAvatar() ?? false;
  }

  isSavingProfile(): boolean {
    return this.profileModal()?.isSavingProfile() ?? false;
  }

  toggleXpBreakdown(): void {
    const next = !this.isXpBreakdownExpanded();
    this.isXpBreakdownExpanded.set(next);
    if (next && !this.xpBreakdown()) {
      this.loadXpBreakdown();
    }
  }

  private loadXpBreakdown(): void {
    this.isLoadingXpBreakdown.set(true);
    this.xpBreakdownService.getMyXpBreakdown().subscribe({
      next: (data) => {
        this.xpBreakdown.set(data);
        this.isLoadingXpBreakdown.set(false);
      },
      error: () => {
        this.isLoadingXpBreakdown.set(false);
      }
    });
  }

  private loadLiveAttendance(): void {
    this.liveAttendanceService.getMyLiveAttendance().subscribe((summary) => {
      this.liveAttendance.set(summary);
    });
  }

  private loadDailyMessage(): void {
    this.studentAnalyticsService.getDailyMessage().subscribe((msg) => {
      if (msg && msg.ar && msg.en) {
        this.dailyMessage.set(msg);
      }
    });
  }

  ngOnInit(): void {
    if (!isPlatformBrowser(this.platformId)) {
      return;
    }
    this.loadXpBreakdown();
    this.loadLiveAttendance();
    this.loadDailyMessage();
    const saved = this.reloadState.readReloadViewState<{
      expandedUnitId?: string | null;
      isProfileModalOpen?: boolean;
    }>('student_overview_ui');
    if (saved) {
      if (saved.expandedUnitId) this.expandedUnitId.set(saved.expandedUnitId);
      if (saved.isProfileModalOpen) {
        this.isProfileModalOpen.set(true);
        this.scrollRestoration.notifyDynamicViewRestored();
      }
    }
    this.hasInitializedReloadSync = true;
    this.facade.initialize();
  }

  constructor() {
    effect(() => {
      const expanded = this.expandedUnitId();
      const profileOpen = this.isProfileModalOpen();
      if (!this.hasInitializedReloadSync) return;
      this.reloadState.saveViewState('student_overview_ui', {
        expandedUnitId: expanded,
        isProfileModalOpen: profileOpen
      });
    });
  }

  getStudentTrackBadgeLabel(): string {
    const user = this.authService.currentUser();
    const isAr = this.langService.isArabic();
    const rawCurr = (user?.curriculum || 'EGYPTIAN').toUpperCase();
    const rawGrade = (user?.grade_level || '').toUpperCase();
    const effectiveCurr = (rawCurr === 'AMERICAN' && /^US_GRADE_\d+$/.test(rawGrade)) ? 'INTERNATIONAL' : rawCurr;
    const currMeta = findCurriculumByCode(effectiveCurr);
    const gradeMeta = rawGrade ? findGradeByCode(effectiveCurr, rawGrade) : undefined;
    const currTitle = currMeta ? (isAr ? currMeta.titleAr : currMeta.titleEn) : effectiveCurr;
    if (gradeMeta) {
      const gradeTitle = isAr ? (gradeMeta.shortLabelAr || gradeMeta.titleAr) : (gradeMeta.shortLabelEn || gradeMeta.titleEn);
      return `${currTitle} • ${gradeTitle}`;
    }
    if (rawGrade) {
      const dynamicTitle = resolveGradeTitle(
        effectiveCurr as 'EGYPTIAN' | 'GULF' | 'INTERNATIONAL' | 'AMERICAN',
        rawGrade,
        isAr,
        this.discoveryService.curriculaTracks(),
        this.discoveryService.activeGrades()
      );
      if (dynamicTitle && dynamicTitle.toUpperCase() !== rawGrade) {
        return `${currTitle} • ${dynamicTitle}`;
      }
    }
    return currTitle;
  }

  isUnitEmpty(unit: any): boolean {
    return isUnitContentEmpty(unit);
  }

  handleUnitClick(unit: EnrolledUnitSummary | any, event?: Event): void {
    if (this.isUnitEmpty(unit)) {
      if (event) {
        event.preventDefault();
        event.stopPropagation();
      }
      this.triggerComingSoon(unit?.titleAr || unit?.title_ar || unit?.titleEn);
      return;
    }
    this.router.navigate(['/student/units', unit._id]);
  }

  triggerComingSoon(unitTitle?: string): void {
    const title = unitTitle || (this.langService.isArabic() ? 'الوحدة الدراسية' : 'Study Unit');
    this.comingSoonUnitTitle.set(title);
    this.showComingSoonModal.set(true);
    const toast = this.langService.isArabic()
      ? `قريباً — محتوى "${title}" قيد الإعداد!`
      : `Coming Soon — "${title}" is being prepared!`;
    this.toastMessage.set(toast);
    setTimeout(() => {
      if (this.toastMessage() === toast) {
        this.toastMessage.set(null);
      }
    }, 4500);
  }

  closeComingSoonModal(): void {
    this.viewTransition.run(() => this.showComingSoonModal.set(false));
  }

  toggleUnitLectures(unitId: string): void {
    this.viewTransition.run(() => {
      this.expandedUnitId.set(this.expandedUnitId() === unitId ? null : unitId);
    });
  }

  setTerm(term: AcademicTermCode): void {
    this.facade.setTerm(term);
  }

  fetchCompletedGrades(): void {
    this.facade.fetchCompletedGrades();
  }

  fetchRealStudentData(): void {
    this.facade.fetchRealStudentData();
  }

  fetchRealAssessments(): void {
    this.facade.fetchRealAssessments();
  }

  fetchLeaderboard(): void {
    this.facade.fetchLeaderboard();
  }

  processDueQuizzes(): void {
    this.facade.processDueQuizzes();
  }

  async startQuiz(quiz: StudentDueQuizItem): Promise<void> {
    if (quiz.isInProgress) {
      if (quiz.assessmentUrl.startsWith('/')) {
        this.router.navigateByUrl(quiz.assessmentUrl);
      } else {
        this.router.navigate([quiz.assessmentUrl]);
      }
      return;
    }

    const quizTitle = quiz.titleAr || (quiz as any).title || '';
    const confirmed = await this.confirmDialogService.confirm({
      title: this.langService.isArabic() ? 'بدء الاختبار' : 'Start Exam',
      message: this.langService.isArabic()
        ? `بدء "${quizTitle}" الآن؟ يبدأ الوقت فور الدخول.`
        : `Start "${quizTitle}" now? Timer begins immediately.`,
      confirmLabel: this.langService.isArabic() ? 'ابدأ الآن' : 'Start Now',
      cancelLabel: this.langService.isArabic() ? 'إلغاء' : 'Cancel',
      icon: 'play-circle',
      isDestructive: false
    });

    if (confirmed) {
      if (quiz.assessmentUrl.startsWith('/')) {
        this.router.navigateByUrl(quiz.assessmentUrl);
      } else {
        this.router.navigate([quiz.assessmentUrl]);
      }
    }
  }

  openProfileModal(): void {
    this.viewTransition.run(() => {
      this.profileModal()?.initializeFromCurrentUser();
      this.isProfileModalOpen.set(true);
    });
  }

  closeProfileModal(): void {
    this.viewTransition.run(() => this.isProfileModalOpen.set(false));
  }

  selectAvatar(url: string): void {
    this.profileModal()?.selectAvatar(url);
  }

  saveProfile(): void {
    this.profileModal()?.saveProfile();
  }

  pickBilingual(arVal?: string | null, enVal?: string | null, englishFallback = ''): string {
    return pickLocalizedLabel(this.langService.isArabic(), arVal, enVal, englishFallback);
  }

  getLeaderboardDisplayName(entry: LeaderboardRankEntry): string {
    const baseName = (entry.studentName || '').replace(/\s*\(أنت\)\s*$/, '').replace(/\s*\(You\)\s*$/, '').trim();
    if (!entry.isCurrentUser) return baseName;
    return this.langService.isArabic() ? `${baseName} (أنت)` : `${baseName} (You)`;
  }
}
