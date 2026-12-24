import {
  Component,
  ChangeDetectionStrategy,
  signal,
  computed,
  inject,
  OnInit,
  OnDestroy,
  PLATFORM_ID
} from '@angular/core';
import { CommonModule, isPlatformBrowser } from '@angular/common';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { Router, RouterLink } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { EMPTY, Subscription, finalize, map, of, switchMap } from 'rxjs';

import { AppIconComponent } from '../../../shared/components/app-icon/app-icon.component';
import { ComingSoonModalComponent } from '../../../shared/components/coming-soon-modal/coming-soon-modal.component';
import { YoutubeSolutionModalComponent } from '../../../shared/components/youtube-solution-modal/youtube-solution-modal.component';
import { AuthService } from '../../../core/auth/auth.service';
import { LangService } from '../../../core/seo-theme-i18n/lang.service';
import { ConfirmDialogService } from '../../../core/services/confirm-dialog.service';
import { UnitsSubscriptionsService } from '../../../core/services/units-subscriptions.service';
import { PublicDiscoveryService } from '../../../core/services/public-discovery.service';
import { IUnitPackageItem } from '../../../core/services/units-subscriptions.models';
import { ITrialLecture, IPlacementReportSummary } from './inactive-dashboard.models';
import {
  CurriculumCode,
  AcademicTermCode,
  curriculumHasTerms,
  findCurriculumByCode,
  findGradeByCode,
  formatCurriculumTermLabel
} from '../../../core/constants/curriculum-tree.constant';
import {
  getUnitMathTheme,
  getUnitMediaCounts,
  isUnitContentEmpty
} from '../../../core/utils/unit-math-art.util';
import {
  hasItemDiscount,
  getItemDiscountPercentage,
  getItemOriginalPriceEgp
} from '../../../core/utils/unit-pricing.util';
import {
  buildUnitSubscriptionWhatsAppLink,
  buildWhatsAppLink
} from '../../../core/utils/whatsapp-link.util';
import {
  extractYoutubeVideoId,
  safeYoutubeEmbedUrl
} from '../../../core/utils/youtube-url.util';
import { SwrCacheService } from '../../../core/services/swr-cache.service';
import { LectureMediaService } from '../../../core/services/lecture-media.service';

@Component({
  selector: 'app-inactive-dashboard',
  standalone: true,
  imports: [
    CommonModule,
    RouterLink,
    AppIconComponent,
    ComingSoonModalComponent,
    YoutubeSolutionModalComponent
  ],
  templateUrl: './inactive-dashboard.component.html',
  styleUrl: './inactive-dashboard.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class InactiveDashboardComponent implements OnInit, OnDestroy {
  readonly authService = inject(AuthService);
  private readonly sanitizer = inject(DomSanitizer);
  readonly langService = inject(LangService);
  private readonly confirmDialogService = inject(ConfirmDialogService);
  private readonly unitsService = inject(UnitsSubscriptionsService);
  private readonly discoveryService = inject(PublicDiscoveryService);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly router = inject(Router);
  private readonly swrCache = inject(SwrCacheService);
  private readonly subs = new Subscription();
  private trialPlaybackSub?: Subscription;

  // Dynamic Contact Channels from CMS
  readonly landingData = toSignal(this.discoveryService.getLandingData(), { initialValue: null });
  readonly teacherWhatsAppNumber = computed(() => {
    return this.landingData()?.whatsappSupportNumber ||
      this.landingData()?.contactChannels?.subscription_whatsapp ||
      this.landingData()?.contactChannels?.support_whatsapp ||
      '';
  });

  activateAndOpenDashboard(): void {
    this.router.navigateByUrl('/student');
  }

  openPlacementDiscussionWhatsApp(): void {
    const rep = this.placementReport();
    const scoreText = rep ? `بنسبة (${rep.percentage}%)` : '';
    const msg = `مرحباً م/ هبة عبدالوهاب، أنا الطالب (${this.studentName()}) كود: (${this.haCode()})، سلمت امتحان تحديد المستوى ${scoreText} وأرغب في معرفة تقييمك لمستواي وتحديد ما أحتاجه والوحدة المناسبة لي.`;
    if (isPlatformBrowser(this.platformId)) {
      window.open(buildWhatsAppLink(this.teacherWhatsAppNumber(), msg), '_blank', 'noopener,noreferrer');
    }
  }

  // Student Profile Data
  readonly student = computed(() => this.authService.currentUser());
  readonly haCode = computed(() => this.student()?.student_ha_code ?? '—');
  readonly studentName = computed(() => this.student()?.full_name ?? (this.langService.isArabic() ? 'طالب سبايدر ماث' : 'Spider Math Student'));
  readonly curriculum = computed<CurriculumCode>(() => (this.student()?.curriculum as CurriculumCode) ?? 'EGYPTIAN');
  readonly gradeLevel = computed<string>(() => this.student()?.grade_level ?? '—');
  readonly hasAcademicTerms = computed<boolean>(() =>
    curriculumHasTerms(this.curriculum(), this.gradeLevel(), this.discoveryService.curriculaTracks())
  );
  readonly term = computed<AcademicTermCode | null>(() =>
    this.hasAcademicTerms() ? ((this.student()?.academic_term as AcademicTermCode) ?? 'TERM_1') : null
  );
  readonly formattedTermLabel = computed<string>(() =>
    formatCurriculumTermLabel({
      curriculum: this.curriculum(),
      gradeLevel: this.gradeLevel(),
      term: this.term(),
      isArabic: this.langService.isArabic(),
      tracks: this.discoveryService.curriculaTracks()
    })
  );

  // UI Interactive States
  readonly isCopied = signal<boolean>(false);
  readonly activeTrialLecture = signal<ITrialLecture | null>(null);
  readonly isLoadingTrialPlayback = signal<boolean>(false);
  readonly unitPackages = signal<IUnitPackageItem[]>([]);
  readonly isLoadingUnits = signal<boolean>(true);
  readonly subscribingUnitId = signal<string | null>(null);

  // Coming Soon Modal & Toast State (When clicking on empty units)
  readonly showComingSoonModal = signal<boolean>(false);
  readonly comingSoonUnitTitle = signal<string>('');
  readonly toastMessage = signal<string | null>(null);

  getUnitMathArt(unit: any, idx: number) {
    return getUnitMathTheme(unit, idx);
  }

  isUnitEmpty(unit: any): boolean {
    return isUnitContentEmpty(unit);
  }

  getUnitMedia(unit: any) {
    return getUnitMediaCounts(unit);
  }

  hasDiscount(unit: any): boolean {
    return hasItemDiscount(unit);
  }

  getDiscountPct(unit: any): number {
    return getItemDiscountPercentage(unit);
  }

  getOriginalPrice(unit: any): number {
    return getItemOriginalPriceEgp(unit);
  }

  handleUnitCardClick(unit: any): void {
    if (this.isUnitEmpty(unit)) {
      this.triggerComingSoon(unit?.title_ar || unit?.title_en);
    }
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

  // Placement Exam Diagnostic Report (Pure Database Driven)
  readonly placementReport = signal<IPlacementReportSummary | null>(null);
  readonly isLoadingPlacement = signal<boolean>(true);

  private readonly lectureMediaService = inject(LectureMediaService);

  // Active Grades check
  readonly activeGrades = signal<string[]>(['SEC_3']);
  readonly isCurrentGradeActive = computed(() => this.activeGrades().includes(this.gradeLevel()));

  // Free Trial Lectures (defaults with real units override)
  readonly trialLectures = signal<ITrialLecture[]>([
    {
      _id: 'trial_lec_1',
      titleAr: 'محاضرة تمهيدية: الأساسيات',
      titleEn: 'Introductory Masterclass: Fundamentals',
      durationMinutes: 45,
      curriculum: 'EGYPTIAN',
      gradeLevel: 'SEC_3',
      academicTerm: 'TERM_1',
      descriptionAr: 'خرائط المنهج واستراتيجيات ديسموس.',
      descriptionEn: 'Syllabus roadmap and Desmos strategies.',
      is_free_trial: true
    },
    {
      _id: 'trial_lec_2',
      titleAr: 'نماذج الامتحانات والبنك الذكي',
      titleEn: 'Practice Exams & Question Bank',
      durationMinutes: 40,
      curriculum: 'EGYPTIAN',
      gradeLevel: 'SEC_3',
      academicTerm: 'TERM_1',
      descriptionAr: 'تدريب على أفكار الاختبارات الرسمية.',
      descriptionEn: 'Practical drills on recurring exam patterns.',
      is_free_trial: true
    }
  ]);

  ngOnInit(): void {
    this.loadActiveGrades();
    this.loadUnitPackages();
    this.loadMyPlacementAttempt();
  }

  ngOnDestroy(): void {
    this.trialPlaybackSub?.unsubscribe();
    this.subs.unsubscribe();
  }

  loadMyPlacementAttempt(): void {
    const cacheKey = 'inactive_my_placement';
    this.isLoadingPlacement.set(true);

    const fetcher$ = this.discoveryService
      .fetchMyPlacementAttemptRaw()
      .pipe(
        switchMap((res) => {
          const attempt = res?.data;
          if (!attempt) {
            if (!this.swrCache.has(cacheKey)) {
              this.placementReport.set(null);
            }
            return EMPTY;
          }

          const scorePct = attempt.scorePercentage ?? attempt.score_percentage ?? 0;
          const correct = attempt.correctCount ?? attempt.correct_count ?? Math.round(scorePct);
          return of<IPlacementReportSummary>({
            score: correct,
            percentage: scorePct,
            academicLevelBadgeAr: `${scorePct}%`,
            academicLevelBadgeEn: `${scorePct}%`,
            strengths: [],
            weaknesses: [],
            teacherRecommendationAr: '',
            teacherRecommendationEn: ''
          });
        }),
        finalize(() => this.isLoadingPlacement.set(false))
      );

    this.subs.add(
      this.swrCache.execute<IPlacementReportSummary>(cacheKey, fetcher$, {
        onData: (summary) => {
          this.placementReport.set(summary);
          this.isLoadingPlacement.set(false);
        },
        onError: () => {
          this.placementReport.set(null);
        }
      })
    );
  }

  loadActiveGrades(): void {
    this.subs.add(
      this.discoveryService.fetchActiveGradesRaw().subscribe({
        next: (res) => {
          if (res?.data?.activeGrades && Array.isArray(res.data.activeGrades)) {
            this.activeGrades.set(res.data.activeGrades);
          }
        }
      })
    );
  }

  loadUnitPackages(): void {
    const activeTerm = this.term();
    const unitsKey = `inactive_units_${this.curriculum()}_${this.gradeLevel()}_${this.hasAcademicTerms() ? (activeTerm || 'TERM_1') : 'TERMLESS'}`;
    this.isLoadingUnits.set(true);

    const fetcher$ = this.unitsService.getUnitsCatalog({
      curriculum: this.curriculum(),
      gradeLevel: this.gradeLevel(),
      ...(this.hasAcademicTerms() && activeTerm ? { term: activeTerm } : {})
    }).pipe(map((units) => units || []));

    this.subs.add(
      this.swrCache.execute<IUnitPackageItem[]>(unitsKey, fetcher$, {
        onData: (list, fromCache) => {
          if (fromCache) {
            if (list.length > 0) {
              this.unitPackages.set(list);
              this.isLoadingUnits.set(false);
            }
            return;
          }
          this.unitPackages.set(list);
          this.isLoadingUnits.set(false);
          this.hydrateFreeTrialLectures(list);
        },
        onError: () => {
          this.unitPackages.set([]);
        },
        onFinally: () => {
          this.isLoadingUnits.set(false);
        }
      })
    );
  }

  private hydrateFreeTrialLectures(list: IUnitPackageItem[]): void {
    if (list.length === 0) return;

    list.forEach(unit => {
      const uId = (unit as any).id || (unit as any)._id;
      this.subs.add(
        this.unitsService.getUnitCurriculumContents(uId).subscribe({
          next: cRes => {
            const lecs = (cRes?.data?.lectures as any[]) || [];
            const freeLecs = lecs.filter((l: any) => l.is_free || l.is_free_trial || l.isFree || l.isFreeTrial);
            if (freeLecs.length > 0) {
              const mapped: ITrialLecture[] = freeLecs.map((fl: any) => {
                const uGrade = (unit as any).grade_level || (unit as any).gradeLevel;
                const uHasTerms = curriculumHasTerms(
                  unit.curriculum,
                  uGrade,
                  this.discoveryService.curriculaTracks()
                );
                return {
                  _id: fl._id || fl.id,
                  titleAr: fl.lecture_title_ar || fl.title_ar,
                  titleEn: fl.lecture_title_en || fl.title_en || '',
                  durationMinutes: fl.video_duration_sec ? Math.round(fl.video_duration_sec / 60) : (fl.duration_minutes || 45),
                  curriculum: unit.curriculum as CurriculumCode,
                  gradeLevel: uGrade,
                  academicTerm: uHasTerms ? ((unit as any).academic_term || (unit as any).term || null) : null,
                  descriptionAr: fl.description_ar || 'حصة تجريبية مجانية.',
                  descriptionEn: fl.description_en || 'Free trial lesson.',
                  is_free_trial: true,
                  hasVideo: fl.hasVideo !== undefined ? Boolean(fl.hasVideo) : Boolean(fl.youtube_video_id || fl.youtube_url || fl.video_duration_sec),
                  videoEmbedId: fl.youtube_video_id || fl.youtube_url || fl.encrypted_video_id || fl.videoEmbedId || ''
                };
              });
              this.trialLectures.update(existing => {
                const existingIds = new Set(existing.map(e => e._id));
                const news = mapped.filter(m => !existingIds.has(m._id));
                return [...news, ...existing];
              });
            }
          }
        })
      );
    });
  }

  copyHaCode(): void {
    const code = this.haCode();
    if (isPlatformBrowser(this.platformId) && navigator.clipboard) {
      navigator.clipboard.writeText(code).then(() => {
        this.isCopied.set(true);
        setTimeout(() => this.isCopied.set(false), 2500);
      });
    }
  }

  openTrialLecture(lecture: ITrialLecture): void {
    this.trialPlaybackSub?.unsubscribe();
    this.trialPlaybackSub = undefined;
    this.activeTrialLecture.set(lecture);

    if (!lecture.videoEmbedId && lecture.hasVideo !== false && lecture._id && !lecture._id.startsWith('trial_')) {
      this.isLoadingTrialPlayback.set(true);
      this.trialPlaybackSub = this.lectureMediaService
        .getSecurePlayback(lecture._id)
        .subscribe({
          next: (res) => {
            if (this.activeTrialLecture()?._id === lecture._id) {
              this.isLoadingTrialPlayback.set(false);
            }
            const videoId = (res?.data?.videoId || '').trim();
            if (!videoId) return;
            this.trialLectures.update((list) =>
              list.map((item) => (item._id === lecture._id ? { ...item, videoEmbedId: videoId } : item))
            );
            if (this.activeTrialLecture()?._id === lecture._id) {
              this.activeTrialLecture.set({ ...lecture, videoEmbedId: videoId });
            }
          },
          error: () => {
            if (this.activeTrialLecture()?._id === lecture._id) {
              this.isLoadingTrialPlayback.set(false);
            }
          }
        });
    } else {
      this.isLoadingTrialPlayback.set(false);
    }
  }

  closeTrialLecture(): void {
    this.trialPlaybackSub?.unsubscribe();
    this.trialPlaybackSub = undefined;
    this.isLoadingTrialPlayback.set(false);
    this.activeTrialLecture.set(null);
  }

  getSafeVideoUrl(videoEmbedId: string): SafeResourceUrl | null {
    return safeYoutubeEmbedUrl(videoEmbedId, this.sanitizer, { autoplay: true });
  }

  extractYoutubeId(input: string): string {
    return extractYoutubeVideoId(input) ?? '';
  }

  subscribeViaWhatsApp(unit: IUnitPackageItem): void {
    this.subscribingUnitId.set(unit._id);
    const isAr = this.langService.isArabic();
    const termLabel = formatCurriculumTermLabel({
      curriculum: unit.curriculum || this.curriculum(),
      gradeLevel: unit.grade_level || this.gradeLevel(),
      term: this.term(),
      isArabic: isAr,
      tracks: this.discoveryService.curriculaTracks(),
      defaultTermIfMissing: true
    }) || null;

    this.unitsService.requestWhatsAppSubscription(unit._id, {
      titleAr: unit.title_ar,
      titleEn: unit.title_en,
      curriculum: unit.curriculum || this.curriculum(),
      gradeLevel: unit.grade_level || this.gradeLevel(),
      termLabel,
      supportPhone: this.teacherWhatsAppNumber(),
      isArabic: isAr
    }).subscribe({
      next: result => {
        this.subscribingUnitId.set(null);
        if (isPlatformBrowser(this.platformId) && result.whatsappUrl) {
          window.open(result.whatsappUrl, '_blank', 'noopener,noreferrer');
        }
      },
      error: () => {
        this.subscribingUnitId.set(null);
        const isAr = this.langService.isArabic();
        const currMeta = findCurriculumByCode(unit.curriculum || this.curriculum());
        const gradeMeta = findGradeByCode(unit.curriculum || this.curriculum(), unit.grade_level || this.gradeLevel());
        const termLabel = formatCurriculumTermLabel({
          curriculum: unit.curriculum || this.curriculum(),
          gradeLevel: unit.grade_level || this.gradeLevel(),
          term: this.term(),
          isArabic: isAr,
          tracks: this.discoveryService.curriculaTracks(),
          defaultTermIfMissing: true
        }) || null;
        const url = buildUnitSubscriptionWhatsAppLink(this.teacherWhatsAppNumber(), {
          unitTitle: isAr ? unit.title_ar : (unit.title_en || unit.title_ar),
          curriculumLabel: currMeta ? (isAr ? currMeta.titleAr : currMeta.titleEn) : this.curriculum(),
          gradeLabel: gradeMeta ? (isAr ? gradeMeta.titleAr : gradeMeta.titleEn) : this.gradeLevel(),
          termLabel,
          studentName: this.studentName(),
          studentCode: this.haCode(),
          isArabic: isAr
        });
        if (isPlatformBrowser(this.platformId)) {
          window.open(url, '_blank', 'noopener,noreferrer');
        }
      }
    });
  }

  openGeneralWhatsAppSupport(): void {
    const msg = `مرحباً م/ هبة عبدالوهاب، أرغب بالاستفسار عن تفعيل باقات منصة سبايدر ماث.\nكود الطالب: ${this.haCode()}\nالاسم: ${this.studentName()}`;
    if (isPlatformBrowser(this.platformId)) {
      window.open(buildWhatsAppLink(null, msg), '_blank', 'noopener,noreferrer');
    }
  }

  async logout(): Promise<void> {
    const confirmed = await this.confirmDialogService.confirm({
      title: this.langService.isArabic() ? 'تسجيل الخروج' : 'Log Out',
      message: this.langService.isArabic()
        ? 'تسجيل الخروج؟'
        : 'Log out of your account?',
      confirmLabel: this.langService.isArabic() ? 'خروج' : 'Log Out',
      cancelLabel: this.langService.isArabic() ? 'إلغاء' : 'Cancel',
      isDestructive: true,
      icon: 'log-out'
    });

    if (confirmed) {
      this.authService.clearSession('/');
    }
  }
}
