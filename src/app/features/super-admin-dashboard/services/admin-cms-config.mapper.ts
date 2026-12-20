import { DEFAULT_DAILY_MOTIVATIONAL_MESSAGES } from '../../../core/services/public-discovery.defaults';
import { IDailyMotivationalMessage } from '../../../core/services/analytics.models';
import { CmsConfigAdminItem } from '../super-admin-dashboard.models';

export const DEFAULT_ADMIN_CMS_CONFIG: CmsConfigAdminItem = {
  heroHeadlineAr: 'تعلم الرياضيات بأعلى المعايير الهندسية مع المهندسة هبة عبد الوهاب',
  heroSubheadlineAr:
    'منصة تفاعلية مخصصة للثانوية العامة والأنظمة الدولية بنظام حماية متطور واستراتيجيات ديسموس البيانية.',
  heroVideoUrl: '',
  announcementBannerText: 'خصم 20% لفترة محدودة على اشتراك باقات الترم الأول بمناسبة تدشين المنصة',
  isAnnouncementActive: true,
  supportWhatsapp: '01012345678',
  supportTelegram: '',
  facebookUrl: '',
  youtubeUrl: '',
  activeAcademicYear: '2026 / 2027',
  activeAcademicTerm: 'TERM_1',
  landingUnitIds: [],
  hallOfFameBadgeAr: 'لوحة الشرف • أبطال الرياضيات',
  hallOfFameBadgeEn: 'Hall of Fame • Top Math Masters',
  hallOfFameTitleAr: 'لوحة الشرف والتفوق الأكاديمي',
  hallOfFameTitleEn: 'Academic Hall of Fame & Honor Roll',
  hallOfFameSubtitleAr: 'نخبة طلابنا الذين حققوا العلامات الكاملة وأعلى مراتب التميز والذكاء الرياضي.',
  hallOfFameSubtitleEn:
    'Elite students who achieved perfect scores and mathematical excellence across all academic curricula.',
  honorBoardList: [],
  showPublicSocialProof: true,
  dailyMotivationalMessages: [...DEFAULT_DAILY_MOTIVATIONAL_MESSAGES]
};

function normalizeDailyMotivationalMessages(
  rawList: unknown,
  fallback: IDailyMotivationalMessage[] | undefined
): IDailyMotivationalMessage[] {
  const defaultPool =
    fallback && fallback.length > 0 ? fallback : DEFAULT_DAILY_MOTIVATIONAL_MESSAGES;
  if (!Array.isArray(rawList) || rawList.length === 0) {
    return defaultPool.map((m) => ({ ...m }));
  }
  const normalized = rawList
    .filter((item): item is { ar?: unknown; en?: unknown } => Boolean(item && typeof item === 'object'))
    .map((item) => ({
      ar: typeof item.ar === 'string' ? item.ar.trim() : '',
      en: typeof item.en === 'string' ? item.en.trim() : ''
    }))
    .filter((item) => item.ar.length > 0 && item.en.length > 0);
  return normalized.length > 0 ? normalized : defaultPool.map((m) => ({ ...m }));
}

export function normalizeAdminCmsConfig(raw: any, current: CmsConfigAdminItem): CmsConfigAdminItem {
  const pickStr = (camel: unknown, snake: unknown, fallback = ''): string =>
    typeof camel === 'string' ? camel : typeof snake === 'string' ? snake : fallback;

  return {
    announcementBannerText: pickStr(raw.announcementBannerText, raw.announcement_banner_text, current.announcementBannerText || ''),
    announcementBannerTextEn: pickStr(raw.announcementBannerTextEn, raw.announcement_banner_text_en, current.announcementBannerTextEn || ''),
    isAnnouncementActive: raw.isAnnouncementActive ?? raw.is_announcement_active ?? true,
    heroHeadlineAr: raw.heroHeadlineAr || raw.hero_headline_ar || current.heroHeadlineAr,
    heroHeadlineEn: raw.heroHeadlineEn || raw.hero_headline_en || current.heroHeadlineEn,
    heroSubheadlineAr: raw.heroSubheadlineAr || raw.hero_subheadline_ar || current.heroSubheadlineAr,
    heroSubheadlineEn: raw.heroSubheadlineEn || raw.hero_subheadline_en || current.heroSubheadlineEn,
    heroBadgeAr: pickStr(raw.heroBadgeAr, raw.hero_badge_ar, current.heroBadgeAr || ''),
    heroBadgeEn: pickStr(raw.heroBadgeEn, raw.hero_badge_en, current.heroBadgeEn || ''),
    heroCtaPrimaryAr: raw.heroCtaPrimaryAr || raw.hero_cta_primary_ar || current.heroCtaPrimaryAr,
    heroCtaPrimaryEn: raw.heroCtaPrimaryEn || raw.hero_cta_primary_en || current.heroCtaPrimaryEn,
    heroCtaSecondaryAr: pickStr(raw.heroCtaSecondaryAr, raw.hero_cta_secondary_ar, current.heroCtaSecondaryAr || ''),
    heroCtaSecondaryEn: pickStr(raw.heroCtaSecondaryEn, raw.hero_cta_secondary_en, current.heroCtaSecondaryEn || ''),
    heroVideoUrl: raw.heroVideoUrl || raw.hero_video_url || current.heroVideoUrl || '',
    aboutHeadlineAr: raw.aboutHeadlineAr || raw.about_headline_ar || current.aboutHeadlineAr || '',
    aboutHeadlineEn: raw.aboutHeadlineEn || raw.about_headline_en || current.aboutHeadlineEn || '',
    teacherNameAr: raw.teacherNameAr || raw.teacher_name_ar || current.teacherNameAr,
    teacherNameEn: raw.teacherNameEn || raw.teacher_name_en || current.teacherNameEn,
    teacherTitleAr: raw.teacherTitleAr || raw.teacher_title_ar || current.teacherTitleAr,
    teacherTitleEn: raw.teacherTitleEn || raw.teacher_title_en || current.teacherTitleEn,
    teacherBioAr: raw.teacherBioAr || raw.teacher_bio_ar || current.teacherBioAr,
    teacherBioEn: raw.teacherBioEn || raw.teacher_bio_en || current.teacherBioEn,
    teacherQualificationsAr:
      raw.teacherQualificationsAr?.length > 0
        ? raw.teacherQualificationsAr
        : raw.teacher_qualifications_ar?.length > 0
          ? raw.teacher_qualifications_ar
          : current.teacherQualificationsAr,
    teacherQualificationsEn:
      raw.teacherQualificationsEn?.length > 0
        ? raw.teacherQualificationsEn
        : raw.teacher_qualifications_en?.length > 0
          ? raw.teacher_qualifications_en
          : current.teacherQualificationsEn,
    teacherWhatsappCtaAr: raw.teacherWhatsappCtaAr || raw.teacher_whatsapp_cta_ar || current.teacherWhatsappCtaAr,
    teacherWhatsappCtaEn: raw.teacherWhatsappCtaEn || raw.teacher_whatsapp_cta_en || current.teacherWhatsappCtaEn,
    curriculumBadgeAr: pickStr(raw.curriculumBadgeAr, raw.curriculum_badge_ar, current.curriculumBadgeAr || ''),
    curriculumBadgeEn: pickStr(raw.curriculumBadgeEn, raw.curriculum_badge_en, current.curriculumBadgeEn || ''),
    curriculumTitleAr: raw.curriculumTitleAr || raw.curriculum_title_ar || current.curriculumTitleAr,
    curriculumTitleEn: raw.curriculumTitleEn || raw.curriculum_title_en || current.curriculumTitleEn,
    curriculumSubtitleAr: pickStr(raw.curriculumSubtitleAr, raw.curriculum_subtitle_ar, current.curriculumSubtitleAr || ''),
    curriculumSubtitleEn: pickStr(raw.curriculumSubtitleEn, raw.curriculum_subtitle_en, current.curriculumSubtitleEn || ''),
    placementRibbonAr: pickStr(raw.placementRibbonAr, raw.placement_ribbon_ar, current.placementRibbonAr || ''),
    placementRibbonEn: pickStr(raw.placementRibbonEn, raw.placement_ribbon_en, current.placementRibbonEn || ''),
    placementHeadlineAr: raw.placementHeadlineAr || raw.placement_headline_ar || current.placementHeadlineAr,
    placementHeadlineEn: raw.placementHeadlineEn || raw.placement_headline_en || current.placementHeadlineEn,
    placementSubtitleAr: raw.placementSubtitleAr || raw.placement_subtitle_ar || current.placementSubtitleAr,
    placementSubtitleEn: raw.placementSubtitleEn || raw.placement_subtitle_en || current.placementSubtitleEn,
    placementFeature1Ar: pickStr(raw.placementFeature1Ar, raw.placement_feature_1_ar, current.placementFeature1Ar || ''),
    placementFeature1En: pickStr(raw.placementFeature1En, raw.placement_feature_1_en, current.placementFeature1En || ''),
    placementFeature2Ar: pickStr(raw.placementFeature2Ar, raw.placement_feature_2_ar, current.placementFeature2Ar || ''),
    placementFeature2En: pickStr(raw.placementFeature2En, raw.placement_feature_2_en, current.placementFeature2En || ''),
    placementFeature3Ar: pickStr(raw.placementFeature3Ar, raw.placement_feature_3_ar, current.placementFeature3Ar || ''),
    placementFeature3En: pickStr(raw.placementFeature3En, raw.placement_feature_3_en, current.placementFeature3En || ''),
    placementCtaAr: raw.placementCtaAr || raw.placement_cta_ar || current.placementCtaAr,
    placementCtaEn: raw.placementCtaEn || raw.placement_cta_en || current.placementCtaEn,
    supportWhatsapp: raw.supportWhatsapp || raw.contact_channels?.support_whatsapp || '01012345678',
    supportTelegram: raw.supportTelegram || raw.contact_channels?.telegram_url || '',
    facebookUrl: raw.facebookUrl || raw.contact_channels?.facebook_url || '',
    youtubeUrl: raw.youtubeUrl || raw.contact_channels?.youtube_channel_url || '',
    activeAcademicYear: raw.activeAcademicYear || raw.active_academic_year || '2026 / 2027',
    activeAcademicTerm: raw.activeAcademicTerm || raw.active_academic_term || current.activeAcademicTerm || 'TERM_1',
    landingUnitIds: raw.landingUnitIds || raw.landing_unit_ids || [],
    hallOfFameBadgeAr: pickStr(raw.hallOfFameBadgeAr, raw.hall_of_fame_badge_ar, current.hallOfFameBadgeAr || ''),
    hallOfFameBadgeEn: pickStr(raw.hallOfFameBadgeEn, raw.hall_of_fame_badge_en, current.hallOfFameBadgeEn || ''),
    hallOfFameTitleAr: raw.hallOfFameTitleAr || raw.hall_of_fame_title_ar || current.hallOfFameTitleAr || '',
    hallOfFameTitleEn: raw.hallOfFameTitleEn || raw.hall_of_fame_title_en || current.hallOfFameTitleEn || '',
    hallOfFameSubtitleAr: raw.hallOfFameSubtitleAr || raw.hall_of_fame_subtitle_ar || current.hallOfFameSubtitleAr || '',
    hallOfFameSubtitleEn: raw.hallOfFameSubtitleEn || raw.hall_of_fame_subtitle_en || current.hallOfFameSubtitleEn || '',
    honorCtaTitleAr: raw.honorCtaTitleAr || raw.honor_cta_title_ar || current.honorCtaTitleAr || '',
    honorCtaTitleEn: raw.honorCtaTitleEn || raw.honor_cta_title_en || current.honorCtaTitleEn || '',
    honorCtaSubtitleAr: raw.honorCtaSubtitleAr || raw.honor_cta_subtitle_ar || current.honorCtaSubtitleAr || '',
    honorCtaSubtitleEn: raw.honorCtaSubtitleEn || raw.honor_cta_subtitle_en || current.honorCtaSubtitleEn || '',
    honorCtaButtonAr: raw.honorCtaButtonAr || raw.honor_cta_button_ar || current.honorCtaButtonAr || '',
    honorCtaButtonEn: raw.honorCtaButtonEn || raw.honor_cta_button_en || current.honorCtaButtonEn || '',
    testimonialsBadgeAr: pickStr(raw.testimonialsBadgeAr, raw.testimonials_badge_ar, current.testimonialsBadgeAr || ''),
    testimonialsBadgeEn: pickStr(raw.testimonialsBadgeEn, raw.testimonials_badge_en, current.testimonialsBadgeEn || ''),
    testimonialsTitleAr: raw.testimonialsTitleAr || raw.testimonials_title_ar || current.testimonialsTitleAr || '',
    testimonialsTitleEn: raw.testimonialsTitleEn || raw.testimonials_title_en || current.testimonialsTitleEn || '',
    testimonialsSubtitleAr: pickStr(raw.testimonialsSubtitleAr, raw.testimonials_subtitle_ar, current.testimonialsSubtitleAr || ''),
    testimonialsSubtitleEn: pickStr(raw.testimonialsSubtitleEn, raw.testimonials_subtitle_en, current.testimonialsSubtitleEn || ''),
    honorBoardList: Array.isArray(raw.honorBoardList)
      ? raw.honorBoardList
      : Array.isArray(raw.honor_board_list)
        ? raw.honor_board_list
        : current.honorBoardList || [],
    showPublicSocialProof:
      raw.showPublicSocialProof ??
      raw.show_public_social_proof ??
      current.showPublicSocialProof ??
      true,
    dailyMotivationalMessages: normalizeDailyMotivationalMessages(
      raw.dailyMotivationalMessages ?? raw.daily_motivational_messages,
      current.dailyMotivationalMessages
    )
  };
}
