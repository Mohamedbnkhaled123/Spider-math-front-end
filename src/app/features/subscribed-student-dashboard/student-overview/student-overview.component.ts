import {
  Component,
  ChangeDetectionStrategy,
  signal,
  computed,
  effect,
  inject,
  OnInit,
  PLATFORM_ID
} from '@angular/core';
import { CommonModule, isPlatformBrowser } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { HttpClient } from '@angular/common/http';
import { AppIconComponent } from '../../../shared/components/app-icon/app-icon.component';
import { ClickOutsideDirective } from '../../../shared/directives/click-outside.directive';
import { ConfirmDialogService } from '../../../core/services/confirm-dialog.service';
import { AuthService, IUserDto } from '../../../core/auth/auth.service';
import { LangService } from '../../../core/seo-theme-i18n/lang.service';
import {
  hasArabicChars as checkArabicChars,
  sanitizeEnglishText as cleanEnglishText,
  pickLocalizedLabel,
  formatLocalizedDuration
} from '../../../core/utils/bilingual-display.util';
import {
  AcademicTermCode,
  curriculumHasTerms,
  findCurriculumByCode,
  findGradeByCode
} from '../../../core/constants/curriculum-tree.constant';
import {
  getUnitMathTheme,
  isUnitContentEmpty,
  COMING_SOON_DATA
} from '../../../core/utils/unit-math-art.util';
import { PublicDiscoveryService } from '../../../core/services/public-discovery.service';
import { EGYPT_GOVERNORATES } from '../../../core/constants/governorates.constant';
import { STUDENT_PRESET_AVATARS, DEFAULT_STUDENT_AVATAR_URL } from '../../../core/constants/student-avatars.constant';
import { SwrCacheService } from '../../../core/services/swr-cache.service';
import { NotificationsService } from '../../../core/services/notifications.service';
import {
  validatePhoneNumber,
  arePhoneNumbersIdentical,
  getPhonePlaceholderByCountry
} from '../../../core/utils/phone-validator.util';
import {
  EnrolledUnitSummary,
  LeaderboardRankEntry,
  StudentNotificationItem,
  StudentLectureItem,
  StudentDueQuizItem,
  StudentCompletedGradeItem
} from './student-overview.models';

/**
 * Spider Math Educational Platform (v2.2)
 * Phase 13: Subscribed Student Overview Component
 * 
 * - Academic Term Switcher (TERM_1 / TERM_2)
 * - Enrolled units & final revisions grid with watch progress
 * - Dynamic XP Progress Ring (Animation 4.4)
 * - Glowing Podium Leaderboard (GET /api/v1/gamification/leaderboard - Animation 4.5)
 * - Notification bell with unread indicator
 * - Profile Editor Modal (Full name, student phone, parent phone, avatar, governorate)
 * - Detailed Lecture Tracker (Watched vs. Pending / Not Watched)
 * - Quizzes & Assessments Tracker (Due quizzes + Graded submissions with teacher feedback)
 */

@Component({
  selector: 'app-student-overview',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, AppIconComponent, ClickOutsideDirective],
  templateUrl: './student-overview.component.html',
  styleUrls: ['./student-overview.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class StudentOverviewComponent implements OnInit {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);
  readonly authService = inject(AuthService);
  readonly langService = inject(LangService);
  readonly confirmDialogService = inject(ConfirmDialogService);
  private readonly discoveryService = inject(PublicDiscoveryService, { optional: true });
  private readonly swrCache = inject(SwrCacheService);
  readonly notificationsService = inject(NotificationsService);

  // Term Switcher Signal (Synchronized with teacher's active term from PublicDiscoveryService / student profile)
  readonly selectedTerm = signal<AcademicTermCode>(
    ((this.discoveryService?.getLandingData() as any)?.activeAcademicTerm as AcademicTermCode) ||
    (this.authService.currentUser()?.academic_term as AcademicTermCode) ||
    'TERM_1'
  );
  readonly isNotificationsOpen = signal<boolean>(false);
  readonly isLoadingLeaderboard = signal<boolean>(false);
  readonly expandedUnitId = signal<string | null>(null);

  // Coming Soon Modal & Toast State (When clicking on empty units)
  readonly showComingSoonModal = signal<boolean>(false);
  readonly comingSoonUnitTitle = signal<string>('');
  readonly toastMessage = signal<string | null>(null);

  getStudentTrackBadgeLabel(): string {
    const user = this.authService.currentUser();
    const isAr = this.langService.isArabic();
    const rawCurr = (user?.curriculum || 'EGYPTIAN').toUpperCase();
    const rawGrade = (user?.grade_level || '').toUpperCase();
    const effectiveCurr = (rawCurr === 'AMERICAN' && /^US_GRADE_\d+$/.test(rawGrade)) ? 'INTERNATIONAL' : rawCurr;
    const currMeta = findCurriculumByCode(effectiveCurr);
    const gradeMeta = rawGrade ? findGradeByCode(effectiveCurr, rawGrade) : undefined;
    const currTitle = currMeta
      ? (isAr ? currMeta.titleAr : currMeta.titleEn)
      : effectiveCurr;
    if (gradeMeta) {
      const gradeTitle = isAr ? (gradeMeta.shortLabelAr || gradeMeta.titleAr) : (gradeMeta.shortLabelEn || gradeMeta.titleEn);
      return `${currTitle} • ${gradeTitle}`;
    }
    return currTitle;
  }

  getUnitMathArt(unit: any, idx: number) {
    return getUnitMathTheme(unit, idx);
  }

  isUnitEmpty(unit: any): boolean {
    return isUnitContentEmpty(unit);
  }

  handleUnitClick(unit: any, event?: Event): void {
    if (this.isUnitEmpty(unit)) {
      if (event) {
        event.preventDefault();
        event.stopPropagation();
      }
      this.triggerComingSoon(unit?.titleAr || unit?.title_ar || unit?.titleEn);
      return;
    }
    // Navigate to unit workspace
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
    this.showComingSoonModal.set(false);
  }

  toggleUnitLectures(unitId: string): void {
    if (this.expandedUnitId() === unitId) {
      this.expandedUnitId.set(null);
    } else {
      this.expandedUnitId.set(unitId);
    }
  }

  // Filter tabs for lectures
  readonly lecturesFilter = signal<'ALL' | 'WATCHED' | 'UNWATCHED'>('ALL');

  // Egypt Governorates
  readonly egyptGovernorates = EGYPT_GOVERNORATES;

  // Preset Avatars for Student Selection (High-Performance WebP Avatars)
  readonly presetAvatars = STUDENT_PRESET_AVATARS;

  // =========================================================================
  // Profile Editor Signals & State
  // =========================================================================
  readonly isProfileModalOpen = signal<boolean>(false);
  readonly editFullName = signal<string>('');
  readonly editPhone = signal<string>('');
  readonly editParentPhone = signal<string>('');
  readonly editCountry = signal<string>('EG');
  readonly editGovernorate = signal<string>('CAIRO');
  readonly editAvatarUrl = signal<string>('');
  readonly isCustomUploadedAvatar = signal<boolean>(false);
  readonly showParentPhoneLockNotice = signal<boolean>(false);
  readonly isSavingProfile = signal<boolean>(false);
  readonly profileErrorMessage = signal<string | null>(null);
  readonly profileSuccessMessage = signal<string | null>(null);

  readonly isEditEgypt = computed<boolean>(() => this.editCountry() === 'EG');
  readonly editPhonePlaceholder = computed<string>(() =>
    getPhonePlaceholderByCountry(this.editCountry())
  );

  // XP Progress Ring Computations (Animation 4.4)
  readonly userTotalXp = computed(() => this.authService.currentUser()?.total_xp ?? 0);
  readonly currentLevel = computed(() => Math.floor(this.userTotalXp() / 500) + 1);
  readonly xpInCurrentLevel = computed(() => this.userTotalXp() % 500);
  readonly xpLevelProgressPct = computed(() => Math.min(100, Math.round((this.xpInCurrentLevel() / 500) * 100)));
  readonly xpRingDashoffset = computed(() => {
    const circumference = 226.19; // 2 * PI * 36
    return circumference - (this.xpLevelProgressPct() / 100) * circumference;
  });

  // =========================================================================
  // Dynamic Real Atlas Signals & Active Grades Check
  // =========================================================================
  readonly isLoadingActiveGrades = signal<boolean>(true);
  readonly activeGrades = signal<string[]>([]);
  readonly currentUserGrade = computed(() => this.authService.currentUser()?.grade_level || 'SEC_3');
  readonly currentUserCurriculum = computed(() => this.authService.currentUser()?.curriculum || 'EGYPTIAN');
  readonly hasAcademicTerms = computed<boolean>(() => curriculumHasTerms(this.currentUserCurriculum()));
  readonly isCurrentGradeActive = computed(() => this.activeGrades().includes(this.currentUserGrade()));
  readonly isLoadingUnits = signal<boolean>(true);

  // Active units catalog (Real from Atlas)
  readonly units = signal<EnrolledUnitSummary[]>([]);

  // Filtered units by selected academic term
  readonly filteredUnits = computed(() => {
    if (!this.hasAcademicTerms()) {
      return this.units();
    }
    const term = this.selectedTerm();
    return this.units().filter(u => u.term === term);
  });

  // Overall watch percentage across current term
  readonly overallWatchPercentage = computed(() => {
    const list = this.filteredUnits();
    if (list.length === 0) return 0;
    const totalLectures = list.reduce((acc, u) => acc + u.totalLectures, 0);
    const completedLectures = list.reduce((acc, u) => acc + u.completedLectures, 0);
    return totalLectures > 0 ? Math.round((completedLectures / totalLectures) * 100) : 0;
  });

  // =========================================================================
  // Detailed Lectures Progress List (المحاضرات اللي شافها واللي لسه مشافهاش - Real from Atlas)
  // =========================================================================
  readonly lectures = signal<StudentLectureItem[]>([]);

  // Filtered lectures computed based on user tab selection
  readonly filteredLectures = computed(() => {
    const filter = this.lecturesFilter();
    const all = this.lectures();
    if (filter === 'WATCHED') {
      return all.filter(l => l.isWatched);
    }
    if (filter === 'UNWATCHED') {
      return all.filter(l => !l.isWatched);
    }
    return all;
  });

  readonly totalLecturesCount = computed(() => this.lectures().length);
  readonly watchedLecturesCount = computed(() => this.lectures().filter(l => l.isWatched).length);
  readonly unwatchedLecturesCount = computed(() => this.lectures().filter(l => !l.isWatched).length);

  // =========================================================================
  // Due Quizzes (الكويزات اللي عليه - Real from Atlas)
  // =========================================================================
  readonly dueQuizzes = signal<StudentDueQuizItem[]>([]);
  private readonly rawAssessmentsList = signal<any[]>([]);
  private readonly allMySubmissions = signal<StudentCompletedGradeItem[]>([]);
  readonly isSubmissionsSynced = signal<boolean>(false);

  readonly activeQuizFilter = signal<'ALL' | 'GENERAL_QUIZ' | 'LECTURE_QUIZ' | 'HOMEWORK' | 'COMPREHENSIVE_EXAM'>('ALL');
  readonly quizCountAll = computed(() => this.dueQuizzes().length);
  readonly quizCountGeneral = computed(() => this.dueQuizzes().filter(q => q.categoryType === 'GENERAL_QUIZ').length);
  readonly quizCountLecture = computed(() => this.dueQuizzes().filter(q => q.categoryType === 'LECTURE_QUIZ').length);
  readonly quizCountHomework = computed(() => this.dueQuizzes().filter(q => q.categoryType === 'HOMEWORK').length);
  readonly quizCountComprehensive = computed(() => this.dueQuizzes().filter(q => q.categoryType === 'COMPREHENSIVE_EXAM').length);

  readonly filteredDueQuizzes = computed(() => {
    const filter = this.activeQuizFilter();
    const list = this.dueQuizzes();
    if (filter === 'ALL') return list;
    return list.filter(q => q.categoryType === filter);
  });

  setQuizFilter(filter: 'ALL' | 'GENERAL_QUIZ' | 'LECTURE_QUIZ' | 'HOMEWORK' | 'COMPREHENSIVE_EXAM'): void {
    this.activeQuizFilter.set(filter);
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

  // =========================================================================
  // Graded Assessments & Teacher Feedback (درجات الطالب وتقييماته - Real from Atlas)
  // =========================================================================
  readonly completedGrades = signal<StudentCompletedGradeItem[]>([]);

  readonly gradedCompletedGrades = computed(() =>
    this.completedGrades().filter(
      g => g.score !== null && g.score !== undefined && g.status !== 'PENDING_REVIEW' && !(g as any).isPending
    )
  );

  readonly gradedCompletedCount = computed(() => this.gradedCompletedGrades().length);

  // Average Quiz Score (excludes pending review / unscored submissions)
  readonly averageScorePercentage = computed(() => {
    const list = this.gradedCompletedGrades();
    if (list.length === 0) return 0;
    const totalAchieved = list.reduce((acc, g) => acc + (g.score || 0), 0);
    const totalPossible = list.reduce((acc, g) => acc + (g.maxScore || 0), 0);
    return totalPossible > 0 ? Math.min(100, Math.round((totalAchieved / totalPossible) * 100)) : 0;
  });

  readonly averageScoreRating = computed(() => {
    if (this.gradedCompletedCount() === 0) {
      return { ar: 'بانتظار التصحيح', en: 'Pending Review', colorClass: 'text-amber-500' };
    }
    const pct = this.averageScorePercentage();
    if (pct >= 85) return { ar: 'ممتاز', en: 'Excellent', colorClass: 'text-emerald-500' };
    if (pct >= 75) return { ar: 'جيد جداً', en: 'Very Good', colorClass: 'text-cyan-500' };
    if (pct >= 65) return { ar: 'جيد', en: 'Good', colorClass: 'text-blue-500' };
    if (pct >= 50) return { ar: 'مقبول', en: 'Fair', colorClass: 'text-amber-500' };
    return { ar: 'يحتاج لتحسين', en: 'Needs Improvement', colorClass: 'text-rose-500' };
  });

  // Animation 4.5 Leaderboard Podiums (Real from Gamification API)
  readonly leaderboard = signal<LeaderboardRankEntry[]>([]);
  readonly topThreePodium = computed(() =>
    this.leaderboard()
      .filter(e => e.rank <= 3)
      .sort((a, b) => a.rank - b.rank)
  );
  readonly currentUserRank = computed(() => this.leaderboard().find(e => e.isCurrentUser));

  // Notifications List (Real from Notifications API, kept in sync with NotificationsService)
  readonly notifications = signal<StudentNotificationItem[]>([]);
  readonly unreadNotificationsCount = computed(
    () => this.notifications().filter(n => !n.isRead).length
  );

  private readonly syncNotificationsEffect = effect(() => {
    const shared = this.notificationsService.notifications();
    if (!shared || shared.length === 0) return;

    const mapped: StudentNotificationItem[] = shared.map((n: any) => {
      const bodyAr = n.body_ar ?? n.message_ar ?? '';
      const bodyEn = n.body_en ?? n.message_en ?? '';
      const createdIso = n.created_at ?? n.createdAt ?? new Date().toISOString();
      const parsedDate = new Date(createdIso);
      const safeTime = Number.isNaN(parsedDate.getTime())
        ? ''
        : parsedDate.toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' });
      return {
        id: n._id,
        titleAr: n.title_ar || '',
        titleEn: this.sanitizeEnglishText(n.title_en, n.title_ar, 'Notification'),
        messageAr: bodyAr,
        messageEn: this.sanitizeEnglishText(bodyEn, bodyAr, ''),
        type: n.alert_category || n.notification_type || 'SYSTEM_BROADCAST',
        timestamp: safeTime,
        createdAtIso: createdIso,
        isRead: !!n.is_read,
        actionUrl: n.action_url === '/dashboard' ? '/student' : (n.action_url || '/student')
      };
    });
    this.notifications.set(mapped);
  });

  ngOnInit(): void {
    if (!isPlatformBrowser(this.platformId)) {
      return;
    }

    const landingRes: any = this.discoveryService?.getLandingData?.();
    const activeTerm = landingRes?.activeAcademicTerm;
    if (activeTerm) {
      this.selectedTerm.set(activeTerm as AcademicTermCode);
    } else if (landingRes && typeof landingRes.subscribe === 'function') {
      landingRes.subscribe({
        next: (data: any) => {
          if (data?.activeAcademicTerm && data.activeAcademicTerm !== this.selectedTerm()) {
            this.selectedTerm.set(data.activeAcademicTerm as AcademicTermCode);
            this.fetchRealStudentData();
            this.fetchRealAssessments();
          }
        },
        error: () => {}
      });
    }

    this.loadActiveGrades();

    const uid = this.authService.currentUser()?._id || 'me';
    const curr = this.currentUserCurriculum();
    const grade = this.currentUserGrade();
    const term = this.selectedTerm();

    // Instant SWR cache restoration (0ms render without zero flash)
    const cachedActiveGrades = this.swrCache.get<string[]>('active_grades_list');
    if (cachedActiveGrades && cachedActiveGrades.length > 0) {
      this.activeGrades.set(cachedActiveGrades);
      this.isLoadingActiveGrades.set(false);
    }
    const unitsKey = `student_units_${uid}_${curr}_${grade}_${term}`;
    const cachedUnits = this.swrCache.get<EnrolledUnitSummary[]>(unitsKey);
    if (cachedUnits && cachedUnits.length > 0) {
      this.units.set(cachedUnits);
      this.isLoadingUnits.set(false);
    }
    const cachedGrades = this.swrCache.get<any[]>(`student_submissions_${uid}`);
    if (cachedGrades && cachedGrades.length > 0) {
      this.allMySubmissions.set(cachedGrades);
      this.completedGrades.set(cachedGrades.filter((s) => !this.isInProgressSubmission(s)));
    }
    const asmsKey = `student_asms_${uid}_${curr}_${grade}_${term}`;
    const cachedAsms = this.swrCache.get<any[]>(asmsKey);
    if (cachedAsms && cachedAsms.length > 0) {
      this.rawAssessmentsList.set(cachedAsms);
    }
    if ((cachedGrades && cachedGrades.length > 0) || (cachedAsms && cachedAsms.length > 0)) {
      this.processDueQuizzes();
    }
    const lbKey = `student_lb_${curr}_${grade}`;
    const cachedLb = this.swrCache.get<LeaderboardRankEntry[]>(lbKey);
    if (cachedLb && cachedLb.length > 0) {
      this.leaderboard.set(cachedLb);
      this.isLoadingLeaderboard.set(false);
    }
    const cachedNotifs = this.swrCache.get<any[]>(`student_notifs_${uid}`);
    if (cachedNotifs && cachedNotifs.length > 0) {
      this.notifications.set(cachedNotifs);
    }

    // Silent background revalidation
    this.fetchRealStudentData();
    this.fetchRealAssessments();
    this.fetchLeaderboard();
    this.fetchRealNotifications();
    this.fetchCompletedGrades();
  }

  private isInProgressSubmission(sub: StudentCompletedGradeItem | any): boolean {
    return Boolean(
      sub &&
        (sub.isInProgress === true ||
          sub.status === 'IN_PROGRESS' ||
          sub.syncQueueStatus === 'IN_PROGRESS' ||
          sub.sync_queue_status === 'IN_PROGRESS')
    );
  }

  fetchCompletedGrades(): void {
    const uid = this.authService.currentUser()?._id || 'me';
    this.http.get<{ success: boolean; data: any[] }>('/api/v1/assessments/my-submissions').subscribe({
      next: (res) => {
        const list = res?.data || [];
        this.allMySubmissions.set(list);
        this.completedGrades.set(list.filter((s) => !this.isInProgressSubmission(s)));
        this.swrCache.set(`student_submissions_${uid}`, list);
        this.isSubmissionsSynced.set(true);
        this.processDueQuizzes();
      },
      error: () => {
        if (!this.swrCache.has(`student_submissions_${uid}`)) {
          this.allMySubmissions.set([]);
          this.completedGrades.set([]);
        }
        this.isSubmissionsSynced.set(true);
        this.processDueQuizzes();
      }
    });
  }

  loadActiveGrades(): void {
    if (this.activeGrades().length === 0) {
      this.isLoadingActiveGrades.set(true);
    }
    this.http.get<{ success: boolean; data: { activeGrades: string[] } }>('/api/v1/public/active-grades').subscribe({
      next: (res) => {
        if (res?.data?.activeGrades && Array.isArray(res.data.activeGrades)) {
          this.activeGrades.set(res.data.activeGrades);
          this.swrCache.set('active_grades_list', res.data.activeGrades);
        }
        this.isLoadingActiveGrades.set(false);
      },
      error: () => {
        this.isLoadingActiveGrades.set(false);
      }
    });
  }

  fetchRealStudentData(): void {
    const uid = this.authService.currentUser()?._id || 'me';
    const curr = this.currentUserCurriculum();
    const grade = this.currentUserGrade();
    const term = this.selectedTerm();
    const unitsKey = `student_units_${uid}_${curr}_${grade}_${term}`;

    if (this.units().length === 0) {
      this.isLoadingUnits.set(true);
    }
    const termQuery = this.hasAcademicTerms() ? `&term=${term}` : '';
    this.http.get<{ success: boolean; data: any[] }>(
      `/api/v1/units?curriculum=${curr}&gradeLevel=${grade}${termQuery}`
    ).subscribe({
      next: (res) => {
        this.isLoadingUnits.set(false);
        const rawApiUnits = res?.data || [];
        const hasExplicitSubFlags = rawApiUnits.some((u: any) => typeof u?.isSubscribed === 'boolean');
        const apiUnits = hasExplicitSubFlags
          ? rawApiUnits.filter((u: any) => u.isSubscribed === true)
          : rawApiUnits;
        if (apiUnits.length === 0) {
          this.units.set([]);
          this.lectures.set([]);
          this.swrCache.set(unitsKey, []);
          return;
        }

        const mappedUnits: EnrolledUnitSummary[] = apiUnits.map((u: any) => ({
          _id: u._id,
          titleAr: u.title_ar,
          titleEn: u.title_en || '',
          descriptionAr: u.description_ar || '',
          descriptionEn: u.description_en || '',
          type: u.package_type || 'STUDY_UNIT',
          curriculum: u.curriculum,
          gradeLevel: u.grade_level,
          term: u.academic_term || 'TERM_1',
          totalLectures: u.lectures_count || 0,
          completedLectures: 0,
          completionPercentage: 0,
          totalQuizzes: u.quizzes_count || 0,
          completedQuizzes: 0,
          accessScope: u.accessScope || (u.access_scope ?? 'FULL'),
          isActive: u.isSubscribed !== undefined ? !!u.isSubscribed : true
        }));
        this.units.set(mappedUnits);
        this.swrCache.set(unitsKey, mappedUnits);

        // Hydrate lectures across all units
        const allLectures: StudentLectureItem[] = [];

        mappedUnits.forEach((u) => {
          this.http.get<{ success: boolean; data: any }>(`/api/v1/units/${u._id}/curriculum-contents`).subscribe({
            next: (cRes) => {
              if (cRes?.data) {
                const rawLectures: any[] = cRes.data.lectures || [];

                const unitLectures = rawLectures.map((lec: any, idx: number) => {
                  const hasVideo = !!(lec.youtube_video_id || lec.youtube_encrypted_id || lec.youtube_url || lec.youtubeUrl || lec.encryptedVideoId);
                  const durMinutes = hasVideo ? (lec.video_duration_sec
                    ? Math.max(1, Math.round(lec.video_duration_sec / 60))
                    : 0) : 0;

                  const lecId = (lec._id || lec.id)?.toString();
                  const item = {
                    id: lecId,
                    order: lec.order_index ?? idx + 1,
                    unitId: u._id,
                    unitTitleAr: u.titleAr,
                    unitTitleEn: this.sanitizeEnglishText(u.titleEn, u.titleAr, 'Course Unit'),
                    titleAr: lec.lecture_title_ar || lec.title_ar,
                    titleEn: (lec.lecture_title_en || lec.title_en || lec.lecture_title_ar || lec.title_ar || '').trim() || `Lecture ${lec.order_index ?? idx + 1}`,
                    durationMinutes: durMinutes,
                    videoDurationSec: hasVideo ? (lec.video_duration_sec || (durMinutes * 60)) : 0,
                    isWatched: !!lec.isCompleted,
                    watchProgressPercentage: hasVideo ? (lec.watchPercentage || 0) : 0,
                    xpReward: lec.xp_reward_on_complete || 50,
                    actionUrl: lecId ? `/student/units/${u._id}?lectureId=${lecId}` : `/student/units/${u._id}`
                  };
                  allLectures.push(item);
                  return item;
                });

                const completedCount = unitLectures.filter(l => l.isWatched).length;
                const totalCount = unitLectures.length;
                const pct = totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0;

                this.units.update(prevUnits =>
                  prevUnits.map(unitItem =>
                    unitItem._id === u._id
                      ? {
                          ...unitItem,
                          totalLectures: totalCount,
                          completedLectures: completedCount,
                          completionPercentage: pct,
                          isActive: !!cRes.data.isSubscribed,
                          subscriptionExpiresAt: cRes.data.subscriptionExpiresAt
                            ? new Date(cRes.data.subscriptionExpiresAt).toLocaleDateString('ar-EG')
                            : undefined,
                          subscriptionExpiresAtIso: cRes.data.subscriptionExpiresAt || undefined,
                          isExpired: cRes.data.isExpired ?? false,
                          lectures: unitLectures
                        }
                      : unitItem
                  )
                );

                this.lectures.set([...allLectures]);
                this.swrCache.set(unitsKey, this.units());
              }
            }
          });
        });
      },
      error: () => {
        this.isLoadingUnits.set(false);
        if (!this.swrCache.has(unitsKey)) {
          this.units.set([]);
          this.lectures.set([]);
        }
      }
    });
  }

  fetchRealNotifications(): void {
    const uid = this.authService.currentUser()?._id || 'me';
    this.http.get<{ success: boolean; data: any }>('/api/v1/notifications?limit=10').subscribe({
      next: (res) => {
        const notifs = res?.data?.notifications || res?.data || [];
        if (Array.isArray(notifs) && notifs.length > 0) {
          const mapped = notifs.map((n: any) => {
            const bodyAr = n.body_ar ?? n.message_ar ?? '';
            const bodyEn = n.body_en ?? n.message_en ?? '';
            const createdIso = n.created_at ?? n.createdAt ?? new Date().toISOString();
            const parsedDate = new Date(createdIso);
            const safeTime = Number.isNaN(parsedDate.getTime())
              ? ''
              : parsedDate.toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' });
            return {
              id: n._id,
              titleAr: n.title_ar || '',
              titleEn: this.sanitizeEnglishText(n.title_en, n.title_ar, 'Notification'),
              messageAr: bodyAr,
              messageEn: this.sanitizeEnglishText(bodyEn, bodyAr, ''),
              type: n.alert_category || n.notification_type || 'SYSTEM_BROADCAST',
              timestamp: safeTime,
              createdAtIso: createdIso,
              isRead: !!n.is_read,
              actionUrl: n.action_url || '/student'
            };
          });
          this.notifications.set(mapped);
          this.swrCache.set(`student_notifs_${uid}`, mapped);
        } else {
          this.notifications.set([]);
        }
      },
      error: () => {
        if (!this.swrCache.has(`student_notifs_${uid}`)) {
          this.notifications.set([]);
        }
      }
    });
  }

  fetchRealAssessments(): void {
    const uid = this.authService.currentUser()?._id || 'me';
    const curr = this.currentUserCurriculum();
    const grade = this.currentUserGrade();
    const term = this.selectedTerm();
    const asmsKey = `student_asms_${uid}_${curr}_${grade}_${term}`;

    // Strictly grade-isolated via backend session auth & filters
    const termQuery = this.hasAcademicTerms() ? `&term=${term}` : '';
    this.http.get<{ success: boolean; data: any }>(
      `/api/v1/assessments?curriculum=${curr}&gradeLevel=${grade}${termQuery}&limit=30`
    ).subscribe({
      next: (res) => {
        const rawList: any[] = Array.isArray(res?.data)
          ? res.data
          : (res?.data?.assessments || []);

        this.rawAssessmentsList.set(rawList);
        this.swrCache.set(asmsKey, rawList);
        this.processDueQuizzes();
      },
      error: () => {
        if (!this.swrCache.has(asmsKey)) {
          this.rawAssessmentsList.set([]);
          this.dueQuizzes.set([]);
        }
      }
    });
  }

  processDueQuizzes(): void {
    const rawList = this.rawAssessmentsList();
    if (!Array.isArray(rawList) || rawList.length === 0) {
      this.dueQuizzes.set([]);
      return;
    }

    const allSubs = this.allMySubmissions().length > 0 ? this.allMySubmissions() : this.completedGrades();
    const completedMap = new Map<string, StudentCompletedGradeItem>();
    const completedAttemptsMap = new Map<string, number>();
    const inProgressMap = new Map<string, StudentCompletedGradeItem>();

    allSubs.forEach((c) => {
      if (this.isInProgressSubmission(c)) {
        if (c.assessmentId && !inProgressMap.has(c.assessmentId)) {
          inProgressMap.set(c.assessmentId, c);
        }
        return;
      }

      if (c.assessmentId) {
        if (!completedMap.has(c.assessmentId)) {
          completedMap.set(c.assessmentId, c);
        }
        completedAttemptsMap.set(c.assessmentId, (completedAttemptsMap.get(c.assessmentId) || 0) + 1);
      }
      if (c.id && !completedMap.has(c.id)) {
        completedMap.set(c.id, c);
      }
    });

    const now = new Date();
    const mapped: StudentDueQuizItem[] = rawList.map((asm: any) => {
      const inProgressMatch = inProgressMap.get(asm._id);
      const match = completedMap.get(asm._id);
      const completedAttemptsCount = completedAttemptsMap.get(asm._id) || (match ? 1 : 0);
      const maxAttempts = asm.max_attempts || asm.maxAttempts || 1;
      const canRetake = match ? (completedAttemptsCount < maxAttempts) : false;

      let dueDateAr = asm.time_limit_minutes ? `${asm.time_limit_minutes} دقيقة` : 'متاح للحل الآن';
      let dueDateEn = asm.time_limit_minutes ? `${asm.time_limit_minutes} min` : 'Available now';
      let isUrgent = false;
      let canStart = true;
      let statusNote: string | undefined = undefined;
      let statusNoteEn: string | undefined = undefined;

      if (inProgressMatch) {
        canStart = true;
        dueDateAr = 'قيد الحل — اضغط للاستكمال';
        dueDateEn = 'In Progress — Resume';
        statusNote = 'لديك محاولة مفتوحة لم تُسلّم بعد';
        statusNoteEn = 'You have an active attempt in progress';
      } else if (match) {
        canStart = canRetake;
        dueDateAr = canRetake
          ? `متاح إعادة المحاولة (${completedAttemptsCount} / ${maxAttempts})`
          : 'تم التسليم بنجاح';
        dueDateEn = canRetake
          ? `Retake available (${completedAttemptsCount} / ${maxAttempts})`
          : 'Submitted Successfully';
        const isPendingMatch = match.status === 'PENDING_REVIEW' || match.score === null || match.score === undefined || (match as any).isPending;
        statusNote = isPendingMatch
          ? 'تم التسليم — في انتظار التصحيح اليدوي'
          : `تم التسليم — الدرجة: ${match.score} / ${match.maxScore}`;
        statusNoteEn = isPendingMatch
          ? 'Submitted — Pending manual grading'
          : `Submitted — Score: ${match.score} / ${match.maxScore}`;
      } else {
        if (asm.available_until) {
          const untilDate = new Date(asm.available_until);
          const diffMs = untilDate.getTime() - now.getTime();
          const diffHours = diffMs / (1000 * 60 * 60);

          if (diffMs < 0) {
            dueDateAr = 'انتهى موعد التسليم';
            dueDateEn = 'Deadline passed';
            canStart = false;
            statusNote = 'انتهى الوقت المحدد لهذا الكويز';
            statusNoteEn = 'Time window has closed for this quiz';
          } else if (diffHours <= 24) {
            isUrgent = true;
            const hoursLeft = Math.max(1, Math.round(diffHours));
            dueDateAr = `ينتهي خلال ${hoursLeft} ساعة`;
            dueDateEn = `Ends in ${hoursLeft}h`;
          } else {
            dueDateAr = `متاح حتى ${untilDate.toLocaleDateString('ar-EG')}`;
            dueDateEn = `Available until ${untilDate.toLocaleDateString('en-US')}`;
          }
        }

        if (asm.available_from) {
          const fromDate = new Date(asm.available_from);
          if (now < fromDate) {
            dueDateAr = `يبدأ: ${fromDate.toLocaleDateString('ar-EG')} ${fromDate.toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' })}`;
            dueDateEn = `Starts: ${fromDate.toLocaleDateString('en-US')} ${fromDate.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })}`;
            canStart = false;
            statusNote = 'لم يحن موعد الكويز';
            statusNoteEn = 'Not open yet';
          }
        }
      }

      let categoryType: 'LECTURE_QUIZ' | 'HOMEWORK' | 'COMPREHENSIVE_EXAM' | 'GENERAL_QUIZ' = 'LECTURE_QUIZ';
      let categoryLabelAr = 'كويز تفاعلي';
      let categoryLabelEn = 'Interactive Quiz';
      let unitTitleAr = '';
      let unitTitleEn = '';

      if (asm.assessment_type === 'COMPREHENSIVE_EXAM' || asm.category === 'FULL_EXAM') {
        categoryType = 'COMPREHENSIVE_EXAM';
        categoryLabelAr = 'امتحان شامل';
        categoryLabelEn = 'Comprehensive Exam';
        unitTitleAr = 'امتحان شامل للمرحلة';
        unitTitleEn = 'Comprehensive Exam';
      } else if (asm.assessment_type === 'HOMEWORK' || asm.category === 'HOMEWORK') {
        categoryType = 'HOMEWORK';
        categoryLabelAr = 'واجب منزلي';
        categoryLabelEn = 'Homework';
        unitTitleAr = asm.unit_package_id?.title_ar || asm.unit_package_id?.title_en || 'واجب الوحدة';
        unitTitleEn = this.sanitizeEnglishText(asm.unit_package_id?.title_en, asm.unit_package_id?.title_ar, 'Unit Homework');
      } else if (!asm.unit_package_id && !asm.lecture_id) {
        categoryType = 'GENERAL_QUIZ';
        categoryLabelAr = 'كويز عام';
        categoryLabelEn = 'General Quiz';
        unitTitleAr = 'كويز عام للمرحلة';
        unitTitleEn = 'General Quiz';
      } else {
        categoryType = 'LECTURE_QUIZ';
        categoryLabelAr = 'كويز درس';
        categoryLabelEn = 'Lesson Quiz';
        unitTitleAr = asm.unit_package_id?.title_ar || asm.unit_package_id?.title_en || 'كويز درس الوحدة';
        unitTitleEn = this.sanitizeEnglishText(asm.unit_package_id?.title_en, asm.unit_package_id?.title_ar, 'Lesson Quiz');
      }

      return {
        id: asm._id,
        titleAr: asm.title_ar,
        titleEn: this.sanitizeEnglishText(asm.title_en, asm.title_ar, categoryLabelEn),
        unitTitleAr,
        unitTitleEn,
        categoryType,
        categoryLabelAr,
        categoryLabelEn,
        questionsCount: asm.questions?.length || 0,
        totalPoints: asm.total_points || (asm.questions?.length ? asm.questions.reduce((sum: number, q: any) => sum + (Number(q.points) || 1), 0) : 20),
        xpReward: asm.xp_reward || 50,
        dueDateAr,
        dueDateEn,
        isUrgent,
        canStart,
        statusNote,
        statusNoteEn,
        assessmentUrl: `/student/assessments/${asm._id}`,
        isCompleted: !inProgressMatch && !!match,
        isInProgress: !!inProgressMatch,
        submissionId: inProgressMatch
          ? (inProgressMatch.submissionId || inProgressMatch.id)
          : (match ? (match.submissionId || match.id) : undefined),
        score: !inProgressMatch && match ? match.score : undefined,
        isPending: !inProgressMatch && match ? (match.isPending || match.status === 'PENDING_REVIEW' || match.score === null) : false,
        maxScore: !inProgressMatch && match ? match.maxScore : undefined,
        feedbackUrl: !inProgressMatch && match ? (match.feedbackUrl || `/student/submissions/${match.submissionId || match.id}/feedback`) : undefined,
        maxAttempts,
        completedAttemptsCount,
        canRetake: !inProgressMatch && canRetake
      };
    });

    this.dueQuizzes.set(mapped);
  }

  fetchLeaderboard(): void {
    const user = this.authService.currentUser();
    const curriculum = user?.curriculum || 'EGYPTIAN';
    const gradeLevel = user?.grade_level || 'SEC_3';
    const currentCode = user?.student_ha_code || 'HA4920';

    this.isLoadingLeaderboard.set(true);
    this.http.get<{ success: boolean; data: { leaderboard: any[] } }>(
      '/api/v1/gamification/leaderboard',
      { params: { curriculum, gradeLevel } }
    ).subscribe({
      next: (res) => {
        this.isLoadingLeaderboard.set(false);
        const apiList = res?.data?.leaderboard;
        if (apiList && apiList.length > 0) {
          const mapped: LeaderboardRankEntry[] = apiList.map((st, idx) => ({
            rank: st.rank || idx + 1,
            studentId: st.studentId || st._id,
            studentName: st.fullName,
            haCode: st.studentCode,
            totalXp: st.totalXp,
            isCurrentUser: st.studentCode === currentCode
          }));

          const userInList = mapped.find(m => m.isCurrentUser);
          if (!userInList && user) {
            mapped.push({
              rank: mapped.length + 1,
              studentId: user._id,
              studentName: user.full_name,
              haCode: currentCode,
              totalXp: user.total_xp ?? 0,
              isCurrentUser: true
            });
          }

          const currentUserEntry = mapped.find(m => m.isCurrentUser);
          if (currentUserEntry && this.authService.currentUser()?.total_xp !== currentUserEntry.totalXp) {
            this.authService.updateCurrentUser({ total_xp: currentUserEntry.totalXp });
          }

          this.leaderboard.set(mapped);
          this.swrCache.set(`student_lb_${curriculum}_${gradeLevel}`, mapped);
        } else if (user) {
          const fallback = [{
            rank: 1,
            studentId: user._id,
            studentName: user.full_name,
            haCode: currentCode,
            totalXp: user.total_xp ?? 0,
            isCurrentUser: true
          }];
          this.leaderboard.set(fallback);
          this.swrCache.set(`student_lb_${curriculum}_${gradeLevel}`, fallback);
        }
      },
      error: () => {
        this.isLoadingLeaderboard.set(false);
      }
    });
  }

  setTerm(term: AcademicTermCode): void {
    this.selectedTerm.set(term);
    this.fetchRealStudentData();
    this.fetchRealAssessments();
  }

  setLecturesFilter(filter: 'ALL' | 'WATCHED' | 'UNWATCHED'): void {
    this.lecturesFilter.set(filter);
  }

  toggleNotifications(): void {
    this.isNotificationsOpen.update(v => !v);
  }

  closeNotifications(): void {
    this.isNotificationsOpen.set(false);
  }

  markAllNotificationsAsRead(): void {
    const uid = this.authService.currentUser()?._id || 'me';
    const updatedList = this.notifications().map(n => ({ ...n, isRead: true }));
    this.notifications.set(updatedList);
    this.swrCache.set(`student_notifs_${uid}`, updatedList);
    this.notificationsService.markAllAsRead().subscribe();
  }

  onStudentNotificationClick(notif: StudentNotificationItem): void {
    this.isNotificationsOpen.set(false);
    if (!notif.isRead) {
      const uid = this.authService.currentUser()?._id || 'me';
      const updatedList = this.notifications().map(n =>
        n.id === notif.id ? { ...n, isRead: true } : n
      );
      this.notifications.set(updatedList);
      this.swrCache.set(`student_notifs_${uid}`, updatedList);
      this.notificationsService.markAsRead(notif.id).subscribe();
    }
  }

  // =========================================================================
  // Student Profile Modal Actions
  // =========================================================================
  openProfileModal(): void {
    const user = this.authService.currentUser();
    this.editFullName.set(user?.full_name || '');
    this.editPhone.set(user?.phone || (user as any)?.phone || '');
    this.editParentPhone.set(user?.parent_phone || (user as any)?.parentPhone || '');
    this.editCountry.set(user?.country || 'EG');
    this.editGovernorate.set(user?.governorate || 'CAIRO');
    const av = user?.avatar_url || (user as any)?.avatarUrl || this.presetAvatars[0].url;
    this.editAvatarUrl.set(av);
    this.isCustomUploadedAvatar.set(av.startsWith('data:image'));
    this.showParentPhoneLockNotice.set(false);
    this.profileErrorMessage.set(null);
    this.profileSuccessMessage.set(null);
    this.isProfileModalOpen.set(true);
  }

  closeProfileModal(): void {
    this.isProfileModalOpen.set(false);
    this.showParentPhoneLockNotice.set(false);
    this.profileErrorMessage.set(null);
    this.profileSuccessMessage.set(null);
  }

  selectAvatar(url: string): void {
    this.editAvatarUrl.set(url);
    this.isCustomUploadedAvatar.set(false);
  }

  onAvatarFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      this.profileErrorMessage.set(
        this.langService.isArabic() ? 'اختر صورة صالحة' : 'Choose a valid image (JPG, PNG, WebP)'
      );
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      this.profileErrorMessage.set(
        this.langService.isArabic() ? 'الحد الأقصى لحجم الصورة 5 ميجابايت' : 'Maximum image size is 5MB'
      );
      return;
    }

    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const size = 300;
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          const minDim = Math.min(img.width, img.height);
          const sx = (img.width - minDim) / 2;
          const sy = (img.height - minDim) / 2;
          ctx.drawImage(img, sx, sy, minDim, minDim, 0, 0, size, size);
          const compressed = canvas.toDataURL('image/jpeg', 0.82);
          this.editAvatarUrl.set(compressed);
          this.isCustomUploadedAvatar.set(true);
          this.profileErrorMessage.set(null);
        }
      };
      img.src = e.target?.result as string;
    };
    reader.readAsDataURL(file);
  }

  clearCustomAvatar(): void {
    this.isCustomUploadedAvatar.set(false);
    this.editAvatarUrl.set(this.presetAvatars[0].url);
  }

  onParentPhoneClick(): void {
    this.showParentPhoneLockNotice.set(true);
  }

  saveProfile(): void {
    const name = this.editFullName().trim();
    const phone = this.editPhone().trim();
    const parentPhone = this.editParentPhone().trim();
    const country = this.editCountry();

    if (!name || name.length < 3) {
      this.profileErrorMessage.set(
        this.langService.isArabic() ? 'اكتب الاسم ثلاثياً' : 'Enter your full name'
      );
      return;
    }

    if (phone) {
      const val = validatePhoneNumber(phone, country);
      if (!val.isValid) {
        this.profileErrorMessage.set(
          this.langService.isArabic() ? `رقم هاتف الطالب: ${val.messageAr}` : `Student phone: ${val.messageEn}`
        );
        return;
      }
    }

    if (parentPhone) {
      const val = validatePhoneNumber(parentPhone, country);
      if (!val.isValid) {
        this.profileErrorMessage.set(
          this.langService.isArabic() ? `رقم هاتف ولي الأمر: ${val.messageAr}` : `Parent phone: ${val.messageEn}`
        );
        return;
      }
    }

    if (phone && parentPhone && arePhoneNumbersIdentical(phone, parentPhone, country)) {
      this.profileErrorMessage.set(
        this.langService.isArabic() ? 'يجب اختلاف رقم ولي الأمر عن الطالب.' : 'Parent phone must differ from student phone.'
      );
      return;
    }

    this.isSavingProfile.set(true);
    this.profileErrorMessage.set(null);
    this.profileSuccessMessage.set(null);

    this.http.patch<{
      success: boolean;
      data: {
        user: any;
      };
    }>('/api/v1/auth/profile', {
      fullName: name,
      phone: phone || undefined,
      parentPhone: parentPhone || undefined,
      country,
      governorate: this.isEditEgypt() ? this.editGovernorate() : null,
      avatarUrl: this.editAvatarUrl() || undefined,
      avatar_url: this.editAvatarUrl() || undefined
    }).subscribe({
      next: (res) => {
        this.isSavingProfile.set(false);
        const updated = res.data?.user;
        if (updated) {
          const resolvedAvatar = updated.avatarUrl || updated.avatar_url || this.editAvatarUrl();
          const haCode = (this.authService.currentUser()?.student_ha_code || '').trim().toUpperCase();
          if (resolvedAvatar && haCode && typeof localStorage !== 'undefined') {
            try { localStorage.setItem('spider_avatar_' + haCode, resolvedAvatar); } catch {}
          }
          const patch: Partial<IUserDto> = {
            full_name: updated.fullName || updated.full_name || name,
            phone: updated.phone || phone,
            parent_phone: updated.parentPhone || updated.parent_phone || parentPhone,
            country: updated.country || country,
            governorate: updated.governorate || this.editGovernorate(),
            avatar_url: resolvedAvatar,
            avatarUrl: resolvedAvatar
          };
          this.authService.updateCurrentUser(patch);
          this.profileSuccessMessage.set(this.langService.isArabic() ? 'تم الحفظ' : 'Saved');
          setTimeout(() => {
            if (this.isProfileModalOpen()) {
              this.closeProfileModal();
            }
          }, 1200);
        }
      },
      error: (err) => {
        this.isSavingProfile.set(false);
        this.profileErrorMessage.set(
          err?.error?.error?.message ||
          err?.error?.message ||
          (this.langService.isArabic() ? 'تعذر الحفظ. تحقق من البيانات.' : 'Could not save. Please check your details.')
        );
      }
    });
  }

  hasArabicChars(value?: string | null): boolean {
    return checkArabicChars(value);
  }

  sanitizeEnglishText(enVal?: string | null, arVal?: string | null, fallback = ''): string {
    return cleanEnglishText(enVal, arVal, fallback);
  }

  pickBilingual(arVal?: string | null, enVal?: string | null, englishFallback = ''): string {
    return pickLocalizedLabel(this.langService.isArabic(), arVal, enVal, englishFallback);
  }

  formatUnitExpiryLabel(unit: EnrolledUnitSummary): string {
    const isAr = this.langService.isArabic();
    if (unit.isExpired) {
      return isAr ? 'الاشتراك منتهي' : 'Subscription Expired';
    }
    if (unit.subscriptionExpiresAtIso) {
      const formatted = new Date(unit.subscriptionExpiresAtIso).toLocaleDateString(isAr ? 'ar-EG' : 'en-US');
      return isAr ? `ساري حتى ${formatted}` : `Valid until ${formatted}`;
    }
    if (unit.subscriptionExpiresAt && unit.subscriptionExpiresAt !== 'ساري' && unit.subscriptionExpiresAt !== 'غير مفعل') {
      if (isAr) return `ساري حتى ${unit.subscriptionExpiresAt}`;
      if (!this.hasArabicChars(unit.subscriptionExpiresAt)) return `Valid until ${unit.subscriptionExpiresAt}`;
    }
    return isAr ? 'اشتراك مفعل' : 'Active Subscription';
  }

  formatNotificationTime(notif: StudentNotificationItem): string {
    const isAr = this.langService.isArabic();
    if (notif.createdAtIso) {
      return new Date(notif.createdAtIso).toLocaleTimeString(isAr ? 'ar-EG' : 'en-US', {
        hour: '2-digit',
        minute: '2-digit'
      });
    }
    if (isAr) return notif.timestamp || '';
    return this.hasArabicChars(notif.timestamp) ? '' : (notif.timestamp || '');
  }

  getGradeBadgeLabel(grade: StudentCompletedGradeItem): string {
    const isAr = this.langService.isArabic();
    const isPending = grade.isPending || grade.status === 'PENDING_REVIEW' || grade.score === null;
    if (isAr) {
      if (grade.gradeLabelAr) {
        return grade.gradeLabelAr.replace(/\s*\([^)]*[A-Za-z][^)]*\)/g, '').trim() || (isPending ? 'في انتظار التصحيح اليدوي' : 'معتمد');
      }
      return isPending ? 'في انتظار التصحيح اليدوي' : 'معتمد';
    }
    if (grade.gradeLabelEn && !this.hasArabicChars(grade.gradeLabelEn)) {
      return grade.gradeLabelEn;
    }
    if (isPending) return 'Pending Manual Review';
    const rawAr = (grade.gradeLabelAr || '').trim();
    if (rawAr.startsWith('ممتاز')) return 'Excellent';
    if (rawAr.startsWith('جيد جداً')) return 'Very Good';
    if (rawAr.startsWith('جيد')) return 'Good';
    if (rawAr.startsWith('يحتاج')) return 'Needs Review';
    return 'Approved';
  }

  getGradedByLabel(grade: StudentCompletedGradeItem): string {
    const isAr = this.langService.isArabic();
    const isPending = grade.isPending || grade.status === 'PENDING_REVIEW' || grade.score === null;
    if (isAr) {
      return grade.gradedByAr || grade.gradedBy || (isPending ? 'في انتظار التصحيح اليدوي' : 'م/ هبة عبدالوهاب');
    }
    if (grade.gradedByEn && !this.hasArabicChars(grade.gradedByEn)) {
      return grade.gradedByEn;
    }
    return isPending ? 'Pending Manual Review' : 'Eng. Heba Abdelwahab';
  }

  getGradedDateLabel(grade: StudentCompletedGradeItem): string {
    const isAr = this.langService.isArabic();
    if (grade.gradedAtIso) {
      return new Date(grade.gradedAtIso).toLocaleDateString(isAr ? 'ar-EG' : 'en-US', { dateStyle: 'medium' });
    }
    if (isAr) return grade.gradedDateAr || '';
    if (grade.gradedDateEn && !this.hasArabicChars(grade.gradedDateEn)) return grade.gradedDateEn;
    return this.hasArabicChars(grade.gradedDateAr) ? '' : (grade.gradedDateAr || '');
  }

  getLeaderboardDisplayName(entry: LeaderboardRankEntry): string {
    const baseName = (entry.studentName || '').replace(/\s*\(أنت\)\s*$/, '').replace(/\s*\(You\)\s*$/, '').trim();
    if (!entry.isCurrentUser) return baseName;
    return this.langService.isArabic() ? `${baseName} (أنت)` : `${baseName} (You)`;
  }

  formatDuration(seconds?: number): string {
    return formatLocalizedDuration(this.langService.isArabic(), seconds);
  }
}
