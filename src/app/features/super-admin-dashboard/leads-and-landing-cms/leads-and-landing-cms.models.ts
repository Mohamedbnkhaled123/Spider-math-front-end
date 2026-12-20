/**
 * Spider Math Educational Platform (v2.2)
 * Phase 14: Leads CRM & Landing Page CMS Models
 * 
 * Strict Constraint: Pure CMS without any SEO meta configuration fields (RULES.md Section 1.3 & 5.6).
 */

import { AcademicTermCode, IHonorBoardEntry } from '@core/models';
import { IDailyMotivationalMessage } from '../../../core/services/analytics.models';

export interface LeadAdminItem {
  readonly id: string;
  readonly fullName: string;
  readonly studentPhone: string;
  readonly parentPhone: string;
  readonly curriculum: string;
  readonly gradeLevel: string;
  readonly governorate: string;
  readonly placementScore?: number | null;
  readonly status: 'NEW' | 'CONTACTED' | 'REGISTERED';
  readonly createdAt: string;
}

export interface CmsConfigAdminItem {
  // Announcement
  announcementBannerText?: string;
  announcementBannerTextEn?: string;
  isAnnouncementActive?: boolean;

  // Hero Section
  heroHeadlineAr?: string;
  heroHeadlineEn?: string;
  heroSubheadlineAr?: string;
  heroSubheadlineEn?: string;
  heroBadgeAr?: string;
  heroBadgeEn?: string;
  heroCtaPrimaryAr?: string;
  heroCtaPrimaryEn?: string;
  heroCtaSecondaryAr?: string;
  heroCtaSecondaryEn?: string;
  heroVideoUrl?: string;

  // Teacher Profile
  teacherNameAr?: string;
  teacherNameEn?: string;
  teacherTitleAr?: string;
  teacherTitleEn?: string;
  teacherBioAr?: string;
  teacherBioEn?: string;
  teacherQualificationsAr?: string[];
  teacherQualificationsEn?: string[];
  teacherWhatsappCtaAr?: string;
  teacherWhatsappCtaEn?: string;

  // About Section
  aboutHeadlineAr?: string;
  aboutHeadlineEn?: string;

  // Curriculum Section
  curriculumBadgeAr?: string;
  curriculumBadgeEn?: string;
  curriculumTitleAr?: string;
  curriculumTitleEn?: string;
  curriculumSubtitleAr?: string;
  curriculumSubtitleEn?: string;

  // Placement Test Section
  placementRibbonAr?: string;
  placementRibbonEn?: string;
  placementHeadlineAr?: string;
  placementHeadlineEn?: string;
  placementSubtitleAr?: string;
  placementSubtitleEn?: string;
  placementFeature1Ar?: string;
  placementFeature1En?: string;
  placementFeature2Ar?: string;
  placementFeature2En?: string;
  placementFeature3Ar?: string;
  placementFeature3En?: string;
  placementCtaAr?: string;
  placementCtaEn?: string;

  // Hall of Fame / Honor Board
  hallOfFameBadgeAr?: string;
  hallOfFameBadgeEn?: string;
  hallOfFameTitleAr?: string;
  hallOfFameTitleEn?: string;
  hallOfFameSubtitleAr?: string;
  hallOfFameSubtitleEn?: string;
  honorCtaTitleAr?: string;
  honorCtaTitleEn?: string;
  honorCtaSubtitleAr?: string;
  honorCtaSubtitleEn?: string;
  honorCtaButtonAr?: string;
  honorCtaButtonEn?: string;
  honorBoardList?: IHonorBoardEntry[];

  // Testimonials Section
  testimonialsBadgeAr?: string;
  testimonialsBadgeEn?: string;
  testimonialsTitleAr?: string;
  testimonialsTitleEn?: string;
  testimonialsSubtitleAr?: string;
  testimonialsSubtitleEn?: string;

  // General & Contact
  supportWhatsapp?: string;
  supportTelegram?: string;
  facebookUrl?: string;
  youtubeUrl?: string;
  activeAcademicYear?: string;
  activeAcademicTerm?: AcademicTermCode;
  landingUnitIds?: string[];

  // Phase 4: Social Proof & Daily Motivational Messages
  showPublicSocialProof?: boolean;
  dailyMotivationalMessages?: IDailyMotivationalMessage[];
}
