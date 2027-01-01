import {
  AcademicTermCode,
  CurriculumCode,
  ICurriculumDivision,
  ICurriculumStage,
  ICurriculumTrack,
  IGradeOption,
  IHonorBoardEntry
} from '@core/models';
import {
  IDailyMotivationalMessage,
  IPublicSocialProofResponse,
  IResolvedDailyMessage
} from './analytics.models';

export interface ITermTreeItem {
  term: AcademicTermCode;
  publishedUnitsCount: number;
  hasPublishedUnits: boolean;
  hasPlacementTest: boolean;
}

export interface IGradeLevelTreeItem {
  gradeLevel: string;
  titleAr?: string;
  titleEn?: string;
  stageCode?: string;
  stageAr?: string;
  stageEn?: string;
  countryCode?: string;
  countryTitles?: Record<string, { titleAr: string; titleEn?: string }>;
  divisionCode?: string;
  isCustom?: boolean;
  terms: ITermTreeItem[];
  hasPublishedUnits: boolean;
  totalPublishedUnitsCount: number;
  hasPlacementTest?: boolean;
  isAvailable: boolean; // Dynamic availability: true if content exists, false = 'Coming Soon'
  isActive?: boolean;
}

export type IGradeItemData = IGradeOption;
export type ICurriculumStageItemData = ICurriculumStage;
export type ICurriculumDivisionItemData = ICurriculumDivision;
export type ICurriculumTrackItemData = ICurriculumTrack;

export interface ICurriculumTreeItem {
  curriculum: CurriculumCode;
  gradeLevels: IGradeLevelTreeItem[];
  totalPublishedUnitsCount: number;
  hasPublishedUnits: boolean;
}

export interface ITeacherBio {
  nameAr: string;
  nameEn: string;
  titleAr: string;
  titleEn: string;
  bioAr: string;
  bioEn: string;
  yearsOfExperience: number;
  totalStudentsTaught: number;
  avatarUrl: string;
  qualifications: string[];
}

export interface IScheduleItem {
  curriculum: CurriculumCode;
  gradeLevel: string;
  term: AcademicTermCode;
  dayOfWeekAr?: string;
  dayOfWeekEn?: string;
  dayOfWeek?: string;
  timeSlot: string;
  lectureTitleAr?: string;
  lectureTitleEn?: string;
  lectureSubject?: string;
}

export interface IPricingPackage {
  _id: string;
  curriculum: CurriculumCode;
  gradeLevel: string;
  term: AcademicTermCode;
  type: 'STUDY_UNIT';
  titleAr: string;
  titleEn: string;
  descriptionAr: string;
  descriptionEn: string;
  priceEgp: number;
  originalPriceEgp?: number;
  discountPercentage?: number;
  isDiscounted?: boolean;
  featuresAr: string[];
  featuresEn: string[];
  isPopular?: boolean;
}

export interface IContactChannels {
  subscription_whatsapp?: string;
  support_whatsapp?: string;
  facebook_url?: string;
  facebook_page?: string;
  youtube_channel_url?: string;
  youtube_channel?: string;
  telegram_url?: string;
  telegram_channel?: string;
}

export type IHonorBoardItem = IHonorBoardEntry;

export interface IPublicLandingData {
  heroHeadlineAr?: string;
  heroHeadlineEn?: string;
  heroSubheadlineAr?: string;
  heroSubheadlineEn?: string;
  heroVideoUrl?: string;
  announcementBannerText?: string;
  isAnnouncementActive?: boolean;
  announcementBannerTextEn?: string;
  activeAcademicYear?: string;
  activeAcademicTerm?: AcademicTermCode;

  // Bilingual Elements
  heroBadgeAr?: string;
  heroBadgeEn?: string;
  heroCtaPrimaryAr?: string;
  heroCtaPrimaryEn?: string;
  heroCtaSecondaryAr?: string;
  heroCtaSecondaryEn?: string;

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

  aboutHeadlineAr?: string;
  aboutHeadlineEn?: string;

  curriculumBadgeAr?: string;
  curriculumBadgeEn?: string;
  curriculumTitleAr?: string;
  curriculumTitleEn?: string;
  curriculumSubtitleAr?: string;
  curriculumSubtitleEn?: string;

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

  scheduleBadgeAr?: string;
  scheduleBadgeEn?: string;
  scheduleTitleAr?: string;
  scheduleTitleEn?: string;
  scheduleSubtitleAr?: string;
  scheduleSubtitleEn?: string;

  pricingBadgeAr?: string;
  pricingBadgeEn?: string;
  pricingTitleAr?: string;
  pricingTitleEn?: string;
  pricingSubtitleAr?: string;
  pricingSubtitleEn?: string;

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
  honorBoardList?: IHonorBoardItem[];

  testimonialsBadgeAr?: string;
  testimonialsBadgeEn?: string;
  testimonialsTitleAr?: string;
  testimonialsTitleEn?: string;
  testimonialsSubtitleAr?: string;
  testimonialsSubtitleEn?: string;

  teacherBio: ITeacherBio;
  schedules: IScheduleItem[];
  pricingPackages: IPricingPackage[];
  whatsappSupportNumber: string;
  contactChannels?: IContactChannels;
  landingUnitIds?: string[];
  activeGrades?: string[];
  curriculaTracks?: ICurriculumTrackItemData[];
  showPublicSocialProof?: boolean;
  dailyMotivationalMessages?: IDailyMotivationalMessage[];
  todayMotivationalMessage?: IResolvedDailyMessage | null;
  publicSocialProof?: IPublicSocialProofResponse | null;
}

export interface IPlacementQuestionOption {
  option_id?: string;
  option_text: string;
}

export interface IPlacementQuestion {
  question_id: string;
  question_type?: 'MCQ' | 'INPUT_TEXT' | 'ESSAY_PHOTO' | 'ESSAY';
  question_text: string;
  question_image_url?: string | null;
  options: IPlacementQuestionOption[];
  points: number;
  has_desmos_calculator?: boolean;
}

export interface IPlacementTestResponse {
  assessment_id: string;
  title: string;
  curriculum: CurriculumCode;
  grade_level: string;
  academic_term: AcademicTermCode;
  total_questions: number;
  time_limit_minutes: number;
  graph_calculator?: 'NONE' | 'DESMOS';
  reference_sheet_url?: string | null;
  referenceSheetUrl?: string | null;
  questions: IPlacementQuestion[];
  hasTest?: boolean;
}

export interface IPublicUnitSummary {
  _id: string;
  title_ar: string;
  title_en?: string;
  description_ar?: string;
  description_en?: string;
  curriculum: string;
  grade_level: string;
  academic_term: string;
  package_type?: string;
  price_egp?: number;
  total_lectures_count?: number;
  total_assessments_count?: number;
  is_published?: boolean;
  order_index?: number;
  isSubscribed?: boolean;
}

export interface ISubmitPlacementPayload {
  curriculum: CurriculumCode;
  gradeLevel: string;
  academicTerm: AcademicTermCode;
  answers: Array<{
    questionId: string;
    selectedOption?: number;
    textAnswer?: string;
    uploadedImageUrls?: string[];
  }>;
  question_timings?: Array<{
    question_id: string;
    time_spent_sec: number;
  }>;
  tab_switch_count?: number;
  last_tab_switch_at?: string | null;
}

export interface ISubmitPlacementResult {
  attemptId: string;
  status?: 'UNLOCKED' | 'LOCKED_BEHIND_GATE';
  curriculum?: CurriculumCode;
  gradeLevel?: string;
  academicTerm?: AcademicTermCode;
  score?: number;
  maxScore?: number;
  percentage?: number;
  passed?: boolean;
  totalQuestions: number;
  correctAnswersCount?: number;
  isUnlocked: boolean;
  unlockToken?: string;
}

export interface IUnlockPlacementPayload {
  fullName: string;
  phone: string;
  unlockToken?: string;
  email?: string;
  googleId?: string;
}

export interface IUnlockPlacementResult {
  attemptId: string;
  fullName: string;
  phone: string;
  score: number;
  percentage: number;
  academicLevelBadgeAr: string;
  academicLevelBadgeEn: string;
  strengths: string[];
  weaknesses: string[];
  whatsAppAlertUrl: string;
  suggestedUnitPackages: Array<{
    unitId: string;
    title: string;
    priceEgp: number;
  }>;
}

export interface ICompleteProfilePayload {
  fullName: string;
  phone: string;
  parentPhone: string;
  curriculum: CurriculumCode;
  gradeLevel: string;
  academicTerm: AcademicTermCode;
  country: string;
  governorate?: string | null;
  placementAttemptId?: string;
}

export interface ICompleteProfileResult {
  studentHaCode: string;
  token?: string;
  user: {
    _id: string;
    full_name: string;
    email: string;
    role: string;
    student_ha_code: string;
    curriculum: string;
    grade_level: string;
    academic_term: string;
    governorate?: string;
  };
}

export interface IGradeQuizItem {
  id: string;
  titleAr: string;
  titleEn: string;
  assessmentType: string;
  timeLimitMinutes: number;
  totalPoints: number;
  questionsCount: number;
  isFree: boolean;
  isPlacementTest: boolean;
  xpReward: number;
  availableFrom?: string | null;
  availableUntil?: string | null;
}

export interface IGradeUnitQuizzesItem {
  unitId: string;
  titleAr: string;
  titleEn: string;
  orderIndex: number;
  packageType?: string;
  priceEgp?: number;
  quizzes: IGradeQuizItem[];
}

export interface IGradeQuizzesResponse {
  units: IGradeUnitQuizzesItem[];
  generalQuizzes: IGradeQuizItem[];
  serverNow?: string;
}
