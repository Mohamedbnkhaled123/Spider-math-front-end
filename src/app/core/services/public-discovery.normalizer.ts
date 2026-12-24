import {
  ICompleteProfilePayload,
  ICompleteProfileResult,
  IPlacementTestResponse,
  IPublicLandingData,
  IScheduleItem,
  ISubmitPlacementResult
} from './public-discovery.models';
import {
  IDailyMotivationalMessage,
  IPublicSocialProofResponse,
  IResolvedDailyMessage
} from './analytics.models';
import {
  AcademicTermCode,
  CurriculumCode,
  CurriculumTrackTermMeta,
  curriculumHasTerms
} from '../constants/curriculum-tree.constant';
import { normalizePlacementQuestion } from '../utils/quiz-question-normalizer.util';

const DEFAULT_QUALIFICATIONS_EN: string[] = [
  'B.Sc. in Engineering — Cairo University with Honors',
  'Certified International Desmos Graphing Calculator Specialist',
  'Certified Instructor for SAT I/II, EST I/II and ACT Math',
  'Consistent top scores and highest student rankings year over year'
];

function pickOpt(camelVal: unknown, snakeVal: unknown, fallback: string): string {
  if (typeof camelVal === 'string') return camelVal;
  if (typeof snakeVal === 'string') return snakeVal;
  return fallback;
}

function pickReq(camelVal: unknown, snakeVal: unknown, fallback: string): string {
  if (typeof camelVal === 'string' && camelVal.trim().length > 0) return camelVal;
  if (typeof snakeVal === 'string' && snakeVal.trim().length > 0) return snakeVal;
  return fallback;
}

function normalizeMotivationalMessages(
  rawList: unknown,
  fallback: IDailyMotivationalMessage[] | undefined
): IDailyMotivationalMessage[] {
  if (!Array.isArray(rawList) || rawList.length === 0) {
    return fallback ? [...fallback] : [];
  }
  const cleaned = rawList
    .filter((item): item is { ar?: unknown; en?: unknown } => Boolean(item && typeof item === 'object'))
    .map((item) => ({
      ar: typeof item.ar === 'string' ? item.ar.trim() : '',
      en: typeof item.en === 'string' ? item.en.trim() : ''
    }))
    .filter((item) => item.ar.length > 0 && item.en.length > 0);
  return cleaned.length > 0 ? cleaned : fallback ? [...fallback] : [];
}

function normalizeSocialProof(raw: any): IPublicSocialProofResponse | null {
  if (!raw || typeof raw !== 'object') return null;
  const enabled = Boolean(raw.enabled);
  const stats = raw.stats && typeof raw.stats === 'object'
    ? {
        totalStudents: Number(raw.stats.totalStudents ?? 0),
        totalAssessmentsSolved: Number(raw.stats.totalAssessmentsSolved ?? 0),
        totalDownloads: Number(raw.stats.totalDownloads ?? 0),
        placementTestsTaken: Number(raw.stats.placementTestsTaken ?? 0)
      }
    : null;
  return { enabled, stats };
}

function normalizeResolvedDailyMessage(raw: any): IResolvedDailyMessage | null {
  if (!raw || typeof raw !== 'object') return null;
  const ar = typeof raw.ar === 'string' ? raw.ar.trim() : '';
  const en = typeof raw.en === 'string' ? raw.en.trim() : '';
  if (!ar || !en) return null;
  return {
    ar,
    en,
    dayIndex: Number(raw.dayIndex ?? 0),
    totalMessages: Number(raw.totalMessages ?? 1)
  };
}

export function normalizeLandingCmsPayload(
  raw: any,
  fallback: IPublicLandingData
): IPublicLandingData {
  if (!raw) return fallback;

  const rawSchedules = Array.isArray(raw.schedulesTable)
    ? raw.schedulesTable
    : Array.isArray(raw.schedules_table)
      ? raw.schedules_table
      : Array.isArray(raw.schedules)
        ? raw.schedules
        : [];

  const normalizedSchedules: IScheduleItem[] = rawSchedules.map((s: any) => {
    const schedCurr = s.curriculum || 'EGYPTIAN';
    const schedGrade = s.gradeLevel || s.grade_level || 'SEC_3';
    return {
      curriculum: schedCurr,
      gradeLevel: schedGrade,
      term: curriculumHasTerms(schedCurr, schedGrade)
        ? s.term || s.academic_term || 'TERM_1'
        : null,
      dayOfWeekAr: s.dayOfWeekAr || s.days_ar || s.dayOfWeek || 'الأحد والثلاثاء',
      dayOfWeekEn: s.dayOfWeekEn || s.days_en || 'Sun & Tue',
      dayOfWeek: s.dayOfWeek || s.days_ar || s.dayOfWeekAr || 'الأحد والثلاثاء',
      timeSlot: s.timeSlot || s.time_slot || '',
      lectureTitleAr: s.lectureTitleAr || s.lectureSubject || s.lecture_subject || '',
      lectureTitleEn: s.lectureTitleEn || '',
      lectureSubject: s.lectureSubject || s.lecture_subject || s.lectureTitleAr || ''
    };
  });

  const teacherQualificationsAr =
    raw.teacherQualificationsAr?.length > 0
      ? raw.teacherQualificationsAr
      : raw.teacher_qualifications_ar?.length > 0
        ? raw.teacher_qualifications_ar
        : fallback.teacherBio.qualifications;

  const teacherQualificationsEn =
    raw.teacherQualificationsEn?.length > 0
      ? raw.teacherQualificationsEn
      : raw.teacher_qualifications_en?.length > 0
        ? raw.teacher_qualifications_en
        : DEFAULT_QUALIFICATIONS_EN;

  const teacherNameAr = raw.teacherNameAr || raw.teacher_name_ar || fallback.teacherBio.nameAr;
  const teacherNameEn = raw.teacherNameEn || raw.teacher_name_en || fallback.teacherBio.nameEn;
  const teacherTitleAr = raw.teacherTitleAr || raw.teacher_title_ar || fallback.teacherBio.titleAr;
  const teacherTitleEn = raw.teacherTitleEn || raw.teacher_title_en || fallback.teacherBio.titleEn;
  const teacherBioAr = raw.teacherBioAr || raw.teacher_bio_ar || fallback.teacherBio.bioAr;
  const teacherBioEn = raw.teacherBioEn || raw.teacher_bio_en || fallback.teacherBio.bioEn;

  return {
    heroHeadlineAr: pickReq(raw.heroHeadlineAr, raw.hero_headline_ar, fallback.heroHeadlineAr || ''),
    heroHeadlineEn: pickReq(raw.heroHeadlineEn, raw.hero_headline_en, fallback.heroHeadlineEn || ''),
    heroSubheadlineAr: pickReq(raw.heroSubheadlineAr, raw.hero_subheadline_ar, fallback.heroSubheadlineAr || ''),
    heroSubheadlineEn: pickReq(raw.heroSubheadlineEn, raw.hero_subheadline_en, fallback.heroSubheadlineEn || ''),
    heroVideoUrl: raw.heroVideoUrl || raw.hero_video_url || fallback.heroVideoUrl || '',
    announcementBannerText: pickOpt(raw.announcementBannerText, raw.announcement_banner_text, fallback.announcementBannerText || ''),
    isAnnouncementActive: raw.isAnnouncementActive ?? raw.is_announcement_active ?? fallback.isAnnouncementActive,
    activeAcademicYear: raw.activeAcademicYear || raw.active_academic_year || fallback.activeAcademicYear,
    activeAcademicTerm: raw.activeAcademicTerm || raw.active_academic_term || fallback.activeAcademicTerm || 'TERM_1',
    announcementBannerTextEn: pickOpt(raw.announcementBannerTextEn, raw.announcement_banner_text_en, fallback.announcementBannerTextEn || ''),

    heroBadgeAr: pickOpt(raw.heroBadgeAr, raw.hero_badge_ar, fallback.heroBadgeAr || ''),
    heroBadgeEn: pickOpt(raw.heroBadgeEn, raw.hero_badge_en, fallback.heroBadgeEn || ''),
    heroCtaPrimaryAr: pickReq(raw.heroCtaPrimaryAr, raw.hero_cta_primary_ar, fallback.heroCtaPrimaryAr || ''),
    heroCtaPrimaryEn: pickReq(raw.heroCtaPrimaryEn, raw.hero_cta_primary_en, fallback.heroCtaPrimaryEn || ''),
    heroCtaSecondaryAr: pickOpt(raw.heroCtaSecondaryAr, raw.hero_cta_secondary_ar, fallback.heroCtaSecondaryAr || ''),
    heroCtaSecondaryEn: pickOpt(raw.heroCtaSecondaryEn, raw.hero_cta_secondary_en, fallback.heroCtaSecondaryEn || ''),

    aboutHeadlineAr: pickReq(raw.aboutHeadlineAr, raw.about_headline_ar, fallback.aboutHeadlineAr || ''),
    aboutHeadlineEn: pickReq(raw.aboutHeadlineEn, raw.about_headline_en, fallback.aboutHeadlineEn || ''),

    teacherNameAr,
    teacherNameEn,
    teacherTitleAr,
    teacherTitleEn,
    teacherBioAr,
    teacherBioEn,
    teacherQualificationsAr,
    teacherQualificationsEn,
    teacherWhatsappCtaAr: raw.teacherWhatsappCtaAr || raw.teacher_whatsapp_cta_ar || 'تواصل مباشرة مع فريق م/ هبة عبر واتساب',
    teacherWhatsappCtaEn: raw.teacherWhatsappCtaEn || raw.teacher_whatsapp_cta_en || 'Direct WhatsApp Consultation',

    curriculumBadgeAr: pickOpt(raw.curriculumBadgeAr, raw.curriculum_badge_ar, fallback.curriculumBadgeAr || ''),
    curriculumBadgeEn: pickOpt(raw.curriculumBadgeEn, raw.curriculum_badge_en, fallback.curriculumBadgeEn || ''),
    curriculumTitleAr: pickReq(raw.curriculumTitleAr, raw.curriculum_title_ar, fallback.curriculumTitleAr || ''),
    curriculumTitleEn: pickReq(raw.curriculumTitleEn, raw.curriculum_title_en, fallback.curriculumTitleEn || ''),
    curriculumSubtitleAr: pickOpt(raw.curriculumSubtitleAr, raw.curriculum_subtitle_ar, fallback.curriculumSubtitleAr || ''),
    curriculumSubtitleEn: pickOpt(raw.curriculumSubtitleEn, raw.curriculum_subtitle_en, fallback.curriculumSubtitleEn || ''),

    placementRibbonAr: pickOpt(raw.placementRibbonAr, raw.placement_ribbon_ar, fallback.placementRibbonAr || ''),
    placementRibbonEn: pickOpt(raw.placementRibbonEn, raw.placement_ribbon_en, fallback.placementRibbonEn || ''),
    placementHeadlineAr: pickReq(raw.placementHeadlineAr, raw.placement_headline_ar, fallback.placementHeadlineAr || ''),
    placementHeadlineEn: pickReq(raw.placementHeadlineEn, raw.placement_headline_en, fallback.placementHeadlineEn || ''),
    placementSubtitleAr: pickReq(raw.placementSubtitleAr, raw.placement_subtitle_ar, fallback.placementSubtitleAr || ''),
    placementSubtitleEn: pickReq(raw.placementSubtitleEn, raw.placement_subtitle_en, fallback.placementSubtitleEn || ''),
    placementFeature1Ar: pickOpt(raw.placementFeature1Ar, raw.placement_feature_1_ar, fallback.placementFeature1Ar || ''),
    placementFeature1En: pickOpt(raw.placementFeature1En, raw.placement_feature_1_en, fallback.placementFeature1En || ''),
    placementFeature2Ar: pickOpt(raw.placementFeature2Ar, raw.placement_feature_2_ar, fallback.placementFeature2Ar || ''),
    placementFeature2En: pickOpt(raw.placementFeature2En, raw.placement_feature_2_en, fallback.placementFeature2En || ''),
    placementFeature3Ar: pickOpt(raw.placementFeature3Ar, raw.placement_feature_3_ar, fallback.placementFeature3Ar || ''),
    placementFeature3En: pickOpt(raw.placementFeature3En, raw.placement_feature_3_en, fallback.placementFeature3En || ''),
    placementCtaAr: pickReq(raw.placementCtaAr, raw.placement_cta_ar, fallback.placementCtaAr || ''),
    placementCtaEn: pickReq(raw.placementCtaEn, raw.placement_cta_en, fallback.placementCtaEn || ''),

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
      nameAr: teacherNameAr,
      nameEn: teacherNameEn,
      titleAr: teacherTitleAr,
      titleEn: teacherTitleEn,
      bioAr: teacherBioAr,
      bioEn: teacherBioEn,
      yearsOfExperience: fallback.teacherBio.yearsOfExperience,
      totalStudentsTaught: fallback.teacherBio.totalStudentsTaught,
      avatarUrl: fallback.teacherBio.avatarUrl,
      qualifications: teacherQualificationsAr
    },
    schedules: normalizedSchedules,
    pricingPackages:
      raw.pricingPackages?.length > 0
        ? raw.pricingPackages
        : raw.pricing_packages?.length > 0
          ? raw.pricing_packages
          : fallback.pricingPackages,
    whatsappSupportNumber:
      raw.supportWhatsapp ||
      raw.contact_channels?.support_whatsapp ||
      raw.contact_channels?.subscription_whatsapp ||
      fallback.whatsappSupportNumber,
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
    hallOfFameBadgeAr: pickOpt(raw.hallOfFameBadgeAr, raw.hall_of_fame_badge_ar, fallback.hallOfFameBadgeAr || ''),
    hallOfFameBadgeEn: pickOpt(raw.hallOfFameBadgeEn, raw.hall_of_fame_badge_en, fallback.hallOfFameBadgeEn || ''),
    hallOfFameTitleAr: pickReq(raw.hallOfFameTitleAr, raw.hall_of_fame_title_ar, fallback.hallOfFameTitleAr || ''),
    hallOfFameTitleEn: pickReq(raw.hallOfFameTitleEn, raw.hall_of_fame_title_en, fallback.hallOfFameTitleEn || ''),
    hallOfFameSubtitleAr: pickReq(raw.hallOfFameSubtitleAr, raw.hall_of_fame_subtitle_ar, fallback.hallOfFameSubtitleAr || ''),
    hallOfFameSubtitleEn: pickReq(raw.hallOfFameSubtitleEn, raw.hall_of_fame_subtitle_en, fallback.hallOfFameSubtitleEn || ''),
    honorCtaTitleAr: pickReq(raw.honorCtaTitleAr, raw.honor_cta_title_ar, fallback.honorCtaTitleAr || ''),
    honorCtaTitleEn: pickReq(raw.honorCtaTitleEn, raw.honor_cta_title_en, fallback.honorCtaTitleEn || ''),
    honorCtaSubtitleAr: pickReq(raw.honorCtaSubtitleAr, raw.honor_cta_subtitle_ar, fallback.honorCtaSubtitleAr || ''),
    honorCtaSubtitleEn: pickReq(raw.honorCtaSubtitleEn, raw.honor_cta_subtitle_en, fallback.honorCtaSubtitleEn || ''),
    honorCtaButtonAr: pickReq(raw.honorCtaButtonAr, raw.honor_cta_button_ar, fallback.honorCtaButtonAr || ''),
    honorCtaButtonEn: pickReq(raw.honorCtaButtonEn, raw.honor_cta_button_en, fallback.honorCtaButtonEn || ''),
    testimonialsBadgeAr: pickOpt(raw.testimonialsBadgeAr, raw.testimonials_badge_ar, fallback.testimonialsBadgeAr || ''),
    testimonialsBadgeEn: pickOpt(raw.testimonialsBadgeEn, raw.testimonials_badge_en, fallback.testimonialsBadgeEn || ''),
    testimonialsTitleAr: pickReq(raw.testimonialsTitleAr, raw.testimonials_title_ar, fallback.testimonialsTitleAr || ''),
    testimonialsTitleEn: pickReq(raw.testimonialsTitleEn, raw.testimonials_title_en, fallback.testimonialsTitleEn || ''),
    testimonialsSubtitleAr: pickOpt(raw.testimonialsSubtitleAr, raw.testimonials_subtitle_ar, fallback.testimonialsSubtitleAr || ''),
    testimonialsSubtitleEn: pickOpt(raw.testimonialsSubtitleEn, raw.testimonials_subtitle_en, fallback.testimonialsSubtitleEn || ''),
    honorBoardList:
      raw.honorBoardList?.length > 0
        ? raw.honorBoardList
        : raw.honor_board_list?.length > 0
          ? raw.honor_board_list
          : fallback.honorBoardList,
    showPublicSocialProof:
      raw.showPublicSocialProof ??
      raw.show_public_social_proof ??
      fallback.showPublicSocialProof ??
      true,
    dailyMotivationalMessages: normalizeMotivationalMessages(
      raw.dailyMotivationalMessages ?? raw.daily_motivational_messages,
      fallback.dailyMotivationalMessages
    ),
    todayMotivationalMessage: normalizeResolvedDailyMessage(
      raw.todayMotivationalMessage ?? raw.today_motivational_message
    ),
    publicSocialProof: normalizeSocialProof(
      raw.publicSocialProof ?? raw.public_social_proof
    )
  };
}

export function normalizePlacementTestResponse(
  raw: any,
  curriculum: CurriculumCode,
  gradeLevel: string,
  term?: AcademicTermCode | null,
  tracks?: readonly CurriculumTrackTermMeta[]
): IPlacementTestResponse {
  const resolvedCurriculum = (raw?.curriculum || curriculum) as CurriculumCode;
  const resolvedGrade = raw?.grade_level || raw?.gradeLevel || gradeLevel;
  const hasTerms = curriculumHasTerms(resolvedCurriculum, resolvedGrade, tracks);
  const resolvedTerm: AcademicTermCode | null = hasTerms
    ? ((raw?.academic_term || raw?.academicTerm || term || 'TERM_1') as AcademicTermCode)
    : null;

  if (!raw || raw.hasTest === false || !Array.isArray(raw.questions) || raw.questions.length === 0) {
    return {
      hasTest: false,
      assessment_id: '',
      title: raw?.titleAr || raw?.title || `امتحان تحديد المستوى — ${curriculum} (${gradeLevel})`,
      curriculum,
      grade_level: gradeLevel,
      academic_term: resolvedTerm,
      total_questions: 0,
      time_limit_minutes: 15,
      questions: []
    };
  }

  const defaultDesmos = raw.graphCalculator === 'DESMOS' || raw.graph_calculator === 'DESMOS';
  return {
    hasTest: true,
    assessment_id: raw.assessment_id || raw.assessmentId || `placement_${curriculum}_${gradeLevel}`,
    title: raw.title || raw.titleAr || `امتحان تحديد المستوى — ${curriculum} (${gradeLevel})`,
    curriculum: resolvedCurriculum,
    grade_level: resolvedGrade,
    academic_term: resolvedTerm,
    total_questions: raw.questions.length,
    time_limit_minutes: raw.time_limit_minutes || raw.timeLimitMinutes || 15,
    graph_calculator: defaultDesmos ? 'DESMOS' : 'NONE',
    questions: raw.questions.map((q: any, qIdx: number) =>
      normalizePlacementQuestion(q, qIdx, defaultDesmos)
    )
  };
}

export function normalizeMyPlacementAttempt(
  raw: any,
  tracks?: readonly CurriculumTrackTermMeta[]
): ISubmitPlacementResult | null {
  if (!raw) return null;
  const pct = raw.percentage ?? raw.scorePercentage ?? 0;
  const totalQ = raw.totalQuestions ?? 0;
  const correctCnt = raw.correctAnswersCount ?? raw.correctCount ?? 0;
  const hasTerms = curriculumHasTerms(raw.curriculum, raw.gradeLevel, tracks);
  return {
    attemptId: raw.attemptId,
    curriculum: raw.curriculum,
    gradeLevel: raw.gradeLevel,
    academicTerm: hasTerms ? raw.academicTerm ?? undefined : undefined,
    score: raw.score ?? correctCnt,
    maxScore: raw.maxScore ?? Math.max(1, totalQ),
    percentage: pct,
    passed: raw.passed ?? pct >= 50,
    totalQuestions: totalQ,
    correctAnswersCount: correctCnt,
    isUnlocked: true
  };
}

export function normalizeCompleteProfileResponse(
  raw: any,
  payload: ICompleteProfilePayload,
  tracks?: readonly CurriculumTrackTermMeta[]
): ICompleteProfileResult {
  const code = raw.studentCode || raw.studentHaCode || raw.user?.studentCode || raw.user?.student_code;
  const resolvedCurriculum = raw.user?.curriculum || payload.curriculum;
  const resolvedGrade = raw.user?.gradeLevel || raw.user?.grade_level || payload.gradeLevel;
  const hasTerms = curriculumHasTerms(resolvedCurriculum, resolvedGrade, tracks);
  return {
    studentHaCode: code,
    token: raw.token,
    user: {
      _id: raw.user?.id || raw.user?._id,
      full_name: raw.user?.fullName || raw.user?.full_name || payload.fullName,
      email: raw.user?.email || `${(code || '').toLowerCase()}@spidermath.edu`,
      role: raw.user?.role || 'STUDENT',
      student_ha_code: code,
      curriculum: resolvedCurriculum,
      grade_level: resolvedGrade,
      academic_term: hasTerms
        ? raw.user?.academicTerm || raw.user?.academic_term || payload.academicTerm || null
        : null,
      governorate: raw.user?.governorate || payload.governorate || undefined
    }
  };
}
