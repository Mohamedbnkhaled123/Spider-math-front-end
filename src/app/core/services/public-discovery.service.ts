import { Injectable, inject, signal } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable, catchError, map, of, shareReplay } from 'rxjs';

import {
  ICurriculumTreeItem,
  IPublicLandingData,
  IScheduleItem,
  IPlacementTestResponse,
  ISubmitPlacementPayload,
  ISubmitPlacementResult,
  IUnlockPlacementPayload,
  IUnlockPlacementResult,
  ICompleteProfilePayload,
  ICompleteProfileResult,
  IGradeQuizzesResponse,
  ICurriculumTrackItemData,
  IGradeItemData
} from './public-discovery.models';
import {
  CANONICAL_CURRICULUM_TREE,
  CurriculumCode,
  AcademicTermCode,
  findGulfCountry,
  GULF_COUNTRIES_DATA,
  findInternationalDivision,
  INTERNATIONAL_DIVISIONS_DATA
} from '../constants/curriculum-tree.constant';
import { optimizeCloudinaryUrl } from '@core/utils/cloudinary-url.util';
import { SwrCacheService } from './swr-cache.service';

@Injectable({
  providedIn: 'root'
})
export class PublicDiscoveryService {
  private readonly http = inject(HttpClient);
  private readonly swrCache = inject(SwrCacheService);
  private readonly apiBase = '/api/v1';

  // Dynamic Reactive Signals for Active Grades and Curricula Tracks
  readonly activeGrades = signal<string[]>(
    this.swrCache.get<{ activeGrades: string[] }>('public_active_grades_tracks')?.activeGrades || ['SEC_3']
  );
  readonly curriculaTracks = signal<ICurriculumTrackItemData[]>(
    this.swrCache.get<{ curriculaTracks: ICurriculumTrackItemData[] }>('public_active_grades_tracks')?.curriculaTracks ||
    CANONICAL_CURRICULUM_TREE.map(c => ({
      code: c.code as CurriculumCode,
      nameAr: c.titleAr,
      grades: c.grades.map(g => ({
        code: g.code,
        titleAr: g.titleAr,
        titleEn: g.titleEn
      }))
    }))
  );
  readonly isTracksLoaded = signal<boolean>(
    this.swrCache.has('public_active_grades_tracks')
  );

  private curriculumTree$?: Observable<ICurriculumTreeItem[]>;
  private landingData$?: Observable<IPublicLandingData>;
  private activeGrades$?: Observable<{ activeGrades: string[]; curriculaTracks: ICurriculumTrackItemData[] }>;
  private readonly unitsCatalogCache = new Map<string, Observable<any[]>>();
  private readonly gradeQuizzesCache = new Map<string, Observable<IGradeQuizzesResponse>>();

  /**
   * Fetches dynamic 5-level curriculum taxonomy tree from MongoDB.
   * Hydrates availability flags (published units count).
   */
  getCurriculumTree(): Observable<ICurriculumTreeItem[]> {
    if (!this.curriculumTree$) {
      this.curriculumTree$ = this.http.get<{ success: boolean; data: ICurriculumTreeItem[] }>(
        `${this.apiBase}/public/curriculum-tree`
      ).pipe(
        map(res => res.data),
        catchError(() => {
          this.curriculumTree$ = undefined;
          // Fallback: derive dynamic tree mapping from CANONICAL_CURRICULUM_TREE
          const fallbackTree: ICurriculumTreeItem[] = CANONICAL_CURRICULUM_TREE.map(c => ({
            curriculum: c.code,
            hasPublishedUnits: true,
            totalPublishedUnitsCount: 12,
            gradeLevels: c.grades.map((g, idx) => ({
              gradeLevel: g.code,
              hasPublishedUnits: idx < 4, // highlight active grades, mark later grades as Coming Soon
              totalPublishedUnitsCount: idx < 4 ? 6 : 0,
              isAvailable: idx < 4,
              terms: [
                { term: 'TERM_1', publishedUnitsCount: idx < 4 ? 3 : 0, hasPublishedUnits: idx < 4, hasPlacementTest: true },
                { term: 'TERM_2', publishedUnitsCount: idx < 4 ? 3 : 0, hasPublishedUnits: idx < 4, hasPlacementTest: true }
              ]
            }))
          }));
          return of(fallbackTree);
        }),
        shareReplay({ bufferSize: 1, refCount: false })
      );
    }
    return this.curriculumTree$;
  }

  private readonly CMS_BUST_KEY = 'spider_cms_bust_ts';

  /**
   * Clears both the RxJS replay cache and persisted SWR cache for landing CMS data,
   * and marks a short local bust token so the admin's own browser bypasses Vercel Edge CDN.
   */
  invalidateLandingCache(): void {
    this.landingData$ = undefined;
    this.swrCache.remove('public_landing_data');
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(this.CMS_BUST_KEY, String(Date.now()));
      }
    } catch {}
  }

  private getLandingDataUrl(): string {
    try {
      if (typeof localStorage !== 'undefined') {
        const rawTs = localStorage.getItem(this.CMS_BUST_KEY);
        const ts = rawTs ? Number(rawTs) : 0;
        if (ts > 0 && Date.now() - ts < 10 * 60 * 1000) {
          return `${this.apiBase}/public/landing-data?_t=${ts}`;
        }
        if (rawTs) localStorage.removeItem(this.CMS_BUST_KEY);
      }
    } catch {}
    return `${this.apiBase}/public/landing-data`;
  }

  private pickOpt(camelVal: unknown, snakeVal: unknown, fallback: string): string {
    if (typeof camelVal === 'string') return camelVal;
    if (typeof snakeVal === 'string') return snakeVal;
    return fallback;
  }

  private pickReq(camelVal: unknown, snakeVal: unknown, fallback: string): string {
    if (typeof camelVal === 'string' && camelVal.trim().length > 0) return camelVal;
    if (typeof snakeVal === 'string' && snakeVal.trim().length > 0) return snakeVal;
    return fallback;
  }

  /**
   * Returns immediate default landing data for synchronous initial render (zero CLS).
   * Uses `isAnnouncementActive: false` by default so the top announcement ribbon does not
   * flash and collapse when the production CMS returns `isAnnouncementActive: false`.
   */
  getDefaultLandingData(): IPublicLandingData {
    const cached = this.swrCache.get<IPublicLandingData>('public_landing_data');
    if (cached) {
      return cached;
    }
    return {
      ...this.getFallbackLandingData(),
      isAnnouncementActive: false
    };
  }

  /**
   * Fetches cached public landing CMS data (Bio, schedules, packages, testimonials).
   */
  getLandingData(): Observable<IPublicLandingData> {
    if (!this.landingData$) {
      this.landingData$ = this.http.get<{ success: boolean; data: any }>(
        this.getLandingDataUrl(),
        { priority: 'low' }
      ).pipe(
        map(res => {
          const raw = res?.data;
          const fallback = this.getFallbackLandingData();
          if (!raw) return fallback;

          const rawSchedules = Array.isArray(raw.schedulesTable)
            ? raw.schedulesTable
            : Array.isArray(raw.schedules_table)
              ? raw.schedules_table
              : Array.isArray(raw.schedules)
                ? raw.schedules
                : [];

          const normalizedSchedules: IScheduleItem[] = rawSchedules.map((s: any) => ({
            curriculum: s.curriculum || 'EGYPTIAN',
            gradeLevel: s.gradeLevel || s.grade_level || 'SEC_3',
            term: s.term || s.academic_term || 'TERM_1',
            dayOfWeekAr: s.dayOfWeekAr || s.days_ar || s.dayOfWeek || 'الأحد والثلاثاء',
            dayOfWeekEn: s.dayOfWeekEn || s.days_en || 'Sun & Tue',
            dayOfWeek: s.dayOfWeek || s.days_ar || s.dayOfWeekAr || 'الأحد والثلاثاء',
            timeSlot: s.timeSlot || s.time_slot || '',
            lectureTitleAr: s.lectureTitleAr || s.lectureSubject || s.lecture_subject || '',
            lectureTitleEn: s.lectureTitleEn || '',
            lectureSubject: s.lectureSubject || s.lecture_subject || s.lectureTitleAr || ''
          }));

          return {
            heroHeadlineAr: this.pickReq(raw.heroHeadlineAr, raw.hero_headline_ar, fallback.heroHeadlineAr || ''),
            heroHeadlineEn: this.pickReq(raw.heroHeadlineEn, raw.hero_headline_en, fallback.heroHeadlineEn || ''),
            heroSubheadlineAr: this.pickReq(raw.heroSubheadlineAr, raw.hero_subheadline_ar, fallback.heroSubheadlineAr || ''),
            heroSubheadlineEn: this.pickReq(raw.heroSubheadlineEn, raw.hero_subheadline_en, fallback.heroSubheadlineEn || ''),
            heroVideoUrl: raw.heroVideoUrl || raw.hero_video_url || fallback.heroVideoUrl || '',
            announcementBannerText: this.pickOpt(raw.announcementBannerText, raw.announcement_banner_text, fallback.announcementBannerText || ''),
            isAnnouncementActive: raw.isAnnouncementActive ?? raw.is_announcement_active ?? fallback.isAnnouncementActive,
            activeAcademicYear: raw.activeAcademicYear || raw.active_academic_year || fallback.activeAcademicYear,
            activeAcademicTerm: raw.activeAcademicTerm || raw.active_academic_term || fallback.activeAcademicTerm || 'TERM_1',
            announcementBannerTextEn: this.pickOpt(raw.announcementBannerTextEn, raw.announcement_banner_text_en, fallback.announcementBannerTextEn || ''),

            heroBadgeAr: this.pickOpt(raw.heroBadgeAr, raw.hero_badge_ar, fallback.heroBadgeAr || ''),
            heroBadgeEn: this.pickOpt(raw.heroBadgeEn, raw.hero_badge_en, fallback.heroBadgeEn || ''),
            heroCtaPrimaryAr: this.pickReq(raw.heroCtaPrimaryAr, raw.hero_cta_primary_ar, fallback.heroCtaPrimaryAr || ''),
            heroCtaPrimaryEn: this.pickReq(raw.heroCtaPrimaryEn, raw.hero_cta_primary_en, fallback.heroCtaPrimaryEn || ''),
            heroCtaSecondaryAr: this.pickOpt(raw.heroCtaSecondaryAr, raw.hero_cta_secondary_ar, fallback.heroCtaSecondaryAr || ''),
            heroCtaSecondaryEn: this.pickOpt(raw.heroCtaSecondaryEn, raw.hero_cta_secondary_en, fallback.heroCtaSecondaryEn || ''),

            aboutHeadlineAr: this.pickReq(raw.aboutHeadlineAr, raw.about_headline_ar, fallback.aboutHeadlineAr || ''),
            aboutHeadlineEn: this.pickReq(raw.aboutHeadlineEn, raw.about_headline_en, fallback.aboutHeadlineEn || ''),

            teacherNameAr: raw.teacherNameAr || raw.teacher_name_ar || fallback.teacherBio.nameAr,
            teacherNameEn: raw.teacherNameEn || raw.teacher_name_en || fallback.teacherBio.nameEn,
            teacherTitleAr: raw.teacherTitleAr || raw.teacher_title_ar || fallback.teacherBio.titleAr,
            teacherTitleEn: raw.teacherTitleEn || raw.teacher_title_en || fallback.teacherBio.titleEn,
            teacherBioAr: raw.teacherBioAr || raw.teacher_bio_ar || fallback.teacherBio.bioAr,
            teacherBioEn: raw.teacherBioEn || raw.teacher_bio_en || fallback.teacherBio.bioEn,
            teacherQualificationsAr: (raw.teacherQualificationsAr && raw.teacherQualificationsAr.length > 0)
              ? raw.teacherQualificationsAr
              : (raw.teacher_qualifications_ar && raw.teacher_qualifications_ar.length > 0)
                ? raw.teacher_qualifications_ar
                : fallback.teacherBio.qualifications,
            teacherQualificationsEn: (raw.teacherQualificationsEn && raw.teacherQualificationsEn.length > 0)
              ? raw.teacherQualificationsEn
              : (raw.teacher_qualifications_en && raw.teacher_qualifications_en.length > 0)
                ? raw.teacher_qualifications_en
                : [
                  'B.Sc. in Engineering — Cairo University with Honors',
                  'Certified International Desmos Graphing Calculator Specialist',
                  'Certified Instructor for SAT I/II, EST I/II and ACT Math',
                  'Consistent top scores and highest student rankings year over year'
                ],
            teacherWhatsappCtaAr: raw.teacherWhatsappCtaAr || raw.teacher_whatsapp_cta_ar || 'تواصل مباشرة مع فريق م/ هبة عبر واتساب',
            teacherWhatsappCtaEn: raw.teacherWhatsappCtaEn || raw.teacher_whatsapp_cta_en || 'Direct WhatsApp Consultation',

            curriculumBadgeAr: this.pickOpt(raw.curriculumBadgeAr, raw.curriculum_badge_ar, fallback.curriculumBadgeAr || ''),
            curriculumBadgeEn: this.pickOpt(raw.curriculumBadgeEn, raw.curriculum_badge_en, fallback.curriculumBadgeEn || ''),
            curriculumTitleAr: this.pickReq(raw.curriculumTitleAr, raw.curriculum_title_ar, fallback.curriculumTitleAr || ''),
            curriculumTitleEn: this.pickReq(raw.curriculumTitleEn, raw.curriculum_title_en, fallback.curriculumTitleEn || ''),
            curriculumSubtitleAr: this.pickOpt(raw.curriculumSubtitleAr, raw.curriculum_subtitle_ar, fallback.curriculumSubtitleAr || ''),
            curriculumSubtitleEn: this.pickOpt(raw.curriculumSubtitleEn, raw.curriculum_subtitle_en, fallback.curriculumSubtitleEn || ''),

            placementRibbonAr: this.pickOpt(raw.placementRibbonAr, raw.placement_ribbon_ar, fallback.placementRibbonAr || ''),
            placementRibbonEn: this.pickOpt(raw.placementRibbonEn, raw.placement_ribbon_en, fallback.placementRibbonEn || ''),
            placementBadgeAr: this.pickOpt(raw.placementBadgeAr, raw.placement_badge_ar, fallback.placementBadgeAr || ''),
            placementBadgeEn: this.pickOpt(raw.placementBadgeEn, raw.placement_badge_en, fallback.placementBadgeEn || ''),
            placementHeadlineAr: this.pickReq(raw.placementHeadlineAr, raw.placement_headline_ar, fallback.placementHeadlineAr || ''),
            placementHeadlineEn: this.pickReq(raw.placementHeadlineEn, raw.placement_headline_en, fallback.placementHeadlineEn || ''),
            placementSubtitleAr: this.pickReq(raw.placementSubtitleAr, raw.placement_subtitle_ar, fallback.placementSubtitleAr || ''),
            placementSubtitleEn: this.pickReq(raw.placementSubtitleEn, raw.placement_subtitle_en, fallback.placementSubtitleEn || ''),
            placementFeature1Ar: this.pickOpt(raw.placementFeature1Ar, raw.placement_feature_1_ar, fallback.placementFeature1Ar || ''),
            placementFeature1En: this.pickOpt(raw.placementFeature1En, raw.placement_feature_1_en, fallback.placementFeature1En || ''),
            placementFeature2Ar: this.pickOpt(raw.placementFeature2Ar, raw.placement_feature_2_ar, fallback.placementFeature2Ar || ''),
            placementFeature2En: this.pickOpt(raw.placementFeature2En, raw.placement_feature_2_en, fallback.placementFeature2En || ''),
            placementFeature3Ar: this.pickOpt(raw.placementFeature3Ar, raw.placement_feature_3_ar, fallback.placementFeature3Ar || ''),
            placementFeature3En: this.pickOpt(raw.placementFeature3En, raw.placement_feature_3_en, fallback.placementFeature3En || ''),
            placementCtaAr: this.pickReq(raw.placementCtaAr, raw.placement_cta_ar, fallback.placementCtaAr || ''),
            placementCtaEn: this.pickReq(raw.placementCtaEn, raw.placement_cta_en, fallback.placementCtaEn || ''),

            scheduleBadgeAr: raw.scheduleBadgeAr || raw.schedule_badge_ar || 'جدول المواعيد والحصص',
            scheduleBadgeEn: raw.scheduleBadgeEn || raw.schedule_badge_en || 'Live Lecture Schedule',
            scheduleTitleAr: raw.scheduleTitleAr || raw.schedule_title_ar || 'مواعيد المحاضرات والبث المباشر',
            scheduleTitleEn: raw.scheduleTitleEn || raw.schedule_title_en || 'Class Timetable & Streaming Schedule',
            scheduleSubtitleAr: raw.scheduleSubtitleAr || raw.schedule_subtitle_ar || 'يتم تحديث المواعيد وفقاً للتوقيت المحلي لمدينة القاهرة',
            scheduleSubtitleEn: raw.scheduleSubtitleEn || raw.schedule_subtitle_en || 'Times shown in Cairo Local Time (GMT+3)',

            pricingBadgeAr: raw.pricingBadgeAr || raw.pricing_badge_ar || 'الباقات الدراسية والمراجعات',
            pricingBadgeEn: raw.pricingBadgeEn || raw.pricing_badge_en || 'Packages & Tuition Plans',
            pricingTitleAr: raw.pricingTitleAr || raw.pricing_title_ar || 'استثمر في مستقبلك الأكاديمي بأعلى معايير الجودة',
            pricingTitleEn: raw.pricingTitleEn || raw.pricing_title_en || 'Transparent Tuition & Revision Packages',
            pricingSubtitleAr: raw.pricingSubtitleAr || raw.pricing_subtitle_ar || 'خطط دراسية مرنة ومراجعات نهائية مكثفة تضمن لك التفوق بأفضل الأسعار',
            pricingSubtitleEn: raw.pricingSubtitleEn || raw.pricing_subtitle_en || 'Flexible study units and intensive final revisions engineered for mastery',

            teacherBio: {
              nameAr: raw.teacherNameAr || raw.teacher_name_ar || fallback.teacherBio.nameAr,
              nameEn: raw.teacherNameEn || raw.teacher_name_en || fallback.teacherBio.nameEn,
              titleAr: raw.teacherTitleAr || raw.teacher_title_ar || fallback.teacherBio.titleAr,
              titleEn: raw.teacherTitleEn || raw.teacher_title_en || fallback.teacherBio.titleEn,
              bioAr: raw.teacherBioAr || raw.teacher_bio_ar || fallback.teacherBio.bioAr,
              bioEn: raw.teacherBioEn || raw.teacher_bio_en || fallback.teacherBio.bioEn,
              yearsOfExperience: fallback.teacherBio.yearsOfExperience,
              totalStudentsTaught: fallback.teacherBio.totalStudentsTaught,
              avatarUrl: fallback.teacherBio.avatarUrl,
              qualifications: (raw.teacherQualificationsAr && raw.teacherQualificationsAr.length > 0)
                ? raw.teacherQualificationsAr
                : (raw.teacher_qualifications_ar && raw.teacher_qualifications_ar.length > 0)
                  ? raw.teacher_qualifications_ar
                  : fallback.teacherBio.qualifications
            },
            schedules: normalizedSchedules,
            pricingPackages: (raw.pricingPackages && raw.pricingPackages.length > 0)
              ? raw.pricingPackages
              : (raw.pricing_packages && raw.pricing_packages.length > 0)
                ? raw.pricing_packages
                : fallback.pricingPackages,
            whatsappSupportNumber: raw.supportWhatsapp || raw.contact_channels?.support_whatsapp || raw.contact_channels?.subscription_whatsapp || fallback.whatsappSupportNumber,
            contactChannels: raw.contact_channels || raw.contactChannels || {
              subscription_whatsapp: raw.supportWhatsapp || '',
              support_whatsapp: raw.supportWhatsapp || '',
              telegram_url: raw.supportTelegram || raw.telegram_url || '',
              facebook_url: raw.facebookUrl || raw.facebook_url || '',
              youtube_channel_url: raw.youtubeUrl || raw.youtube_channel_url || ''
            },
            landingUnitIds: raw.landingUnitIds || raw.landing_unit_ids || [],
            activeGrades: raw.activeGrades || raw.active_grades || ['SEC_3'],
            curriculaTracks: raw.curriculaTracks || raw.curricula_tracks || [],
            hallOfFameBadgeAr: this.pickOpt(raw.hallOfFameBadgeAr, raw.hall_of_fame_badge_ar, fallback.hallOfFameBadgeAr || ''),
            hallOfFameBadgeEn: this.pickOpt(raw.hallOfFameBadgeEn, raw.hall_of_fame_badge_en, fallback.hallOfFameBadgeEn || ''),
            hallOfFameTitleAr: this.pickReq(raw.hallOfFameTitleAr, raw.hall_of_fame_title_ar, fallback.hallOfFameTitleAr || ''),
            hallOfFameTitleEn: this.pickReq(raw.hallOfFameTitleEn, raw.hall_of_fame_title_en, fallback.hallOfFameTitleEn || ''),
            hallOfFameSubtitleAr: this.pickReq(raw.hallOfFameSubtitleAr, raw.hall_of_fame_subtitle_ar, fallback.hallOfFameSubtitleAr || ''),
            hallOfFameSubtitleEn: this.pickReq(raw.hallOfFameSubtitleEn, raw.hall_of_fame_subtitle_en, fallback.hallOfFameSubtitleEn || ''),
            honorCtaTitleAr: this.pickReq(raw.honorCtaTitleAr, raw.honor_cta_title_ar, fallback.honorCtaTitleAr || ''),
            honorCtaTitleEn: this.pickReq(raw.honorCtaTitleEn, raw.honor_cta_title_en, fallback.honorCtaTitleEn || ''),
            honorCtaSubtitleAr: this.pickReq(raw.honorCtaSubtitleAr, raw.honor_cta_subtitle_ar, fallback.honorCtaSubtitleAr || ''),
            honorCtaSubtitleEn: this.pickReq(raw.honorCtaSubtitleEn, raw.honor_cta_subtitle_en, fallback.honorCtaSubtitleEn || ''),
            honorCtaButtonAr: this.pickReq(raw.honorCtaButtonAr, raw.honor_cta_button_ar, fallback.honorCtaButtonAr || ''),
            honorCtaButtonEn: this.pickReq(raw.honorCtaButtonEn, raw.honor_cta_button_en, fallback.honorCtaButtonEn || ''),
            testimonialsBadgeAr: this.pickOpt(raw.testimonialsBadgeAr, raw.testimonials_badge_ar, fallback.testimonialsBadgeAr || ''),
            testimonialsBadgeEn: this.pickOpt(raw.testimonialsBadgeEn, raw.testimonials_badge_en, fallback.testimonialsBadgeEn || ''),
            testimonialsTitleAr: this.pickReq(raw.testimonialsTitleAr, raw.testimonials_title_ar, fallback.testimonialsTitleAr || ''),
            testimonialsTitleEn: this.pickReq(raw.testimonialsTitleEn, raw.testimonials_title_en, fallback.testimonialsTitleEn || ''),
            testimonialsSubtitleAr: this.pickOpt(raw.testimonialsSubtitleAr, raw.testimonials_subtitle_ar, fallback.testimonialsSubtitleAr || ''),
            testimonialsSubtitleEn: this.pickOpt(raw.testimonialsSubtitleEn, raw.testimonials_subtitle_en, fallback.testimonialsSubtitleEn || ''),
            honorBoardList: (raw.honorBoardList && raw.honorBoardList.length > 0)
              ? raw.honorBoardList
              : (raw.honor_board_list && raw.honor_board_list.length > 0)
                ? raw.honor_board_list
                : fallback.honorBoardList
          };
        }),
        map(data => {
          if (data.activeGrades && Array.isArray(data.activeGrades)) {
            this.activeGrades.set(data.activeGrades);
          }
          if (data.curriculaTracks && Array.isArray(data.curriculaTracks) && data.curriculaTracks.length > 0) {
            this.curriculaTracks.set(data.curriculaTracks);
          }
          this.isTracksLoaded.set(true);
          this.swrCache.set('public_landing_data', data);
          this.swrCache.set('public_active_grades_tracks', { activeGrades: this.activeGrades(), curriculaTracks: this.curriculaTracks() });
          return data;
        }),
        catchError(() => {
          this.landingData$ = undefined;
          return of(this.getFallbackLandingData());
        }),
        shareReplay({ bufferSize: 1, refCount: false })
      );
    }
    return this.landingData$;
  }

  /**
   * Fetches active grades and dynamic curricula tracks configured by Eng. Heba.
   * Updates reactive signals and returns observable.
   */
  loadActiveGradesAndTracks(): Observable<{ activeGrades: string[]; curriculaTracks: ICurriculumTrackItemData[] }> {
    if (!this.activeGrades$) {
      this.activeGrades$ = this.http.get<{ success: boolean; data: { activeGrades: string[]; curriculaTracks: ICurriculumTrackItemData[] } }>(
        `${this.apiBase}/public/active-grades`
      ).pipe(
        map(res => {
          const activeGrades = res?.data?.activeGrades || ['SEC_3'];
          const curriculaTracks = res?.data?.curriculaTracks || [];
          this.activeGrades.set(activeGrades);
          if (curriculaTracks.length > 0) {
            this.curriculaTracks.set(curriculaTracks);
          }
          this.isTracksLoaded.set(true);
          this.swrCache.set('public_active_grades_tracks', { activeGrades, curriculaTracks });
          return { activeGrades, curriculaTracks };
        }),
        catchError(() => {
          this.activeGrades$ = undefined;
          this.isTracksLoaded.set(true);
          return of({ activeGrades: this.activeGrades(), curriculaTracks: this.curriculaTracks() });
        }),
        shareReplay({ bufferSize: 1, refCount: false })
      );
    }
    return this.activeGrades$;
  }

  isGradeActive(code: string): boolean {
    return this.activeGrades().includes(code);
  }

  syncActiveGradesAndTracks(activeGrades: string[], curriculaTracks: ICurriculumTrackItemData[]): void {
    this.activeGrades.set(activeGrades);
    if (curriculaTracks.length > 0) {
      this.curriculaTracks.set(curriculaTracks);
    }
    this.isTracksLoaded.set(true);
    this.activeGrades$ = undefined;
    this.swrCache.set('public_active_grades_tracks', { activeGrades, curriculaTracks });
  }

  private sortByTrackGradeOrder<T extends { code: string }>(
    items: T[],
    track: ICurriculumTrackItemData | undefined
  ): T[] {
    if (!track?.grades || track.grades.length === 0) return items;
    const orderByCode = new Map<string, number>();
    track.grades.forEach((g: any, idx: number) => {
      const ord = typeof g?.order === 'number' && Number.isFinite(g.order) ? g.order : idx + 1;
      orderByCode.set(g.code, ord);
    });
    return items
      .map((item, idx) => ({ item, idx }))
      .sort((a, b) => {
        const orderA = orderByCode.get(a.item.code) ?? (10000 + a.idx);
        const orderB = orderByCode.get(b.item.code) ?? (10000 + b.idx);
        if (orderA !== orderB) return orderA - orderB;
        return a.idx - b.idx;
      })
      .map((entry) => entry.item);
  }

  getAvailableGradesForCurriculum(curr: CurriculumCode, activeOnly = true, subFilter?: string): IGradeItemData[] {
    const tracks = this.curriculaTracks();
    const track = tracks.find(t => t.code === curr);
    const canonicalNode = CANONICAL_CURRICULUM_TREE.find(c => c.code === curr);

    if (curr === 'GULF') {
      const countryData = findGulfCountry(subFilter || 'SA') || GULF_COUNTRIES_DATA[0];
      const standardCodes = new Set(countryData.grades.map(g => g.code));

      // 1. Standard country grades (localized to this country)
      const countryGrades: IGradeItemData[] = countryData.grades.map(g => {
        const configured = track?.grades.find(cg => cg.code === g.code);
        return {
          code: g.code,
          titleAr: configured?.titleAr || g.titleAr,
          titleEn: configured?.titleEn || g.titleEn || g.titleAr,
          shortLabelAr: g.shortLabelAr || g.titleAr,
          shortLabelEn: g.shortLabelEn || g.titleEn || g.titleAr,
          stageAr: g.stageAr,
          stageEn: g.stageEn,
          countryCode: countryData.code,
          isCustom: false
        };
      });

      // 2. Custom/Other Gulf grades in configured track (e.g. QODORAT / GAT / custom sections)
      const customGrades: IGradeItemData[] = (track?.grades || [])
        .filter(g => {
          if (standardCodes.has(g.code)) return false;
          const anyG = g as any;
          if (anyG.countryCode && anyG.countryCode !== countryData.code) return false;
          return true;
        })
        .map(g => ({
          code: g.code,
          titleAr: g.titleAr,
          titleEn: g.titleEn || g.titleAr,
          shortLabelAr: g.shortLabelAr || g.titleAr,
          shortLabelEn: g.shortLabelEn || g.titleEn || g.titleAr,
          stageAr: g.stageAr || 'صفوف دراسية أخرى',
          stageEn: g.stageEn || 'Other Grade Levels',
          countryCode: (g as any).countryCode || countryData.code,
          isCustom: true
        }));

      const combined = this.sortByTrackGradeOrder([...countryGrades, ...customGrades], track);
      return activeOnly ? combined.filter(g => this.isGradeActive(g.code)) : combined;
    }

    if (curr === 'INTERNATIONAL') {
      const divData = findInternationalDivision(subFilter || 'AMERICAN_CURRICULUM') || INTERNATIONAL_DIVISIONS_DATA[0];
      const standardCodes = new Set(divData.grades.map(g => g.code));

      const divGrades: IGradeItemData[] = divData.grades.map(g => {
        const configured = track?.grades.find(cg => cg.code === g.code);
        return {
          code: g.code,
          titleAr: configured?.titleAr || g.titleAr,
          titleEn: configured?.titleEn || g.titleEn || g.titleAr,
          shortLabelAr: g.shortLabelAr || g.titleAr,
          shortLabelEn: g.shortLabelEn || g.titleEn || g.titleAr,
          stageAr: g.stageAr,
          stageEn: g.stageEn,
          divisionCode: divData.code,
          isCustom: false
        };
      });

      const customGrades: IGradeItemData[] = (track?.grades || [])
        .filter(g => {
          if (standardCodes.has(g.code)) return false;
          const anyG = g as any;
          if (anyG.divisionCode && anyG.divisionCode !== divData.code) return false;
          return true;
        })
        .map(g => ({
          code: g.code,
          titleAr: g.titleAr,
          titleEn: g.titleEn || g.titleAr,
          shortLabelAr: g.shortLabelAr || g.titleAr,
          shortLabelEn: g.shortLabelEn || g.titleEn || g.titleAr,
          stageAr: g.stageAr || 'صفوف دراسية دولية أخرى',
          stageEn: g.stageEn || 'Other International Grade Levels',
          divisionCode: (g as any).divisionCode || divData.code,
          isCustom: true
        }));

      const combined = this.sortByTrackGradeOrder([...divGrades, ...customGrades], track);
      return activeOnly ? combined.filter(g => this.isGradeActive(g.code)) : combined;
    }

    // Egyptian, American, or any generic/custom curriculum track
    const canonicalList = canonicalNode?.grades || [];
    const canonicalCodes = new Set(canonicalList.map(c => c.code));
    const configuredMap = new Map((track?.grades || []).map(g => [g.code, g]));
    const canonicalMerged = canonicalList.map(cg => {
      const conf = configuredMap.get(cg.code);
      return conf ? { ...cg, ...conf } : cg;
    });
    const extraCustom = (track?.grades || []).filter(g => !canonicalCodes.has(g.code));
    const rawGrades = [...canonicalMerged, ...extraCustom];

    const grades: IGradeItemData[] = rawGrades.map(g => {
      const canonical = canonicalNode?.grades.find(c => c.code === g.code);
      return {
        code: g.code,
        titleAr: g.titleAr,
        titleEn: g.titleEn || g.titleAr,
        shortLabelAr: g.shortLabelAr || canonical?.shortLabelAr || g.titleAr,
        shortLabelEn: g.shortLabelEn || canonical?.shortLabelEn || g.titleEn || g.titleAr,
        stageAr: (g as any).stageAr || canonical?.stageAr || 'صفوف دراسية أخرى',
        stageEn: (g as any).stageEn || canonical?.stageEn || 'Other Grade Levels',
        isCustom: (g as any).isCustom ?? !canonical
      };
    });

    const orderedGrades = this.sortByTrackGradeOrder(grades, track);
    if (activeOnly) {
      return orderedGrades.filter(g => this.isGradeActive(g.code));
    }
    return orderedGrades;
  }

  getGradeTitle(curr: CurriculumCode, gradeCode: string, isAr: boolean): string {
    const grades = this.getAvailableGradesForCurriculum(curr, false);
    const grade = grades.find(g => g.code === gradeCode);
    if (grade) {
      return isAr ? grade.titleAr : (grade.titleEn || grade.titleAr);
    }
    for (const track of this.curriculaTracks()) {
      const match = track.grades?.find(g => g.code === gradeCode);
      if (match) {
        return isAr ? match.titleAr : (match.titleEn || match.titleAr);
      }
    }
    return gradeCode;
  }

  /**
   * Fetches sanitized placement exam questions for curriculum + grade + term.
   */
  getPlacementTest(
    curriculum: CurriculumCode,
    gradeLevel: string,
    term: AcademicTermCode
  ): Observable<IPlacementTestResponse> {
    const cacheKey = `pub_placement_${curriculum}_${gradeLevel}_${term}`;
    const params = new HttpParams()
      .set('curriculum', curriculum)
      .set('gradeLevel', gradeLevel)
      .set('term', term);

    return this.http.get<{ success: boolean; data: any }>(
      `${this.apiBase}/public/placement-test`,
      { params }
    ).pipe(
      map(res => {
        const d = res?.data;
        if (!d || d.hasTest === false || !d.questions || d.questions.length === 0) {
          const emptyRes = {
            hasTest: false,
            assessment_id: '',
            title: d?.titleAr || d?.title || `امتحان تحديد المستوى — ${curriculum} (${gradeLevel})`,
            curriculum,
            grade_level: gradeLevel,
            academic_term: term,
            total_questions: 0,
            time_limit_minutes: 15,
            questions: []
          };
          this.swrCache.set(cacheKey, emptyRes);
          return emptyRes;
        }
        const parsedResult: IPlacementTestResponse = {
          hasTest: true,
          assessment_id: d.assessment_id || d.assessmentId || `placement_${curriculum}_${gradeLevel}`,
          title: d.title || d.titleAr || `امتحان تحديد المستوى — ${curriculum} (${gradeLevel})`,
          curriculum: d.curriculum || curriculum,
          grade_level: d.grade_level || d.gradeLevel || gradeLevel,
          academic_term: d.academic_term || d.academicTerm || term,
          total_questions: d.questions.length,
          time_limit_minutes: d.time_limit_minutes || d.timeLimitMinutes || 15,
          questions: d.questions.map((q: any, qIdx: number) => {
            const rawType = String(q.question_type || q.questionType || q.type || '').toUpperCase();
            const hasOpts = Array.isArray(q.options) && q.options.length > 0;
            const questionType: 'MCQ' | 'INPUT_TEXT' | 'ESSAY_PHOTO' =
              rawType === 'INPUT_TEXT' || rawType === 'SHORT_ANSWER'
                ? 'INPUT_TEXT'
                : rawType === 'ESSAY_PHOTO' || rawType === 'ESSAY' || !hasOpts
                ? 'ESSAY_PHOTO'
                : 'MCQ';
            return {
              question_id: q.question_id || q.id || `q_${qIdx}`,
              question_type: questionType,
              question_text: q.question_text || q.questionText || '',
              question_image_url: optimizeCloudinaryUrl(q.question_image_url || q.questionImageUrl || null, 960),
              points: q.points || 5,
              has_desmos_calculator: q.has_desmos_calculator ?? (d.graphCalculator === 'DESMOS'),
              options: (q.options || []).map((opt: any, optIdx: number) => {
                if (typeof opt === 'string') {
                  return { option_id: `opt_${optIdx}`, option_text: opt };
                }
                return {
                  option_id: opt?.option_id || `opt_${optIdx}`,
                  option_text: opt?.option_text || opt?.text || String(opt)
                };
              })
            };
          })
        };
        this.swrCache.set(cacheKey, parsedResult);
        return parsedResult;
      }),
      catchError(() => {
        const cached = this.swrCache.get<IPlacementTestResponse>(cacheKey);
        if (cached) {
          return of(cached);
        }
        return of({
          hasTest: false,
          assessment_id: '',
          title: `امتحان تحديد المستوى — ${curriculum} (${gradeLevel})`,
          curriculum,
          grade_level: gradeLevel,
          academic_term: term,
          total_questions: 0,
          time_limit_minutes: 15,
          questions: []
        });
      })
    );
  }

  /**
   * Fetches published unit packages for curriculum, grade, and term.
   */
  getUnitsCatalog(
    curriculum?: string,
    gradeLevel?: string,
    term?: string,
    type?: string
  ): Observable<any[]> {
    const cacheKey = `${curriculum || ''}|${gradeLevel || ''}|${term || ''}|${type || ''}`;
    const cached = this.unitsCatalogCache.get(cacheKey);
    if (cached) return cached;

    let params = new HttpParams();
    if (curriculum) params = params.set('curriculum', curriculum);
    if (gradeLevel) params = params.set('gradeLevel', gradeLevel);
    if (term) params = params.set('term', term);
    if (type) params = params.set('type', type);

    const req$ = this.http.get<{ success: boolean; data: any[] }>(
      `${this.apiBase}/units`,
      { params }
    ).pipe(
      map(res => {
        const data = res?.data || [];
        this.swrCache.set(`pub_units_${cacheKey}`, data);
        return data;
      }),
      catchError(() => {
        this.unitsCatalogCache.delete(cacheKey);
        const persisted = this.swrCache.get<any[]>(`pub_units_${cacheKey}`);
        if (persisted) return of(persisted);
        return of([]);
      }),
      shareReplay({ bufferSize: 1, refCount: false })
    );
    this.unitsCatalogCache.set(cacheKey, req$);
    return req$;
  }

  /**
   * Fetches published curriculum quizzes for a specific grade & term grouped by units.
   */
  getGradeQuizzes(curriculum: string, gradeLevel: string, term?: string): Observable<IGradeQuizzesResponse> {
    const cacheKey = `${curriculum}|${gradeLevel}|${term || ''}`;
    const cached = this.gradeQuizzesCache.get(cacheKey);
    if (cached) return cached;

    let params = new HttpParams()
      .set('curriculum', curriculum)
      .set('gradeLevel', gradeLevel);
    if (term) {
      params = params.set('term', term);
    }
    const req$ = this.http.get<{ success: boolean; data: IGradeQuizzesResponse }>(
      `${this.apiBase}/public/grade-quizzes`,
      { params }
    ).pipe(
      map(res => res?.data || { units: [], generalQuizzes: [] }),
      catchError(() => {
        this.gradeQuizzesCache.delete(cacheKey);
        return of({ units: [], generalQuizzes: [] });
      }),
      shareReplay({ bufferSize: 1, refCount: false })
    );
    this.gradeQuizzesCache.set(cacheKey, req$);
    return req$;
  }

  /**
   * Fetches syllabus and contents inside a unit package.
   */
  getUnitContents(unitId: string): Observable<any> {
    return this.http.get<{ success: boolean; data: any }>(
      `${this.apiBase}/units/${unitId}/curriculum-contents`
    ).pipe(
      map(res => res?.data || null),
      catchError(() => of(null))
    );
  }

  /**
   * Submits anonymous placement answers and receives attemptId + initial score.
   */
  submitAnonymousPlacement(payload: ISubmitPlacementPayload): Observable<ISubmitPlacementResult> {
    return this.http.post<{ success: boolean; data: ISubmitPlacementResult }>(
      `${this.apiBase}/public/placement-test/submit-anonymous`,
      payload
    ).pipe(
      map(res => res.data),
      catchError(() => {
        // Fallback mock result for offline/local demonstration
        const score = payload.answers.length * 10;
        const maxScore = payload.answers.length * 10;
        return of({
          attemptId: 'att_' + Math.random().toString(36).substring(2, 10),
          score,
          maxScore,
          percentage: 85,
          passed: true,
          totalQuestions: payload.answers.length,
          correctAnswersCount: Math.ceil(payload.answers.length * 0.85),
          isUnlocked: false
        });
      })
    );
  }

  /**
   * Claims and unlocks a placement attempt for an authenticated student after login/signup.
   */
  claimPlacementAttempt(attemptId: string): Observable<ISubmitPlacementResult | null> {
    return this.http.post<{ success: boolean; data: ISubmitPlacementResult }>(
      `${this.apiBase}/public/placement-test/${attemptId}/claim`,
      {}
    ).pipe(
      map(res => res?.data || null),
      catchError(() => of(null))
    );
  }

  /**
   * Retrieves the latest authenticated student's placement attempt.
   */
  getMyPlacementAttempt(): Observable<ISubmitPlacementResult | null> {
    return this.http.get<{ success: boolean; data: any }>(
      `${this.apiBase}/public/placement-test/my-attempt`
    ).pipe(
      map(res => {
        const d = res?.data;
        if (!d) return null;
        const pct = d.percentage ?? d.scorePercentage ?? 0;
        const totalQ = d.totalQuestions ?? 0;
        const correctCnt = d.correctAnswersCount ?? d.correctCount ?? 0;
        return {
          attemptId: d.attemptId,
          curriculum: d.curriculum,
          gradeLevel: d.gradeLevel,
          academicTerm: d.academicTerm,
          score: d.score ?? correctCnt,
          maxScore: d.maxScore ?? Math.max(1, totalQ),
          percentage: pct,
          passed: d.passed ?? pct >= 50,
          totalQuestions: totalQ,
          correctAnswersCount: correctCnt,
          isUnlocked: true
        } as ISubmitPlacementResult;
      }),
      catchError(() => of(null))
    );
  }

  /**
   * Unlocks placement report with Lead info (Name + WhatsApp Phone).
   */
  unlockPlacement(
    attemptId: string,
    payload: IUnlockPlacementPayload
  ): Observable<IUnlockPlacementResult> {
    return this.http.post<{ success: boolean; data: IUnlockPlacementResult }>(
      `${this.apiBase}/public/placement-test/${attemptId}/unlock`,
      payload
    ).pipe(
      map(res => res.data)
    );
  }

  /**
   * Completes student profile with WhatsApp, parent phone, curriculum, and conditional governorate.
   */
  completeStudentProfile(payload: ICompleteProfilePayload): Observable<ICompleteProfileResult> {
    return this.http.post<{ success: boolean; data: any }>(
      `${this.apiBase}/auth/complete-student-profile`,
      payload
    ).pipe(
      map(res => {
        const d = res.data;
        const code = d.studentCode || d.studentHaCode || d.user?.studentCode || d.user?.student_code;
        return {
          studentHaCode: code,
          token: d.token,
          user: {
            _id: d.user?.id || d.user?._id,
            full_name: d.user?.fullName || d.user?.full_name || payload.fullName,
            email: d.user?.email || `${code.toLowerCase()}@spidermath.edu`,
            role: d.user?.role || 'STUDENT',
            student_ha_code: code,
            curriculum: d.user?.curriculum || payload.curriculum,
            grade_level: d.user?.gradeLevel || d.user?.grade_level || payload.gradeLevel,
            academic_term: d.user?.academicTerm || d.user?.academic_term || payload.academicTerm,
            governorate: d.user?.governorate || payload.governorate || undefined
          }
        };
      })
    );
  }

  private getFallbackLandingData(): IPublicLandingData {
    return {
      heroHeadlineAr: 'التميز الرياضي المتقدم',
      heroHeadlineEn: 'Advanced Mathematics Mastery',
      heroSubheadlineAr: 'إعداد جامعي وتميز لطلاب الثانوية العامة والأنظمة الدولية (الثانوية العامة • IGCSE • SAT)',
      heroSubheadlineEn: 'University-Prep & High School Excellence (Thanweya Amma • IGCSE • SAT)',
      heroBadgeAr: 'Spider Math✦ المنظومة الهندسية الرائدة',
      heroBadgeEn: 'Spider Math✦ Engineering Excellence',
      heroCtaPrimaryAr: 'استكشف المناهج',
      heroCtaPrimaryEn: 'Explore Curricula',
      heroCtaSecondaryAr: 'امتحان تحديد المستوى المجاني',
      heroCtaSecondaryEn: 'Free Placement Test',
      heroVideoUrl: 'https://www.youtube.com/watch?v=AOtzdDq7vrI',
      announcementBannerText: '✦ خصم 20% لفترة محدودة على اشتراك باقات الترم الأول بمناسبة تدشين المنصة ✦',
      announcementBannerTextEn: '✦ 20% Limited Discount on Term 1 Master Packages for Platform Launch ✦',
      isAnnouncementActive: false,
      activeAcademicYear: '2026 / 2027',
      activeAcademicTerm: 'TERM_1',
      aboutHeadlineAr: 'تعلم تفاعلي\nالمفاهيم أولاً\nبمنهجية هندسية',
      aboutHeadlineEn: 'Interactive\nConcept-First\nLearning',
      curriculumBadgeAr: 'المسارات الأكاديمية والمناهج',
      curriculumBadgeEn: 'Academic Tracks & Curriculums',
      curriculumTitleAr: 'استكشف مساراتنا الأكاديمية',
      curriculumTitleEn: 'Explore Our Curricula',
      curriculumSubtitleAr: 'مناهج تعليمية متكاملة مصممة بأعلى معايير الجودة لتناسب نظامك الدراسي',
      curriculumSubtitleEn: 'Comprehensive educational tracks designed with high engineering standards',
      placementRibbonAr: 'مجاني',
      placementRibbonEn: 'Free',
      placementBadgeAr: 'اختبار تحديد المستوى وتقييم مستواك الفعلي',
      placementBadgeEn: 'Free Placement & Diagnostic Assessment',
      placementHeadlineAr: 'اختبار تحديد المستوى واكتشاف نقاط القوة والضعف',
      placementHeadlineEn: 'Smart Diagnostic Skill Assessment',
      placementSubtitleAr: 'تقييم تشخيصي تفاعلي ذكي يقيس مهاراتك التأسيسية وحل المسائل التحليلية لتحديد خطتك الأكاديمية بدقة وبإشراف مباشر من المهندسة هبة عبدالوهاب.',
      placementSubtitleEn: 'Interactive diagnostic assessment designed to evaluate core foundational concepts and analytical problem solving with instant insights.',
      placementFeature1Ar: 'تقييم ذكي ومباشر',
      placementFeature1En: 'Instant Diagnostic Feedback',
      placementFeature2Ar: 'تقرير مفصل بنقاط القوة والضعف',
      placementFeature2En: 'Strengths & Weaknesses Report',
      placementFeature3Ar: 'متابعة شخصية من م/ هبة عبدالوهاب',
      placementFeature3En: 'Eng. Heba Follow-up',
      placementCtaAr: 'ابدأ الآن',
      placementCtaEn: 'Start now',
      teacherBio: {
        nameAr: 'المهندسة / هبة عبدالوهاب',
        nameEn: 'Eng. Heba Abdel-Wahab',
        titleAr: 'كبير محاضري الرياضيات للشهادات العامة والدولية وخبير الدبلومة الأمريكية و Desmos',
        titleEn: 'Principal Mathematics Educator, American Diploma & Desmos Graphing Specialist',
        bioAr: 'خبرة تزيد عن 14 عاماً في تدريس وتبسيط مناهج الرياضيات المصرية والخليجية والدولية (IGCSE) والدبلومة الأمريكية (SAT/EST/ACT). متخصصة في توظيف حاسبة ديسموس البيانية وحل المسائل الهندسية المعقدة بأسهل الطرق.',
        bioEn: 'Over 14 years of excellence in teaching Egyptian, Gulf, IGCSE, and American Diploma Mathematics with deep interactive mastery of the Desmos Graphing Calculator.',
        yearsOfExperience: 14,
        totalStudentsTaught: 8500,
        avatarUrl: '/assets/branding/spider-math-logo-v3.webp?v=4',
        qualifications: [
          'بكالوريوس هندسة — جامعة القاهرة مع مرتبة الشرف',
          'خبير معتمد ومحاضر دولي في حاسبة Desmos البيانية المتقدمة',
          'مدرب معتمد لاختبارات الـ SAT I/II و EST I/II و ACT Math',
          'أعلى نسب تفوق في الثانوية العامة والشهادة الإعدادية لسنوات متتالية'
        ]
      },
      schedules: [],
      pricingPackages: [
        {
          _id: 'pkg_sec3_term1',
          curriculum: 'EGYPTIAN',
          gradeLevel: 'SEC_3',
          term: 'TERM_1',
          type: 'STUDY_UNIT',
          titleAr: 'باقة التفاضل والتكامل الكاملة (الترم الأول)',
          titleEn: 'Comprehensive Calculus Master Package',
          descriptionAr: 'شرح تفاعلي لكافة الدروس، بنك أسئلة بنك المعرفة والوزارة، امتحانات أسبوعية وكويزات تصحيح آلي.',
          descriptionEn: 'Full video lectures, smart question banks, weekly homeworks and automated auto-grading quizzes.',
          priceEgp: 450,
          originalPriceEgp: 600,
          isPopular: true,
          featuresAr: [
            'مشاهدة غير محدودة للمحاضرات بجودة HD مع حماية DRM',
            'مذكرات وتلخيصات PDF قابلة للمطالعة المباشرة',
            'واجبات أسبوعية ومتابعة دقيقة للأخطاء مع م/ هبة',
            'شروحات خاصة لحاسبة ديسموس البيانية'
          ],
          featuresEn: [
            'Unlimited DRM-protected HD lecture streaming',
            'Direct in-browser interactive PDF study handouts',
            'Weekly homeworks and error-diagnostic feedback',
            'Exclusive Desmos Graphing Calculator walkthroughs'
          ]
        },
        {
          _id: 'pkg_sat_master',
          curriculum: 'AMERICAN',
          gradeLevel: 'SAT_1',
          term: 'TERM_1',
          type: 'FINAL_REVISION',
          titleAr: 'معسكر مراجعة الـ Digital SAT Math المكثف',
          titleEn: 'Digital SAT Math Intensive Bootcamp',
          descriptionAr: 'تدريب مكثف على نماذج Bluebook الرسمية واستراتيجيات السرعة والحل العكسي بحاسبة Desmos.',
          descriptionEn: 'High-yield Bluebook test drills, backsolving tactics, and speed optimization via Desmos.',
          priceEgp: 850,
          originalPriceEgp: 1100,
          isPopular: true,
          featuresAr: [
            'أكثر من 500 سؤال محاكي للامتحان الفعلي مع الحل بالفيديو',
            'تطبيق استراتيجيات توفير الوقت بديسموس لتوفير 40% من وقت الامتحان',
            'امتحان تحديد مستوى دقيق وتقارير تقدم تفصيلية',
            'جروب مناقشات واتساب خاص للمتابعة المباشرة'
          ],
          featuresEn: [
            '500+ Bluebook-style questions with video walkthroughs',
            'Desmos speed hacks to save up to 40% of test time',
            'Detailed diagnostic reports and skill breakdown',
            'Direct WhatsApp study circle with Eng. Heba'
          ]
        }
      ],
      whatsappSupportNumber: '',
      contactChannels: {
        subscription_whatsapp: '',
        support_whatsapp: ''
      },
      hallOfFameBadgeAr: 'لوحة الشرف • أبطال الرياضيات',
      hallOfFameBadgeEn: 'Hall of Fame • Top Math Masters',
      hallOfFameTitleAr: 'لوحة الشرف والتفوق الأكاديمي',
      hallOfFameTitleEn: 'Academic Hall of Fame & Honor Roll',
      hallOfFameSubtitleAr: 'نخبة طلابنا الذين حققوا العلامات الكاملة وأعلى مراتب التميز والذكاء الرياضي.',
      hallOfFameSubtitleEn: 'Elite students who achieved perfect scores and mathematical excellence across all academic curricula.',
      honorBoardList: []
    };
  }
}
