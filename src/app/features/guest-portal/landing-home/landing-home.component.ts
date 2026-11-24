import {
  Component,
  ChangeDetectionStrategy,
  signal,
  computed,
  inject,
  OnInit,
  AfterViewInit,
  OnDestroy,
  NgZone,
  PLATFORM_ID
} from '@angular/core';
import { CommonModule, isPlatformBrowser } from '@angular/common';
import { Router, RouterLink, ActivatedRoute } from '@angular/router';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { AppIconComponent } from '../../../shared/components/app-icon/app-icon.component';
import { CurriculumSelectorCardsComponent } from '../../../shared/components/curriculum-selector-cards/curriculum-selector-cards.component';
import { ProtectedYoutubePlayerComponent } from '../../../shared/components/protected-youtube-player/protected-youtube-player.component';
import { ICurriculumSelection } from '../../../shared/components/curriculum-selector-cards/curriculum-selector-cards.models';
import { PublicDiscoveryService } from '../../../core/services/public-discovery.service';
import {
  IPublicLandingData,
  IScheduleItem,
  IPricingPackage,
  IPlacementTestResponse,
  IGradeItemData,
  IHonorBoardItem
} from '../../../core/services/public-discovery.models';
import { LangService } from '../../../core/seo-theme-i18n/lang.service';
import { SeoMetaService } from '../../../core/seo-theme-i18n/seo-meta.service';
import { ThemeService } from '../../../core/seo-theme-i18n/theme.service';
import {
  CurriculumCode,
  AcademicTermCode,
  CANONICAL_CURRICULUM_TREE,
  GULF_COUNTRIES_DATA,
  INTERNATIONAL_DIVISIONS_DATA,
  ICurriculumNode,
  IGradeLevelMeta,
  IStageGroupedGrades,
  curriculumHasTerms,
  groupGradesByStage,
  getGulfCountryShortName
} from '../../../core/constants/curriculum-tree.constant';
import { AuthService } from '../../../core/auth/auth.service';
import {
  getUnitMathTheme,
  isUnitContentEmpty
} from '../../../core/utils/unit-math-art.util';
import { TestimonialsService, TestimonialItem } from '../../../core/services/testimonials.service';
import { SwrCacheService } from '../../../core/services/swr-cache.service';
@Component({
  selector: 'app-landing-home',
  standalone: true,
  imports: [
    CommonModule,
    RouterLink,
    AppIconComponent,
    CurriculumSelectorCardsComponent,
    ProtectedYoutubePlayerComponent
  ],
  templateUrl: './landing-home.component.html',
  styleUrl: './landing-home.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class LandingHomeComponent implements OnInit, AfterViewInit, OnDestroy {
  private readonly discoveryService = inject(PublicDiscoveryService);
  private readonly seoMetaService = inject(SeoMetaService);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly ngZone = inject(NgZone);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly sanitizer = inject(DomSanitizer);
  readonly langService = inject(LangService);
  readonly themeService = inject(ThemeService);
  readonly authService = inject(AuthService);
  private readonly testimonialsService = inject(TestimonialsService);
  private readonly swrCache = inject(SwrCacheService);
  private testimonialsObserver?: IntersectionObserver;
  private hasRequestedTestimonials = false;
  private cmsFetchTimer: ReturnType<typeof setTimeout> | null = null;
  private mascotFloatTimer: ReturnType<typeof setTimeout> | null = null;
  private windowLoadListener: (() => void) | null = null;

  readonly enableMascotFloat = signal<boolean>(false);

  // Testimonials State
  readonly testimonials = signal<TestimonialItem[]>([]);
  readonly isLoadingTestimonials = signal<boolean>(false);
  readonly isTestimonialModalOpen = signal<boolean>(false);
  readonly isSubmittingTestimonial = signal<boolean>(false);
  readonly testimonialReviewText = signal<string>('');
  readonly testimonialRating = signal<number>(5);
  readonly testimonialSubmitted = signal<boolean>(false);
  readonly testimonialSubmitError = signal<string | null>(null);

  readonly canSubmitTestimonial = computed<boolean>(() => {
    return this.authService.isAuthenticated() && (this.authService.isStudent() || this.authService.isParent());
  });
  // Authenticated Student State
  readonly isStudentLoggedIn = computed(() => this.authService.isAuthenticated() && this.authService.isStudent());
  readonly currentStudent = computed(() => this.authService.currentUser());
  readonly studentUnits = signal<any[]>([]);
  readonly isLoadingStudentUnits = signal<boolean>(false);
  readonly showFullCurriculumExplorer = signal<boolean>(false);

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

  handleStudentUnitClick(unit: any, event?: Event): void {
    if (this.isUnitEmpty(unit)) {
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
    setTimeout(() => {
      if (this.toastMessage() === toast) {
        this.toastMessage.set(null);
      }
    }, 4500);
  }

  closeComingSoonModal(): void {
    this.showComingSoonModal.set(false);
  }
  // User Selection State
  readonly selectedCurriculum = signal<CurriculumCode>('EGYPTIAN');
  readonly selectedGradeLevel = signal<string>('SEC_3');
  readonly selectedTerm = signal<AcademicTermCode>('TERM_1');
  readonly activeUnitTab = signal<'STUDY_UNIT' | 'FINAL_REVISION'>('STUDY_UNIT');
  // Landing Data Signal (Pre-populated with default structure to prevent announcement banner CLS)
  readonly landingData = signal<IPublicLandingData | null>(this.discoveryService.getDefaultLandingData());
  readonly isLoading = signal<boolean>(true);
  // Active Academic Term from CMS (Set by Admin, applies platform-wide)
  readonly activeAcademicTerm = computed<AcademicTermCode>(() => {
    return this.landingData()?.activeAcademicTerm || 'TERM_1';
  });
  readonly placementCurriculum = signal<CurriculumCode>('EGYPTIAN');
  readonly placementGulfCountry = signal<'SA' | 'QA' | 'AE' | 'KW'>('SA');
  readonly placementIntlDivision = signal<'AMERICAN_CURRICULUM' | 'BRITISH_CURRICULUM'>('AMERICAN_CURRICULUM');
  readonly placementGrade = signal<string>('SEC_3');
  readonly placementTestInfo = signal<IPlacementTestResponse | null>(null);
  readonly isCheckingPlacement = signal<boolean>(false);
  readonly isPlacementModalOpen = signal<boolean>(false);
  readonly canonicalCurricula = CANONICAL_CURRICULUM_TREE;
  readonly gulfCountries = GULF_COUNTRIES_DATA;
  readonly intlDivisions = INTERNATIONAL_DIVISIONS_DATA;
  readonly placementHasTerms = computed<boolean>(() => curriculumHasTerms(this.placementCurriculum()));
  readonly placementAvailableGrades = computed<readonly IGradeItemData[]>(() => {
    const curr = this.placementCurriculum();
    const subFilter = curr === 'GULF'
      ? this.placementGulfCountry()
      : (curr === 'INTERNATIONAL' ? this.placementIntlDivision() : undefined);
    return this.discoveryService.getAvailableGradesForCurriculum(curr, true, subFilter);
  });
  readonly placementGradeGroups = computed<readonly IStageGroupedGrades<IGradeItemData>[]>(() => {
    return groupGradesByStage(this.placementAvailableGrades(), this.langService.isArabic());
  });
  // Hero Video State (Lite YouTube Facade: Unprotected Public Video controlled by Super Admin via CMS)
  readonly isHeroVideoPlaying = signal<boolean>(false);
  readonly heroRawVideoUrl = computed<string>(() => {
    return this.landingData()?.heroVideoUrl || 'https://www.youtube.com/watch?v=AOtzdDq7vrI';
  });
  readonly isHeroYouTube = computed<boolean>(() => {
    const url = this.heroRawVideoUrl();
    return !!(url && (url.includes('youtube.com') || url.includes('youtu.be')));
  });
  readonly heroYoutubeVideoId = computed<string | null>(() => {
    const raw = this.heroRawVideoUrl()?.trim();
    if (!raw) return null;
    return this.extractYouTubeId(raw);
  });
  readonly heroVideoThumbnailUrl = computed<string | null>(() => {
    const id = this.heroYoutubeVideoId();
    return id ? `https://i.ytimg.com/vi_webp/${id}/hqdefault.webp` : null;
  });
  readonly heroVideoSafeEmbedUrl = computed<SafeResourceUrl | null>(() => {
    const raw = this.heroRawVideoUrl()?.trim();
    if (!raw) return null;
    if (this.isHeroYouTube()) {
      const videoId = this.heroYoutubeVideoId();
      if (videoId) {
        return this.sanitizer.bypassSecurityTrustResourceUrl(
          `https://www.youtube-nocookie.com/embed/${videoId}?autoplay=1&rel=0&modestbranding=1&playsinline=1`
        );
      }

    }

    return this.sanitizer.bypassSecurityTrustResourceUrl(raw);
  });
  playHeroPromoVideo(): void {
    this.isHeroVideoPlaying.set(true);
  }

  // Phase 2.2: Interactive Video Showcase & Chapters
  readonly activeVideoChapter = signal<number>(2);
  readonly videoChapters = computed(() => {
    const isAr = this.langService.isArabic();
    return [
      { id: 1, label: isAr ? 'الفصل 1' : 'Chapter 1', title: isAr ? 'الأسس والمفاهيم' : 'Core Foundations' },
      { id: 2, label: isAr ? 'الفصل 2' : 'Chapter 2', title: isAr ? 'النمذجة البصرية' : 'Visual Models' },
      { id: 3, label: isAr ? 'الفصل 3' : 'Chapter 3', title: isAr ? 'المنحنيات التفاعلية' : 'Interactive Curves' },
      { id: 4, label: isAr ? 'الفصل 4' : 'Chapter 4', title: isAr ? 'حل مسائل الامتحانات' : 'Exam Problem Solving' },
      { id: 5, label: isAr ? 'الفصل 5' : 'Chapter 5', title: isAr ? 'التوجيه الذكي اللحظي' : 'AI Mastery Guidance' },
    ];
  });
  selectVideoChapter(chapterId: number): void {
    this.activeVideoChapter.set(chapterId);
  }

  readonly aboutSectionBadge = computed<string>(() => {
    return this.langService.isArabic()
      ? 'عن منصة Spider Math'
      : 'About Spider Math';
  });
  readonly aboutSectionSubtitle = computed<string>(() => {
    const data = this.landingData();
    const isAr = this.langService.isArabic();
    if (isAr) {
      return data?.teacherBioAr || 'تجربة سينمائية فريدة للتعلم. تمكّن من الرياضيات المتقدمة عبر النمذجة البصرية ثلاثية الأبعاد، التوجيه الذكي اللحظي، وحل المسائل الهندسية التفاعلي.';
    }

    return data?.teacherBioEn || 'Experience a cinematic way to learn. Master advanced mathematics through visualization, instant AI-guided feedback, and active problem-solving.';
  });
  private extractYouTubeId(url: string): string | null {
    if (!url) return null;
    const clean = url.trim();
    if (/^[\w-]{11}$/.test(clean)) {
      return clean;
    }

    const patterns = [
      /(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/|youtube\.com\/shorts\/)([\w-]{11})/,
      /(?:youtube-nocookie\.com\/(?:embed\/|v\/|shorts\/|watch\?v=))([\w-]{11})/
    ];
    for (const pattern of patterns) {
      const match = clean.match(pattern);
      if (match && match[1]) {
        return match[1];
      }

    }

    return null;
  }

  // Mouse coordinates for interactive Cartesian Spotlight (Animation 4.1)
  readonly mouseX = signal<number>(50);
  readonly mouseY = signal<number>(50);
  // Dynamic CMS computed properties
  readonly isCustomHeadline = computed<boolean>(() => {
    const data = this.landingData();
    return this.langService.isArabic()
      ? !!data?.heroHeadlineAr
      : !!data?.heroHeadlineEn;
  });
  readonly heroHeadline = computed<string>(() => {
    const data = this.landingData();
    if (this.langService.isArabic()) {
      return data?.heroHeadlineAr?.trim() || 'التميز الرياضي المتقدم';
    }

    return data?.heroHeadlineEn?.trim() || 'Advanced Mathematics Mastery';
  });
  readonly heroHeadlineLines = computed<string[]>(() => {
    return this.heroHeadline()
      .split(/\r?\n/)
      .map(line => line.trim())
      .filter(Boolean);
  });
  readonly heroSubheadline = computed<string>(() => {
    const data = this.landingData();
    if (this.langService.isArabic()) {
      return data?.heroSubheadlineAr?.trim() || 'إعداد جامعي وتميز لطلاب الثانوية العامة والأنظمة الدولية (الثانوية العامة • IGCSE • SAT)';
    }

    return data?.heroSubheadlineEn?.trim() || 'University-Prep & High School Excellence (Thanweya Amma • IGCSE • SAT)';
  });
  readonly aboutHeadlineLines = computed<string[]>(() => {
    const data = this.landingData();
    const raw = this.langService.isArabic()
      ? (data?.aboutHeadlineAr?.trim() || 'تعلم تفاعلي\nالمفاهيم أولاً\nبمنهجية هندسية')
      : (data?.aboutHeadlineEn?.trim() || 'Interactive\nConcept-First\nLearning');
    return raw
      .split(/\r?\n/)
      .map(line => line.trim())
      .filter(Boolean);
  });
  readonly academicYearText = computed<string>(() => {
    const year = this.landingData()?.activeAcademicYear || '2026 / 2027';
    if (this.langService.isArabic()) {
      return `العام الأكاديمي ${year} متاح الآن — بإشراف م/ هبة عبدالوهاب`;
    }

    return `Academic Year ${year} Open — Supervised by Eng. Heba Abdel-Wahab`;
  });
  readonly announcement = computed<{ text: string; isActive: boolean }>(() => {
    const data = this.landingData();
    const isAr = this.langService.isArabic();
    const rawText = isAr ? data?.announcementBannerText : data?.announcementBannerTextEn;
    const text = rawText !== undefined
      ? rawText.trim()
      : (isAr
        ? '✦ خصم 20% لفترة محدودة على اشتراك باقات الترم الأول بمناسبة تدشين المنصة ✦'
        : '✦ 20% Limited Discount on Term 1 Master Packages for Platform Launch ✦');
    return {
      text,
      isActive: !!(data?.isAnnouncementActive && text)
    };
  });
  readonly heroBadge = computed<string>(() => {
    const data = this.landingData();
    if (this.langService.isArabic()) {
      return data?.heroBadgeAr !== undefined
        ? data.heroBadgeAr.trim()
        : 'Spider Math✦ المنظومة الهندسية الرائدة';
    }
    return data?.heroBadgeEn !== undefined
      ? data.heroBadgeEn.trim()
      : 'Spider Math✦ Engineering Excellence';
  });
  readonly heroCtaPrimary = computed<string>(() => {
    const data = this.landingData();
    return this.langService.isArabic()
      ? (data?.heroCtaPrimaryAr?.trim() || 'استكشف المناهج')
      : (data?.heroCtaPrimaryEn?.trim() || 'Explore Curricula');
  });
  readonly heroCtaSecondary = computed<string>(() => {
    const data = this.landingData();
    if (this.langService.isArabic()) {
      return data?.heroCtaSecondaryAr !== undefined
        ? data.heroCtaSecondaryAr.trim()
        : 'امتحان تحديد المستوى المجاني';
    }
    return data?.heroCtaSecondaryEn !== undefined
      ? data.heroCtaSecondaryEn.trim()
      : 'Free Placement Test';
  });
  readonly teacherProfile = computed(() => {
    const data = this.landingData();
    const isAr = this.langService.isArabic();
    const bio = data?.teacherBio;
    return {
      name: isAr
        ? (data?.teacherNameAr || bio?.nameAr || 'المهندسة / هبة عبدالوهاب')
        : (data?.teacherNameEn || bio?.nameEn || 'Eng. Heba Abdel-Wahab'),
      title: isAr
        ? (data?.teacherTitleAr || bio?.titleAr || 'كبير محاضري الرياضيات للشهادات العامة والدولية وخبير الدبلومة الأمريكية و Desmos')
        : (data?.teacherTitleEn || bio?.titleEn || 'Principal Mathematics Educator, American Diploma & Desmos Graphing Specialist'),
      bio: isAr
        ? (data?.teacherBioAr || bio?.bioAr || 'خبرة تزيد عن 14 عاماً في تدريس وتبسيط مناهج الرياضيات المصرية والخليجية والدولية (IGCSE) والدبلومة الأمريكية (SAT/EST/ACT). متخصصة في توظيف حاسبة ديسموس البيانية وحل المسائل الهندسية المعقدة بأسهل الطرق.')
        : (data?.teacherBioEn || bio?.bioEn || 'Over 14 years of excellence in teaching Egyptian, Gulf, IGCSE, and American Diploma Mathematics with deep interactive mastery of the Desmos Graphing Calculator.'),
      qualifications: isAr
        ? ((data?.teacherQualificationsAr && data.teacherQualificationsAr.length > 0)
            ? data.teacherQualificationsAr
            : (bio?.qualifications || [
                'بكالوريوس هندسة — جامعة القاهرة مع مرتبة الشرف',
                'خبير معتمد ومحاضر دولي في حاسبة Desmos البيانية المتقدمة',
                'مدرب معتمد لاختبارات الـ SAT I/II و EST I/II و ACT Math',
                'أعلى نسب تفوق في الثانوية العامة والشهادة الإعدادية لسنوات متتالية'
              ]))
        : ((data?.teacherQualificationsEn && data.teacherQualificationsEn.length > 0)
            ? data.teacherQualificationsEn
            : [
                'B.Sc. in Engineering — Cairo University with Honors',
                'Certified International Desmos Graphing Calculator Specialist',
                'Certified Instructor for SAT I/II, EST I/II and ACT Math',
                'Consistent top scores and highest student rankings year over year'
              ]),
      whatsappCta: isAr
        ? (data?.teacherWhatsappCtaAr || 'تواصل مباشرة مع فريق م/ هبة عبر واتساب')
        : (data?.teacherWhatsappCtaEn || 'Direct WhatsApp Consultation')
    };
  });
  readonly curriculumSection = computed(() => {
    const data = this.landingData();
    const isAr = this.langService.isArabic();
    return {
      badge: isAr
        ? (data?.curriculumBadgeAr !== undefined ? data.curriculumBadgeAr.trim() : 'المسارات الأكاديمية والمناهج')
        : (data?.curriculumBadgeEn !== undefined ? data.curriculumBadgeEn.trim() : 'Academic Tracks & Curriculums'),
      title: isAr
        ? (data?.curriculumTitleAr?.trim() || 'اختر منهجك الدراسي وابدأ رحلة التفوق')
        : (data?.curriculumTitleEn?.trim() || 'Choose Your Curriculum & Begin Mastery'),
      subtitle: isAr
        ? (data?.curriculumSubtitleAr !== undefined ? data.curriculumSubtitleAr.trim() : 'مناهج تعليمية متكاملة مصممة بأعلى معايير الجودة لتناسب نظامك الدراسي')
        : (data?.curriculumSubtitleEn !== undefined ? data.curriculumSubtitleEn.trim() : 'Comprehensive educational tracks designed with high engineering standards')
    };
  });
  readonly placementSection = computed(() => {
    const data = this.landingData();
    const isAr = this.langService.isArabic();
    return {
      ribbon: isAr
        ? (data?.placementRibbonAr !== undefined ? data.placementRibbonAr.trim() : 'مجاني')
        : (data?.placementRibbonEn !== undefined ? data.placementRibbonEn.trim() : 'Free'),
      badge: isAr
        ? (data?.placementBadgeAr !== undefined ? data.placementBadgeAr.trim() : 'اختبار تحديد المستوى وتشخيص المهارات')
        : (data?.placementBadgeEn !== undefined ? data.placementBadgeEn.trim() : 'Diagnostic Skill Assessment'),
      headline: isAr
        ? (data?.placementHeadlineAr?.trim() || 'اكتشف مستواك في 5 دقائق')
        : (data?.placementHeadlineEn?.trim() || 'Discover Your Level in 5 Minutes'),
      subtitle: isAr
        ? (data?.placementSubtitleAr?.trim() || 'تقييم تشخيصي تفاعلي ذكي يقيس مهاراتك التأسيسية وحل المسائل التحليلية لتحديد خطتك الأكاديمية بدقة وبإشراف مباشر من المهندسة هبة عبدالوهاب.')
        : (data?.placementSubtitleEn?.trim() || 'Interactive diagnostic assessment designed to evaluate core foundational concepts and analytical problem solving with instant insights.'),
      feature1: isAr
        ? (data?.placementFeature1Ar !== undefined ? data.placementFeature1Ar.trim() : 'تقييم ذكي ومباشر')
        : (data?.placementFeature1En !== undefined ? data.placementFeature1En.trim() : 'Instant Diagnostic Feedback'),
      feature2: isAr
        ? (data?.placementFeature2Ar !== undefined ? data.placementFeature2Ar.trim() : 'تقرير مفصل بنقاط القوة والضعف')
        : (data?.placementFeature2En !== undefined ? data.placementFeature2En.trim() : 'Strengths & Weaknesses Report'),
      feature3: isAr
        ? (data?.placementFeature3Ar !== undefined ? data.placementFeature3Ar.trim() : 'متابعة شخصية من م/ هبة عبدالوهاب')
        : (data?.placementFeature3En !== undefined ? data.placementFeature3En.trim() : 'Eng. Heba Follow-up'),
      cta: isAr
        ? (data?.placementCtaAr?.trim() || 'ابدأ الآن')
        : (data?.placementCtaEn?.trim() || 'Start now')
    };
  });
  readonly placementFeatures = computed<string[]>(() => {
    const s = this.placementSection();
    return [s.feature1, s.feature2, s.feature3].filter(Boolean);
  });
  readonly heroVideoAriaLabel = computed<string>(() => {
    return this.langService.isArabic()
      ? 'تشغيل الفيديو التعريفي لمنصة سبايدر ماث'
      : 'Play Spider Math Platform Intro Video';
  });
  readonly heroVideoAlt = computed<string>(() => {
    const teacherName = this.teacherProfile().name;
    return this.langService.isArabic()
      ? `الفيديو التعريفي لمنصة سبايدر ماث — ${teacherName}`
      : `Spider Math Intro Video — ${teacherName}`;
  });
  readonly studentBannerNotice = computed<string>(() => {
    return this.langService.isArabic()
      ? 'أنت في الصفحة الرئيسية'
      : 'You are on the main page';
  });
  readonly studentBannerCta = computed<string>(() => {
    return this.langService.isArabic()
      ? 'لوحة المذاكرة'
      : 'Dashboard';
  });
  readonly studentContinueLearningCta = computed<string>(() => {
    return this.langService.isArabic()
      ? 'لوحة المذاكرة'
      : 'Student Dashboard';
  });
  readonly studentPlacementTestCta = computed<string>(() => {
    return this.langService.isArabic()
      ? 'اختبار تحديد المستوى'
      : 'Placement Test';
  });
  readonly scheduleSection = computed(() => {
    const data = this.landingData();
    const isAr = this.langService.isArabic();
    return {
      badge: isAr
        ? (data?.scheduleBadgeAr || 'جدول المواعيد والحصص')
        : (data?.scheduleBadgeEn || 'Live Lecture Schedule'),
      title: isAr
        ? (data?.scheduleTitleAr || 'مواعيد المحاضرات والبث المباشر')
        : (data?.scheduleTitleEn || 'Class Timetable & Streaming Schedule'),
      subtitle: isAr
        ? (data?.scheduleSubtitleAr || 'يتم تحديث المواعيد وفقاً للتوقيت المحلي لمدينة القاهرة (GMT+2)')
        : (data?.scheduleSubtitleEn || 'Times shown in Cairo Local Time (GMT+2)')
    };
  });
  readonly schedulesList = computed<IScheduleItem[]>(() => {
    const data = this.landingData();
    return Array.isArray(data?.schedules) ? data.schedules : [];
  });
  readonly whatsappButtonLabel = computed<string>(() => {
    return this.langService.isArabic() ? 'واتساب' : 'WhatsApp';
  });
  readonly pricingSection = computed(() => {
    const data = this.landingData();
    const isAr = this.langService.isArabic();
    return {
      badge: isAr
        ? (data?.pricingBadgeAr || 'الباقات الدراسية والمراجعات')
        : (data?.pricingBadgeEn || 'Packages & Tuition Plans'),
      title: isAr
        ? (data?.pricingTitleAr || 'استثمر في مستقبلك الأكاديمي بأعلى معايير الجودة')
        : (data?.pricingTitleEn || 'Transparent Tuition & Revision Packages'),
      subtitle: isAr
        ? (data?.pricingSubtitleAr || 'خطط دراسية مرنة ومراجعات نهائية مكثفة تضمن لك التفوق بأفضل الأسعار')
        : (data?.pricingSubtitleEn || 'Flexible study units and intensive final revisions engineered for mastery')
    };
  });
  // Filtered Pricing Packages (Reacts immediately to curriculum and activeUnitTab)
  readonly filteredPackages = computed<IPricingPackage[]>(() => {
    const data = this.landingData();
    if (!data || !Array.isArray(data.pricingPackages)) return [];
    const curr = this.selectedCurriculum();
    const tab = this.activeUnitTab();
    const list = data.pricingPackages.filter(p => p.curriculum === curr && p.type === tab);
    if (list.length > 0) return list;
    const tabList = data.pricingPackages.filter(p => p.type === tab);
    return tabList.length > 0 ? tabList : data.pricingPackages.filter(p => p.curriculum === curr);
  });
  // Temporarily hidden pricing & packages section (consult user before public release whether to re-enable)
  readonly showPricingPackagesSection = signal<boolean>(false);

  hasPackageDiscount(pkg: any): boolean {
    if (!pkg) return false;
    const orig = pkg.originalPriceEgp ?? pkg.original_price_egp;
    const price = pkg.priceEgp ?? pkg.price_egp ?? 0;
    return !!(
      pkg.isDiscounted ||
      pkg.is_discounted ||
      (orig && orig > price) ||
      (pkg.discountPercentage && pkg.discountPercentage > 0)
    );
  }

  getPackageDiscountPct(pkg: any): number {
    if (!pkg) return 0;
    if (pkg.discountPercentage && pkg.discountPercentage > 0) return pkg.discountPercentage;
    const orig = pkg.originalPriceEgp ?? pkg.original_price_egp;
    const price = pkg.priceEgp ?? pkg.price_egp ?? 0;
    if (orig && orig > price) {
      return Math.round(((orig - price) / orig) * 100);
    }
    return 0;
  }

  hasUnitDiscount(unit: any): boolean {
    if (!unit) return false;
    const orig = unit.original_price_egp ?? unit.originalPriceEgp;
    const price = unit.price_egp ?? unit.priceEgp ?? 0;
    return !!(
      unit.is_discounted ||
      unit.isDiscounted ||
      (orig && orig > price) ||
      (unit.discount_percentage && unit.discount_percentage > 0) ||
      (unit.discountPercentage && unit.discountPercentage > 0)
    );
  }

  getUnitDiscountPct(unit: any): number {
    if (!unit) return 0;
    if (unit.discount_percentage && unit.discount_percentage > 0) return unit.discount_percentage;
    if (unit.discountPercentage && unit.discountPercentage > 0) return unit.discountPercentage;
    const orig = unit.original_price_egp ?? unit.originalPriceEgp;
    const price = unit.price_egp ?? unit.priceEgp ?? 0;
    if (orig && orig > price) {
      return Math.round(((orig - price) / orig) * 100);
    }
    return 0;
  }

  getUnitOriginalPrice(unit: any): number {
    if (!unit) return 0;
    const orig = unit.original_price_egp ?? unit.originalPriceEgp;
    if (orig) return orig;
    const price = unit.price_egp ?? unit.priceEgp ?? 0;
    const pct = unit.discount_percentage ?? unit.discountPercentage;
    if (price && pct && pct < 100) {
      return Math.round(price / (1 - pct / 100));
    }
    return 0;
  }

  // Default Fallback Wall of Fame & Top Scorers
  readonly defaultTopThree: IHonorBoardItem[] = [
    {
      id: 'honor_1',
      rank: 1,
      nameAr: 'سارة أحمد محمود',
      nameEn: 'Sarah Ahmed Mahmoud',
      systemAr: 'ثانوية عامة (علمي رياضة)',
      systemEn: 'Egyptian Curriculum (Thanaweya)',
      achievementAr: '100% الدرجة النهائية في التفاضل والتكامل',
      achievementEn: '100% Final Score in Calculus & Analysis',
      locationAr: 'القاهرة — مدرسة المتفوقين STEM',
      locationEn: 'Cairo — STEM High School',
      xp: 14850,
      accuracy: 99.8,
      badgeAr: 'المركز الأول على مستوى المنصة',
      badgeEn: 'Rank #1 Platform Champion',
      is_active: true
    },
    {
      id: 'honor_2',
      rank: 2,
      nameAr: 'عمر خالد الشناوي',
      nameEn: 'Omar Khaled El-Shenawy',
      systemAr: 'الدبلومة الأمريكية (Digital SAT)',
      systemEn: 'American Diploma (Digital SAT Math)',
      achievementAr: '800 / 800 الدرجة الكاملة في الرياضيات',
      achievementEn: '800 / 800 Perfect Math Score',
      locationAr: 'الجيزة — مدرسة الألسن الدولية',
      locationEn: 'Giza — Al-Alson Int. School',
      xp: 13420,
      accuracy: 98.5,
      badgeAr: 'الدرجة الكاملة SAT',
      badgeEn: 'Perfect SAT Score',
      is_active: true
    },
    {
      id: 'honor_3',
      rank: 3,
      nameAr: 'مريم يوسف عبد الرحمن',
      nameEn: 'Mariam Youssef Abdel-Rahman',
      systemAr: 'المنهج الخليجي (الصف 12 متقدم)',
      systemEn: 'Gulf Curriculum (Grade 12 Advanced)',
      achievementAr: '99.8% في الرياضيات المتقدمة',
      achievementEn: '99.8% in Advanced Mathematics',
      locationAr: 'الرياض — مدارس الرواد',
      locationEn: 'Riyadh — Al-Rowad Schools',
      xp: 12910,
      accuracy: 97.2,
      badgeAr: 'تفوق استثنائي',
      badgeEn: 'Exceptional Mastery',
      is_active: true
    }
  ];

  readonly defaultHonorsList: IHonorBoardItem[] = [
    {
      id: 'honor_4',
      rank: 4,
      nameAr: 'زياد طارق إبراهيم',
      nameEn: 'Ziad Tarek Ibrahim',
      systemAr: 'ثانوية عامة (الجبر والهندسة الفراغية)',
      systemEn: 'Egyptian Curriculum (Algebra & Solid Geom)',
      achievementAr: '100% الدرجة النهائية',
      achievementEn: '100% Final Score',
      locationAr: 'الإسكندرية',
      locationEn: 'Alexandria',
      xp: 11450,
      accuracy: 96.5,
      badgeAr: 'عبقري الجبر',
      badgeEn: 'Algebra Master',
      is_active: true
    },
    {
      id: 'honor_5',
      rank: 5,
      nameAr: 'ياسمين حازم المهدي',
      nameEn: 'Yasmine Hazem El-Mahdy',
      systemAr: 'البريطاني الدولي (IGCSE Cambridge)',
      systemEn: 'British Curriculum (IGCSE Cambridge)',
      achievementAr: 'Grade A* في الرياضيات البحتة المتقدمة',
      achievementEn: 'Grade A* in Further Pure Math',
      locationAr: 'القاهرة',
      locationEn: 'Cairo',
      xp: 10900,
      accuracy: 98.0,
      badgeAr: 'امتياز كامبريدج',
      badgeEn: 'Cambridge A*',
      is_active: true
    },
    {
      id: 'honor_6',
      rank: 6,
      nameAr: 'أحمد هشام النجار',
      nameEn: 'Ahmed Hesham El-Naggar',
      systemAr: 'ثانوية عامة (الميكانيكا والديناميكا)',
      systemEn: 'Egyptian Curriculum (Mechanics & Dynamics)',
      achievementAr: '100% في الرياضيات التطبيقية',
      achievementEn: '100% in Applied Math',
      locationAr: 'الدقهلية — المنصورة',
      locationEn: 'Mansoura',
      xp: 9880,
      accuracy: 95.5,
      badgeAr: 'فارس الميكانيكا',
      badgeEn: 'Mechanics Pro',
      is_active: true
    },
    {
      id: 'honor_7',
      rank: 7,
      nameAr: 'نور الدين وليد',
      nameEn: 'Nour Eldin Walid',
      systemAr: 'الدبلومة الأمريكية (ACT Math)',
      systemEn: 'American Diploma (ACT Math 36/36)',
      achievementAr: '36 / 36 الدرجة الكاملة في الـ ACT',
      achievementEn: '36 / 36 Perfect ACT Score',
      locationAr: 'الغربية — طنطا',
      locationEn: 'Tanta',
      xp: 9190,
      accuracy: 99.0,
      badgeAr: 'الدرجة الكاملة ACT',
      badgeEn: 'Perfect ACT 36',
      is_active: true
    }
  ];

  // Dynamic Honor Board List (derived from Landing CMS API with fallback)
  readonly activeHonorBoard = computed<IHonorBoardItem[]>(() => {
    const list = this.landingData()?.honorBoardList;
    if (Array.isArray(list) && list.length > 0) {
      const activeOnly = list.filter(item => item.is_active !== false);
      if (activeOnly.length > 0) {
        return [...activeOnly].sort((a, b) => (Number(a.rank) || 999) - (Number(b.rank) || 999));
      }
    }
    return [...this.defaultTopThree, ...this.defaultHonorsList];
  });

  readonly topThree = computed<IHonorBoardItem[]>(() => {
    return this.activeHonorBoard().slice(0, 3);
  });

  readonly honorsList = computed<IHonorBoardItem[]>(() => {
    return this.activeHonorBoard().slice(3);
  });

  readonly hallOfFameSection = computed(() => {
    const data = this.landingData();
    const isAr = this.langService.isArabic();
    return {
      badge: isAr
        ? (data?.hallOfFameBadgeAr !== undefined ? data.hallOfFameBadgeAr.trim() : 'لوحة الشرف • أبطال الرياضيات')
        : (data?.hallOfFameBadgeEn !== undefined ? data.hallOfFameBadgeEn.trim() : 'Hall of Fame • Top Math Masters'),
      title: isAr
        ? (data?.hallOfFameTitleAr?.trim() || 'لوحة الشرف والتفوق الأكاديمي')
        : (data?.hallOfFameTitleEn?.trim() || 'Academic Hall of Fame & Honor Roll'),
      subtitle: isAr
        ? (data?.hallOfFameSubtitleAr?.trim() || 'نخبة طلابنا الذين حققوا العلامات الكاملة وأعلى مراتب التميز والذكاء الرياضي.')
        : (data?.hallOfFameSubtitleEn?.trim() || 'Elite students who achieved perfect scores and mathematical excellence across all academic curricula.'),
      ctaTitle: isAr
        ? (data?.honorCtaTitleAr?.trim() || 'انضم لقائمة الشرف')
        : (data?.honorCtaTitleEn?.trim() || 'Join the Honor Roll'),
      ctaSubtitle: isAr
        ? (data?.honorCtaSubtitleAr?.trim() || 'ابدأ تحديد المستوى لتقييم مستواك.')
        : (data?.honorCtaSubtitleEn?.trim() || 'Start placement test to evaluate your level.'),
      ctaButton: isAr
        ? (data?.honorCtaButtonAr?.trim() || 'تحديد المستوى')
        : (data?.honorCtaButtonEn?.trim() || 'Start Placement')
    };
  });
  readonly testimonialsSection = computed(() => {
    const data = this.landingData();
    const isAr = this.langService.isArabic();
    return {
      badge: isAr
        ? (data?.testimonialsBadgeAr !== undefined ? data.testimonialsBadgeAr.trim() : 'قصص النجاح')
        : (data?.testimonialsBadgeEn !== undefined ? data.testimonialsBadgeEn.trim() : 'Success Stories'),
      title: isAr
        ? (data?.testimonialsTitleAr?.trim() || 'آراء الطلاب وأولياء الأمور')
        : (data?.testimonialsTitleEn?.trim() || 'Student & Parent Reviews'),
      subtitle: isAr
        ? (data?.testimonialsSubtitleAr !== undefined ? data.testimonialsSubtitleAr.trim() : 'تجارب طلابنا وأولياء الأمور.')
        : (data?.testimonialsSubtitleEn !== undefined ? data.testimonialsSubtitleEn.trim() : 'Real student reviews.')
    };
  });
  ngOnInit(): void {
    const hasPublicViewParam =
      this.route.snapshot.queryParamMap.get('view') === 'public' ||
      this.route.snapshot.queryParamMap.has('preview') ||
      this.route.snapshot.queryParamMap.has('public');
    if (isPlatformBrowser(this.platformId) && this.authService.isAuthenticated() && !hasPublicViewParam) {
      if (this.authService.isStudent()) {
        if (this.authService.isPendingDeviceApproval()) {
          this.router.navigateByUrl('/pending-device-approval');
        } else {
          this.router.navigateByUrl('/student');
        }

        return;
      }

      if (this.authService.isParent()) {
        this.router.navigateByUrl('/parent');
        return;
      }

      if (this.authService.isSuperAdmin()) {
        this.router.navigateByUrl('/admin');
        return;
      }

    }

    // Auto-bind student grade and curriculum if logged in
    const student = this.authService.currentUser();
    if (this.authService.isAuthenticated() && student) {
      if (student.curriculum) this.selectedCurriculum.set(student.curriculum as CurriculumCode);
      if (student.grade_level) this.selectedGradeLevel.set(student.grade_level);
      if (student.academic_term) this.selectedTerm.set(student.academic_term as AcademicTermCode);
      this.loadStudentUnits();
    }

    if (!isPlatformBrowser(this.platformId)) {
      // During SSR/SSG prerendering, use synchronous default landing data (already synced to CMS)
      // to prevent failed relative /api calls on build hosts and guarantee zero hydration CLS.
      this.isLoading.set(false);
    } else {
      // In browser: Initial Hero is rendered instantly from getDefaultLandingData().
      // Defer API revalidation and mascot float animation until after window.load so
      // neither chains into the critical path nor alters the LCP visual rect during hydration.
      const schedulePostLoadWork = () => {
        this.cmsFetchTimer = setTimeout(() => {
          this.cmsFetchTimer = null;
          this.ngZone.run(() => {
            this.discoveryService.getLandingData().subscribe({
              next: data => {
                this.landingData.set(data);
                this.isLoading.set(false);
              },
              error: () => {
                this.isLoading.set(false);
              }
            });
          });
        }, 1200);

        this.mascotFloatTimer = setTimeout(() => {
          this.mascotFloatTimer = null;
          this.ngZone.run(() => {
            this.enableMascotFloat.set(true);
          });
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
          const isVisible = entries.some(entry => entry.isIntersecting);
          if (isVisible) {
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
    this.testimonialsObserver?.disconnect();
    this.testimonialsObserver = undefined;
    if (this.cmsFetchTimer !== null) {
      clearTimeout(this.cmsFetchTimer);
      this.cmsFetchTimer = null;
    }
    if (this.mascotFloatTimer !== null) {
      clearTimeout(this.mascotFloatTimer);
      this.mascotFloatTimer = null;
    }
    if (this.windowLoadListener && typeof window !== 'undefined') {
      window.removeEventListener('load', this.windowLoadListener);
      this.windowLoadListener = null;
    }
  }

  openPlacementModal(): void {
    this.isPlacementModalOpen.set(true);
    this.discoveryService.loadActiveGradesAndTracks().subscribe(() => {
      this.syncPlacementGradeSelection();
    });
    this.syncPlacementGradeSelection();
    this.checkPlacementAvailability();
  }

  closePlacementModal(): void {
    this.isPlacementModalOpen.set(false);
  }

  startPlacementExam(): void {
    this.closePlacementModal();
    const curr = this.placementCurriculum();
    const queryParams: Record<string, string> = {
      curriculum: curr,
      gradeLevel: this.placementGrade()
    };
    if (curriculumHasTerms(curr)) {
      queryParams['term'] = this.activeAcademicTerm();
    }
    if (curr === 'GULF') {
      queryParams['countryCode'] = this.placementGulfCountry();
    } else if (curr === 'INTERNATIONAL') {
      queryParams['divisionCode'] = this.placementIntlDivision();
    }

    this.router.navigate(['/placement-test'], { queryParams });
  }

  setPlacementCurriculum(curr: CurriculumCode): void {
    this.placementCurriculum.set(curr);
    this.syncPlacementGradeSelection();
    this.checkPlacementAvailability();
  }

  setPlacementGulfCountry(countryCode: 'SA' | 'QA' | 'AE' | 'KW'): void {
    this.placementGulfCountry.set(countryCode);
    this.syncPlacementGradeSelection();
    this.checkPlacementAvailability();
  }

  setPlacementIntlDivision(divCode: 'AMERICAN_CURRICULUM' | 'BRITISH_CURRICULUM'): void {
    this.placementIntlDivision.set(divCode);
    this.syncPlacementGradeSelection();
    this.checkPlacementAvailability();
  }

  getGulfCountryShortLabel(code: 'SA' | 'QA' | 'AE' | 'KW'): string {
    return getGulfCountryShortName(code, this.langService.isArabic());
  }

  private syncPlacementGradeSelection(): void {
    const grades = this.placementAvailableGrades();
    if (grades.length > 0 && !grades.some(g => g.code === this.placementGrade())) {
      this.placementGrade.set(grades[0].code);
    }
  }

  setPlacementGrade(gradeCode: string): void {
    this.placementGrade.set(gradeCode);
    this.checkPlacementAvailability();
  }

  checkPlacementAvailability(): void {
    this.isCheckingPlacement.set(true);
    const curr = this.placementCurriculum();
    const grade = this.placementGrade();
    const term = this.activeAcademicTerm();
    this.discoveryService.getPlacementTest(curr, grade, term).subscribe({
      next: (res) => {
        this.placementTestInfo.set(res);
        this.isCheckingPlacement.set(false);
      },
      error: () => {
        this.placementTestInfo.set({
          hasTest: false,
          assessment_id: '',
          title: `امتحان تحديد المستوى — ${curr} (${grade})`,
          curriculum: curr,
          grade_level: grade,
          academic_term: term,
          total_questions: 0,
          time_limit_minutes: 15,
          questions: []
        });
        this.isCheckingPlacement.set(false);
      }

    });
  }

  loadStudentUnits(): void {
    const cacheKey = `pub_units_${this.selectedCurriculum()}|${this.selectedGradeLevel()}|${this.selectedTerm()}|`;
    const cached = this.swrCache.get<any[]>(cacheKey);
    if (cached && cached.length > 0) {
      this.studentUnits.set(cached);
      this.isLoadingStudentUnits.set(false);
    } else {
      this.isLoadingStudentUnits.set(true);
    }

    this.discoveryService.getUnitsCatalog(
      this.selectedCurriculum(),
      this.selectedGradeLevel(),
      this.selectedTerm()
    ).subscribe({
      next: units => {
        const list = units || [];
        this.studentUnits.set(list);
        this.swrCache.set(cacheKey, list);
        this.isLoadingStudentUnits.set(false);
      },
      error: () => {
        if (!this.swrCache.has(cacheKey)) {
          this.studentUnits.set([]);
        }
        this.isLoadingStudentUnits.set(false);
      }
    });
  }

  toggleFullCurriculumExplorer(): void {
    this.showFullCurriculumExplorer.update(v => !v);
  }

  onCurriculumSelectionChanged(selection: ICurriculumSelection): void {
    this.selectedCurriculum.set(selection.curriculum);
    this.selectedGradeLevel.set(selection.gradeLevel);
    this.selectedTerm.set(selection.academicTerm);
  }

  onMouseMove(event: MouseEvent): void {
    if (!isPlatformBrowser(this.platformId)) return;
    const rect = (event.currentTarget as HTMLElement).getBoundingClientRect();
    const x = Math.round(((event.clientX - rect.left) / rect.width) * 100);
    const y = Math.round(((event.clientY - rect.top) / rect.height) * 100);
    this.mouseX.set(x);
    this.mouseY.set(y);
  }

  setUnitTab(tab: 'STUDY_UNIT' | 'FINAL_REVISION'): void {
    this.activeUnitTab.set(tab);
  }

  scrollToSection(sectionId: string): void {
    if (!isPlatformBrowser(this.platformId)) return;
    const targetId = (sectionId === 'curricula-section') ? 'curriculum-section' : sectionId;
    const el = document.getElementById(targetId) || document.getElementById(sectionId);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }

  openWhatsAppSupport(): void {
    const data = this.landingData();
    const phone = data?.whatsappSupportNumber || '+201000000000';
    const message = encodeURIComponent(
      this.langService.isArabic()
        ? 'مرحباً، أرغب بالاستفسار عن اشتراكات منصة Spider Math والدروس المتاحة.'
        : 'Hello, I would like to inquire about Spider Math platform subscriptions and courses.'
    );
    if (isPlatformBrowser(this.platformId)) {
      window.open(`https://wa.me/${phone.replace(/[^0-9]/g, '')}?text=${message}`, '_blank');
    }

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
      error: () => {
        this.isLoadingTestimonials.set(false);
      }
    });
  }

  openTestimonialModal(): void {
    if (!this.canSubmitTestimonial()) {
      if (!this.authService.isAuthenticated()) {
        this.router.navigate(['/login'], { queryParams: { returnUrl: '/#testimonials' } });
      }
      return;
    }
    this.testimonialReviewText.set('');
    this.testimonialRating.set(5);
    this.testimonialSubmitted.set(false);
    this.testimonialSubmitError.set(null);
    this.isTestimonialModalOpen.set(true);
  }

  closeTestimonialModal(): void {
    this.isTestimonialModalOpen.set(false);
  }

  setRating(rating: number): void {
    this.testimonialRating.set(rating);
  }

  submitTestimonial(): void {
    const text = this.testimonialReviewText().trim();
    if (!text || text.length < 5) {
      this.testimonialSubmitError.set(
        this.langService.isArabic()
          ? 'اكتب 5 أحرف على الأقل.'
          : 'Enter at least 5 characters.'
      );
      return;
    }
    this.isSubmittingTestimonial.set(true);
    this.testimonialSubmitError.set(null);

    this.testimonialsService.submitTestimonial({
      review_text: text,
      rating: this.testimonialRating()
    }).subscribe({
      next: () => {
        this.isSubmittingTestimonial.set(false);
        this.testimonialSubmitted.set(true);
      },
      error: (err) => {
        this.isSubmittingTestimonial.set(false);
        this.testimonialSubmitError.set(
          err?.error?.error?.message ||
          err?.error?.message ||
          (this.langService.isArabic() ? 'تعذر الإرسال. أعد المحاولة.' : 'Failed to submit review.')
        );
      }
    });
  }

  formatStudentStage(rawStage?: string): string {
    if (!rawStage) return '';
    const replacements: Record<string, string> = {
      'SEC_3': 'الصف الثالث الثانوي',
      'SEC_2': 'الصف الثاني الثانوي',
      'SEC_1': 'الصف الأول الثانوي',
      'PREP_3': 'الصف الثالث الإعدادي',
      'PREP_2': 'الصف الثاني الإعدادي',
      'PREP_1': 'الصف الأول الإعدادي',
      'GRADE_12': 'الصف الثاني عشر',
      'GRADE_11': 'الصف الحادي عشر',
      'GRADE_10': 'الصف العاشر',
      'IGCSE_AL': 'A-Level',
      'IGCSE_AS': 'AS-Level',
      'IGCSE_OL': 'O-Level',
      'SAT_MATH': 'SAT Math',
      'EGYPTIAN': 'المنهج المصري',
      'GULF': 'المنهج الخليجي',
      'INTERNATIONAL': 'المناهج الدولية',
      'AMERICAN': 'الأمريكية (SAT)'
    };
    let formatted = rawStage;
    for (const [key, val] of Object.entries(replacements)) {
      formatted = formatted.replace(new RegExp(`\\b${key}\\b`, 'g'), val);
    }
    return formatted;
  }

}

