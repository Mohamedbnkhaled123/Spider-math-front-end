import {
  Component, ChangeDetectionStrategy, effect, signal, computed, inject,
  OnInit, AfterViewInit, OnDestroy, NgZone, PLATFORM_ID
} from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { Router, RouterLink, ActivatedRoute } from '@angular/router';
import { Subscription } from 'rxjs';
import { AppIconComponent } from '../../../shared/components/app-icon/app-icon.component';
import { CurriculumSelectorCardsComponent } from '../../../shared/components/curriculum-selector-cards/curriculum-selector-cards.component';
import { ProtectedYoutubePlayerComponent } from '../../../shared/components/protected-youtube-player/protected-youtube-player.component';
import { ComingSoonModalComponent } from '../../../shared/components/coming-soon-modal/coming-soon-modal.component';
import { ICurriculumSelection } from '../../../shared/components/curriculum-selector-cards/curriculum-selector-cards.models';
import { PublicDiscoveryService } from '../../../core/services/public-discovery.service';
import {
  IPublicLandingData, IScheduleItem, IPricingPackage, IGradeItemData, IHonorBoardItem
} from '../../../core/services/public-discovery.models';
import { LangService } from '../../../core/seo-theme-i18n/lang.service';
import { ThemeService } from '../../../core/seo-theme-i18n/theme.service';
import {
  CurriculumCode, AcademicTermCode, IStageGroupedGrades, curriculumHasTerms, groupGradesByStage
} from '../../../core/constants/curriculum-tree.constant';
import { AuthService } from '../../../core/auth/auth.service';
import { resolveAuthenticatedHomeRoute } from '../../../core/utils/role-route.util';
import { isUnitContentEmpty } from '../../../core/utils/unit-math-art.util';
import { TestimonialsService, TestimonialItem } from '../../../core/services/testimonials.service';
import { PublicTelemetryService } from '../../../core/services/public-telemetry.service';
import { SwrCacheService } from '../../../core/services/swr-cache.service';
import { ViewTransitionService } from '../../../core/services/view-transition.service';
import { UiReloadStateService } from '../../../core/services/ui-reload-state.service';
import { ScrollRestorationService } from '../../../core/services/scroll-restoration.service';
import {
  buildLandingWhatsAppSupportUrl,
  persistLandingUiState,
  readSavedLandingUiState,
  resolveActiveHonorBoardList
} from './landing-home.helper';
import {
  splitHeadlineLines, resolveAnnouncementCopy, resolveTeacherProfileCopy,
  resolveCurriculumSectionCopy, resolvePlacementSectionCopy, resolveScheduleSectionCopy,
  resolvePricingSectionCopy, resolveHallOfFameCopy, resolveTestimonialsSectionCopy
} from './landing-cms-copy.util';
import { LandingPlacementSectionComponent } from './landing-placement-section/landing-placement-section.component';
import { LandingPlacementModalComponent } from './landing-placement-modal/landing-placement-modal.component';
import type { PlacementGulfCode, PlacementIntlDivisionCode } from './landing-placement-modal/landing-placement-modal.models';
import { LandingHallOfFameComponent } from './landing-hall-of-fame/landing-hall-of-fame.component';
import { LandingTestimonialsComponent } from './landing-testimonials/landing-testimonials.component';
import { LandingStudentUnitsComponent } from './landing-student-units/landing-student-units.component';
import { LandingSchedulePricingComponent } from './landing-schedule-pricing/landing-schedule-pricing.component';
import { LandingSocialProofBarComponent } from './landing-social-proof-bar/landing-social-proof-bar.component';
import {
  CURRICULUM_LQIP_PLACEHOLDER_CARDS,
  HERO_VIDEO_POSTER_LQIP,
  SPIDER_MASCOT_CURRICULA_LQIP
} from '../../../shared/constants/branding-lqip.constant';

@Component({
  selector: 'app-landing-home',
  standalone: true,
  imports: [
    RouterLink, AppIconComponent, CurriculumSelectorCardsComponent,
    ProtectedYoutubePlayerComponent, ComingSoonModalComponent, LandingPlacementSectionComponent,
    LandingPlacementModalComponent, LandingHallOfFameComponent, LandingTestimonialsComponent,
    LandingStudentUnitsComponent, LandingSchedulePricingComponent, LandingSocialProofBarComponent
  ],
  templateUrl: './landing-home.component.html',
  styleUrl: './landing-home.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class LandingHomeComponent implements OnInit, AfterViewInit, OnDestroy {
  private readonly discoveryService = inject(PublicDiscoveryService);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly ngZone = inject(NgZone);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  readonly langService = inject(LangService);
  readonly themeService = inject(ThemeService);
  readonly authService = inject(AuthService);
  private readonly testimonialsService = inject(TestimonialsService);
  private readonly publicTelemetry = inject(PublicTelemetryService);
  private readonly swrCache = inject(SwrCacheService);
  private readonly viewTransition = inject(ViewTransitionService);
  private readonly reloadState = inject(UiReloadStateService);
  private readonly scrollRestoration = inject(ScrollRestorationService);
  private hasInitializedReloadSync = false;

  private testimonialsObserver?: IntersectionObserver;
  private hasRequestedTestimonials = false;
  private mascotFloatTimer: ReturnType<typeof setTimeout> | null = null;
  private comingSoonToastTimer: ReturnType<typeof setTimeout> | null = null;
  private windowLoadListener: (() => void) | null = null;

  readonly enableMascotFloat = signal<boolean>(false);

  // Instant inline blurred LQIP previews for @defer @placeholder blocks (zero empty skeleton flash)
  readonly heroVideoPosterLqip = HERO_VIDEO_POSTER_LQIP;
  readonly curriculaMascotLqip = SPIDER_MASCOT_CURRICULA_LQIP;
  readonly curriculumPlaceholderCards = CURRICULUM_LQIP_PLACEHOLDER_CARDS;
  readonly curriculumPlaceholderTopCards = CURRICULUM_LQIP_PLACEHOLDER_CARDS.slice(0, 2);
  readonly curriculumPlaceholderBottomCards = CURRICULUM_LQIP_PLACEHOLDER_CARDS.slice(2, 4);

  // Preserved for existing spec compatibility (landing-home.component.spec.ts)
  readonly mouseX = signal<number>(50);
  readonly mouseY = signal<number>(50);

  // Testimonials State
  readonly testimonials = signal<TestimonialItem[]>([]);
  readonly isLoadingTestimonials = signal<boolean>(false);
  readonly canSubmitTestimonial = computed<boolean>(() =>
    this.authService.isAuthenticated() && (this.authService.isStudent() || this.authService.isParent())
  );

  // Authenticated Student State
  readonly isStudentLoggedIn = computed(() => this.authService.isAuthenticated() && this.authService.isStudent());
  readonly currentStudent = computed(() => this.authService.currentUser());
  readonly studentUnits = signal<any[]>([]);
  readonly isLoadingStudentUnits = signal<boolean>(false);
  readonly showFullCurriculumExplorer = signal<boolean>(false);

  // Coming Soon Modal & Toast State
  readonly showComingSoonModal = signal<boolean>(false);
  readonly comingSoonUnitTitle = signal<string>('');
  readonly toastMessage = signal<string | null>(null);

  // User Selection State
  readonly selectedCurriculum = signal<CurriculumCode>('EGYPTIAN');
  readonly selectedGradeLevel = signal<string>('SEC_3');
  readonly selectedTerm = signal<AcademicTermCode>('TERM_1');

  // Synchronous default landing data prevents LCP/CLS delay during SSR & initial paint
  readonly landingData = signal<IPublicLandingData | null>(this.discoveryService.getDefaultLandingData());
  readonly isLoading = signal<boolean>(true);
  readonly activeAcademicTerm = computed<AcademicTermCode>(() => this.landingData()?.activeAcademicTerm || 'TERM_1');

  // Placement Modal State
  readonly placementCurriculum = signal<CurriculumCode>('EGYPTIAN');
  readonly placementGulfCountry = signal<PlacementGulfCode>('SA');
  readonly placementIntlDivision = signal<PlacementIntlDivisionCode>('AMERICAN_CURRICULUM');
  readonly placementGrade = signal<string>('SEC_3');
  readonly curriculaTracks = this.discoveryService.curriculaTracks;
  readonly isPlacementModalOpen = signal<boolean>(false);
  readonly placementHasTerms = computed<boolean>(() =>
    curriculumHasTerms(this.placementCurriculum(), this.placementGrade(), this.curriculaTracks())
  );
  readonly placementAvailableGrades = computed<readonly IGradeItemData[]>(() => {
    const curr = this.placementCurriculum();
    const subFilter = curr === 'GULF'
      ? this.placementGulfCountry()
      : (curr === 'INTERNATIONAL' ? this.placementIntlDivision() : undefined);
    return this.discoveryService.getAvailableGradesForCurriculum(curr, true, subFilter);
  });
  readonly placementGradeGroups = computed<readonly IStageGroupedGrades<IGradeItemData>[]>(() =>
    groupGradesByStage(this.placementAvailableGrades(), this.langService.isArabic())
  );

  // Hero & About Video URL (consumed by ProtectedYoutubePlayerComponent)
  readonly heroRawVideoUrl = computed<string>(() =>
    this.landingData()?.heroVideoUrl || 'https://www.youtube.com/watch?v=AOtzdDq7vrI'
  );

  // Dynamic CMS Computed Copy
  readonly announcement = computed(() => resolveAnnouncementCopy(this.landingData(), this.langService.isArabic()));
  readonly heroHeadline = computed<string>(() => {
    const data = this.landingData();
    return this.langService.isArabic()
      ? data?.heroHeadlineAr?.trim() || 'التميز الرياضي المتقدم'
      : data?.heroHeadlineEn?.trim() || 'Advanced Mathematics Mastery';
  });
  readonly heroHeadlineLines = computed<string[]>(() => splitHeadlineLines(this.heroHeadline()));
  readonly heroSubheadline = computed<string>(() => {
    const data = this.landingData();
    return this.langService.isArabic()
      ? data?.heroSubheadlineAr?.trim() || 'إعداد جامعي وتميز لطلاب الثانوية العامة والأنظمة الدولية (الثانوية العامة • IGCSE • SAT)'
      : data?.heroSubheadlineEn?.trim() || 'University-Prep & High School Excellence (Thanweya Amma • IGCSE • SAT)';
  });
  readonly heroCtaPrimary = computed<string>(() => {
    const data = this.landingData();
    return this.langService.isArabic()
      ? data?.heroCtaPrimaryAr?.trim() || 'استكشف المناهج'
      : data?.heroCtaPrimaryEn?.trim() || 'Explore Curricula';
  });
  readonly aboutHeadlineLines = computed<string[]>(() => {
    const data = this.landingData();
    const raw = this.langService.isArabic()
      ? data?.aboutHeadlineAr?.trim() || 'تعلم تفاعلي\nالمفاهيم أولاً\nبمنهجية هندسية'
      : data?.aboutHeadlineEn?.trim() || 'Interactive\nConcept-First\nLearning';
    return splitHeadlineLines(raw);
  });
  readonly aboutSectionSubtitle = computed<string>(() => {
    const data = this.landingData();
    return this.langService.isArabic()
      ? data?.teacherBioAr || 'تجربة سينمائية فريدة للتعلم. تمكّن من الرياضيات المتقدمة عبر النمذجة البصرية ثلاثية الأبعاد، التوجيه الذكي اللحظي، وحل المسائل الهندسية التفاعلي.'
      : data?.teacherBioEn || 'Experience a cinematic way to learn. Master advanced mathematics through visualization, instant AI-guided feedback, and active problem-solving.';
  });
  readonly teacherProfile = computed(() => resolveTeacherProfileCopy(this.landingData(), this.langService.isArabic()));
  readonly curriculumSection = computed(() => resolveCurriculumSectionCopy(this.landingData(), this.langService.isArabic()));
  readonly placementSection = computed(() => resolvePlacementSectionCopy(this.landingData(), this.langService.isArabic()));
  readonly placementFeatures = computed<string[]>(() => {
    const s = this.placementSection();
    return [s.feature1, s.feature2, s.feature3].filter(Boolean);
  });
  readonly scheduleSection = computed(() => resolveScheduleSectionCopy(this.landingData(), this.langService.isArabic()));
  readonly schedulesList = computed<IScheduleItem[]>(() => {
    const data = this.landingData();
    return Array.isArray(data?.schedules) ? data.schedules : [];
  });
  readonly pricingSection = computed(() => resolvePricingSectionCopy(this.landingData(), this.langService.isArabic()));
  readonly showPricingPackagesSection = signal<boolean>(false);
  readonly filteredPackages = computed<IPricingPackage[]>(() => {
    const data = this.landingData();
    if (!data || !Array.isArray(data.pricingPackages)) return [];
    const curr = this.selectedCurriculum();
    const list = data.pricingPackages.filter((p) => p.curriculum === curr);
    return list.length > 0 ? list : data.pricingPackages;
  });

  // Honor Board (CMS with fallback defaults)
  readonly activeHonorBoard = computed<IHonorBoardItem[]>(() =>
    resolveActiveHonorBoardList(this.landingData()?.honorBoardList)
  );
  readonly topThree = computed<IHonorBoardItem[]>(() => this.activeHonorBoard().slice(0, 3));
  readonly honorsList = computed<IHonorBoardItem[]>(() => this.activeHonorBoard().slice(3));
  readonly hallOfFameSection = computed(() => resolveHallOfFameCopy(this.landingData(), this.langService.isArabic()));
  readonly testimonialsSection = computed(() => resolveTestimonialsSectionCopy(this.landingData(), this.langService.isArabic()));

  readonly studentBannerNotice = computed<string>(() =>
    this.langService.isArabic() ? 'أنت في الصفحة الرئيسية' : 'You are on the main page'
  );
  readonly studentBannerCta = computed<string>(() =>
    this.langService.isArabic() ? 'لوحة المذاكرة' : 'Dashboard'
  );
  readonly whatsappButtonLabel = computed<string>(() =>
    this.langService.isArabic() ? 'واتساب' : 'WhatsApp'
  );

  constructor() {
    effect(() => {
      const open = this.isPlacementModalOpen();
      const curr = this.placementCurriculum();
      const gulf = this.placementGulfCountry();
      const intl = this.placementIntlDivision();
      const grade = this.placementGrade();
      const explorer = this.showFullCurriculumExplorer();
      if (!this.hasInitializedReloadSync) return;
      persistLandingUiState(this.reloadState, {
        isPlacementModalOpen: open,
        placementCurriculum: curr,
        placementGulfCountry: gulf,
        placementIntlDivision: intl,
        placementGrade: grade,
        showFullCurriculumExplorer: explorer
      });
    });
  }

  ngOnInit(): void {
    const hasPublicViewParam =
      this.route.snapshot.queryParamMap.get('view') === 'public' ||
      this.route.snapshot.queryParamMap.has('preview') ||
      this.route.snapshot.queryParamMap.has('public');

    if (isPlatformBrowser(this.platformId) && !hasPublicViewParam) {
      const homeRoute = resolveAuthenticatedHomeRoute(this.authService);
      if (homeRoute) {
        this.router.navigateByUrl(homeRoute);
        return;
      }
    }

    const student = this.authService.currentUser();
    if (this.authService.isAuthenticated() && student) {
      if (student.curriculum) this.selectedCurriculum.set(student.curriculum as CurriculumCode);
      if (student.grade_level) this.selectedGradeLevel.set(student.grade_level);
      if (student.academic_term) this.selectedTerm.set(student.academic_term as AcademicTermCode);
      this.loadStudentUnits();
    }

    const savedLanding = readSavedLandingUiState(this.reloadState);
    if (savedLanding) {
      if (savedLanding.showFullCurriculumExplorer) this.showFullCurriculumExplorer.set(true);
      if (savedLanding.placementCurriculum) this.placementCurriculum.set(savedLanding.placementCurriculum);
      if (savedLanding.placementGulfCountry) this.placementGulfCountry.set(savedLanding.placementGulfCountry);
      if (savedLanding.placementIntlDivision) this.placementIntlDivision.set(savedLanding.placementIntlDivision);
      if (savedLanding.placementGrade) this.placementGrade.set(savedLanding.placementGrade);
      if (savedLanding.isPlacementModalOpen) {
        this.isPlacementModalOpen.set(true);
        this.scrollRestoration.notifyDynamicViewRestored();
      }
    }
    this.hasInitializedReloadSync = true;

    if (!isPlatformBrowser(this.platformId)) {
      this.isLoading.set(false);
    } else {
      this.publicTelemetry.recordLandingViewOnce();
      const schedulePostLoadWork = () => {
        this.ngZone.run(() => {
          this.discoveryService.getLandingData().subscribe({
            next: (data) => {
              this.landingData.set(data);
              this.isLoading.set(false);
            },
            error: () => this.isLoading.set(false)
          });
        });

        this.mascotFloatTimer = setTimeout(() => {
          this.mascotFloatTimer = null;
          this.ngZone.run(() => this.enableMascotFloat.set(true));
        }, 1500);
      };

      this.ngZone.runOutsideAngular(() => {
        if (typeof document !== 'undefined' && document.readyState === 'complete') {
          schedulePostLoadWork();
        } else if (typeof window !== 'undefined') {
          this.windowLoadListener = () => {
            this.windowLoadListener = null;
            schedulePostLoadWork();
          };
          window.addEventListener('load', this.windowLoadListener, { once: true });
        }
      });
    }

    if (isPlatformBrowser(this.platformId) && typeof IntersectionObserver === 'undefined') {
      this.loadTestimonials();
    }
  }

  ngAfterViewInit(): void {
    if (!isPlatformBrowser(this.platformId) || this.hasRequestedTestimonials) return;
    if (typeof IntersectionObserver === 'undefined') {
      this.loadTestimonials();
      return;
    }

    this.ngZone.runOutsideAngular(() => {
      const target = document.getElementById('testimonials');
      if (!target) {
        this.ngZone.run(() => this.loadTestimonials());
        return;
      }

      this.testimonialsObserver = new IntersectionObserver(
        (entries) => {
          if (entries.some((entry) => entry.isIntersecting)) {
            this.testimonialsObserver?.disconnect();
            this.testimonialsObserver = undefined;
            this.ngZone.run(() => this.loadTestimonials());
          }
        },
        { rootMargin: '300px 0px' }
      );
      this.testimonialsObserver.observe(target);
    });
  }

  ngOnDestroy(): void {
    this.studentUnitsSub?.unsubscribe();
    this.testimonialsObserver?.disconnect();
    this.testimonialsObserver = undefined;
    if (this.mascotFloatTimer !== null) {
      clearTimeout(this.mascotFloatTimer);
      this.mascotFloatTimer = null;
    }
    if (this.comingSoonToastTimer !== null) {
      clearTimeout(this.comingSoonToastTimer);
      this.comingSoonToastTimer = null;
    }
    if (this.windowLoadListener && typeof window !== 'undefined') {
      window.removeEventListener('load', this.windowLoadListener);
      this.windowLoadListener = null;
    }
  }

  onMouseMove(event: MouseEvent): void {
    if (!isPlatformBrowser(this.platformId)) return;
    const rect = (event.currentTarget as HTMLElement).getBoundingClientRect();
    this.mouseX.set(Math.round(((event.clientX - rect.left) / rect.width) * 100));
    this.mouseY.set(Math.round(((event.clientY - rect.top) / rect.height) * 100));
  }

  handleStudentUnitClick(unit: any, event?: Event): void {
    if (isUnitContentEmpty(unit)) {
      if (event) {
        event.preventDefault();
        event.stopPropagation();
      }
      this.triggerComingSoon(unit?.title_ar || unit?.title_en || unit?.titleAr);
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
    if (this.comingSoonToastTimer !== null) clearTimeout(this.comingSoonToastTimer);
    this.comingSoonToastTimer = setTimeout(() => {
      this.comingSoonToastTimer = null;
      if (this.toastMessage() === toast) this.toastMessage.set(null);
    }, 4500);
  }

  closeComingSoonModal(): void {
    this.viewTransition.run(() => this.showComingSoonModal.set(false));
  }

  openPlacementModal(): void {
    this.publicTelemetry.recordLandingEngagedClickOnce();
    this.viewTransition.run(() => {
      this.isPlacementModalOpen.set(true);
      this.syncPlacementGradeSelection();
    });
    this.discoveryService.loadActiveGradesAndTracks().subscribe(() => this.syncPlacementGradeSelection());
  }

  closePlacementModal(): void {
    this.viewTransition.run(() => this.isPlacementModalOpen.set(false));
  }

  startPlacementExam(): void {
    this.publicTelemetry.recordLandingEngagedClickOnce();
    this.isPlacementModalOpen.set(false);
    const curr = this.placementCurriculum();
    const grade = this.placementGrade();
    const queryParams: Record<string, string> = { curriculum: curr, gradeLevel: grade };
    if (curriculumHasTerms(curr, grade, this.curriculaTracks())) queryParams['term'] = this.activeAcademicTerm();
    if (curr === 'GULF') queryParams['countryCode'] = this.placementGulfCountry();
    else if (curr === 'INTERNATIONAL') queryParams['divisionCode'] = this.placementIntlDivision();
    this.router.navigate(['/placement-test'], { queryParams });
  }

  setPlacementCurriculum(curr: CurriculumCode): void {
    this.placementCurriculum.set(curr);
    this.syncPlacementGradeSelection();
  }

  setPlacementGulfCountry(countryCode: PlacementGulfCode): void {
    this.placementGulfCountry.set(countryCode);
    this.syncPlacementGradeSelection();
  }

  setPlacementIntlDivision(divCode: PlacementIntlDivisionCode): void {
    this.placementIntlDivision.set(divCode);
    this.syncPlacementGradeSelection();
  }

  setPlacementGrade(gradeCode: string): void {
    this.placementGrade.set(gradeCode);
  }

  private studentUnitsSub?: Subscription;
  private studentUnitsGeneration = 0;

  loadStudentUnits(): void {
    this.studentUnitsSub?.unsubscribe();
    const generation = ++this.studentUnitsGeneration;
    const hasTerms = curriculumHasTerms(
      this.selectedCurriculum(),
      this.selectedGradeLevel(),
      this.curriculaTracks()
    );
    const effectiveTerm = hasTerms ? this.selectedTerm() : undefined;
    const cacheKey = `pub_units_${this.selectedCurriculum()}|${this.selectedGradeLevel()}|${effectiveTerm || ''}|`;
    const cached = this.swrCache.get<any[]>(cacheKey);
    if (cached && cached.length > 0) {
      this.studentUnits.set(cached);
      this.isLoadingStudentUnits.set(false);
    } else {
      this.isLoadingStudentUnits.set(true);
    }

    this.studentUnitsSub = this.discoveryService
      .getUnitsCatalog(this.selectedCurriculum(), this.selectedGradeLevel(), effectiveTerm)
      .subscribe({
        next: (units) => {
          if (generation !== this.studentUnitsGeneration) return;
          const list = units || [];
          this.studentUnits.set(list);
          this.swrCache.set(cacheKey, list);
          this.isLoadingStudentUnits.set(false);
        },
        error: () => {
          if (generation !== this.studentUnitsGeneration) return;
          if (!this.swrCache.has(cacheKey)) this.studentUnits.set([]);
          this.isLoadingStudentUnits.set(false);
        }
      });
  }

  toggleFullCurriculumExplorer(): void {
    this.viewTransition.run(() => this.showFullCurriculumExplorer.update((v) => !v));
  }

  onCurriculumSelectionChanged(selection: ICurriculumSelection): void {
    if (this.hasInitializedReloadSync) {
      this.publicTelemetry.recordLandingEngagedClickOnce();
    }
    this.selectedCurriculum.set(selection.curriculum);
    this.selectedGradeLevel.set(selection.gradeLevel);
    this.selectedTerm.set(selection.academicTerm);
  }

  scrollToSection(sectionId: string): void {
    this.publicTelemetry.recordLandingEngagedClickOnce();
    if (!isPlatformBrowser(this.platformId)) return;
    const targetId = sectionId === 'curricula-section' ? 'curriculum-section' : sectionId;
    const el = document.getElementById(targetId) || document.getElementById(sectionId);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  openWhatsAppSupport(): void {
    if (!isPlatformBrowser(this.platformId)) return;
    this.publicTelemetry.recordLandingEngagedClickOnce();
    const url = buildLandingWhatsAppSupportUrl(this.landingData()?.whatsappSupportNumber, this.langService.isArabic());
    window.open(url, '_blank', 'noopener,noreferrer');
  }

  loadTestimonials(): void {
    if (this.hasRequestedTestimonials) return;
    this.hasRequestedTestimonials = true;
    this.isLoadingTestimonials.set(true);
    this.testimonialsService.getApprovedTestimonials().subscribe({
      next: (res) => {
        this.testimonials.set(res.data || []);
        this.isLoadingTestimonials.set(false);
      },
      error: () => this.isLoadingTestimonials.set(false)
    });
  }

  private syncPlacementGradeSelection(): void {
    const grades = this.placementAvailableGrades();
    if (grades.length > 0 && !grades.some((g) => g.code === this.placementGrade())) {
      this.placementGrade.set(grades[0].code);
    }
  }
}
