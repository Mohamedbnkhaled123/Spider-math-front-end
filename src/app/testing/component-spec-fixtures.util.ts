import {
  IAdminContentTracker,
  IAdminUsageAndFunnel,
  IStudentAnalyticsConsistency,
  IStudentAnalyticsQuestionTypeSplit,
  IStudentAnalyticsTimePerQuestion
} from '../core/services/analytics.models';
import { IMistakePracticeSessionResponse } from '../core/services/mistake-bank.models';
import { ILiveAttendanceSummary } from '../core/services/live-attendance.service';
import {
  CANONICAL_CURRICULUM_TREE,
  GULF_COUNTRIES_DATA
} from '../core/constants/curriculum-tree.constant';
import {
  IHallOfFameCopy,
  ILandingSectionHeaderCopy,
  IPlacementSectionCopy,
  ITestimonialsSectionCopy
} from '../features/guest-portal/landing-home/landing-cms-copy.util';
import { IPlacementFinalResult } from '../features/guest-portal/placement-exam-runner/placement-result-report/placement-result-report.models';
import { ChildAcademicReport } from '../features/parent-dashboard/child-academic-monitor/child-academic-monitor.models';
import { AnalyticsSnapshot } from '../features/super-admin-dashboard/admin-analytics-shell/admin-analytics-shell.models';
import {
  AssessmentItem,
  AssessmentSettingsFormValue
} from '../features/super-admin-dashboard/assessment-studio/assessment-studio.models';
import { PreviewScoringSummary } from '../features/super-admin-dashboard/assessment-studio/assessment-preview-modal/assessment-preview-modal.models';
import {
  LectureFormValue,
  UnitFormValue
} from '../features/super-admin-dashboard/curriculum-studio/unit-and-lecture-modals/unit-and-lecture-modals.models';
import { DEFAULT_ADMIN_CMS_CONFIG } from '../features/super-admin-dashboard/services/admin-dashboard-data.service';
import { AdminQuestionComposerDraft } from '../features/super-admin-dashboard/shared/admin-question-composer/admin-question-composer.models';
import { ICurriculumUiCard } from '../shared/components/curriculum-selector-cards/curriculum-selector-cards.models';
import { IEnrolledUnitCardData } from '../shared/components/enrolled-unit-card/enrolled-unit-card.models';

export const MOCK_HALL_OF_FAME_COPY: IHallOfFameCopy = {
  badge: 'لوحة الشرف',
  title: 'أوائل الطلاب',
  subtitle: 'تفوق مستمر',
  ctaTitle: 'انضم الآن',
  ctaSubtitle: 'ابدأ رحلتك',
  ctaButton: 'سجل الآن'
};

export const MOCK_PLACEMENT_SECTION_COPY: IPlacementSectionCopy = {
  ribbon: 'اختبار مجاني',
  headline: 'حدد مستواك',
  subtitle: 'اختبار تفاعلي سريع',
  feature1: 'تصحيح فوري',
  feature2: 'توصية مخصصة',
  feature3: 'تقرير شامل',
  cta: 'ابدأ الاختبار'
};

export const MOCK_LANDING_HEADER_COPY: ILandingSectionHeaderCopy = {
  badge: 'القسم',
  title: 'العنوان',
  subtitle: 'الوصف'
};

export const MOCK_TESTIMONIALS_COPY: ITestimonialsSectionCopy = {
  badge: 'آراء الطلاب',
  title: 'تجارب حقيقية',
  subtitle: 'نتائج ملموسة'
};

export const MOCK_PLACEMENT_RESULT: IPlacementFinalResult = {
  score: 8,
  maxScore: 10,
  percentage: 80,
  passed: true,
  correctAnswersCount: 8,
  totalQuestions: 10
};

export const MOCK_CHILD_ACADEMIC_REPORT: ChildAcademicReport = {
  studentId: '507f1f77bcf86cd799439011',
  studentName: 'أحمد محمد',
  haCode: 'HA1001',
  curriculum: 'EGYPTIAN',
  gradeLevel: 'SEC_3',
  presence: {
    isOnline: false,
    activityTextAr: 'غير متصل',
    activityTextEn: 'Offline',
    lastActiveTextAr: 'منذ ساعة',
    lastActiveTextEn: '1 hour ago',
    lastSeenAt: null
  },
  overallWatchPercentage: 75,
  totalXp: 250,
  units: [],
  submissions: []
};

export const MOCK_MISTAKE_SESSION: IMistakePracticeSessionResponse = {
  sessionId: 'sess_1',
  totalQuestions: 1,
  questions: [
    {
      mistakeId: 'm_1',
      assessmentId: 'asm_1',
      assessmentTitleAr: 'اختبار تجريبي',
      assessmentTitleEn: 'Sample Quiz',
      questionId: 'q_1',
      questionType: 'MCQ',
      questionText: '2 + 2 = ?',
      questionImageUrl: null,
      options: ['3', '4', '5', '6'],
      points: 2,
      topicKey: 'algebra',
      topicNameAr: 'الجبر',
      topicNameEn: 'Algebra',
      status: 'ACTIVE',
      attemptsCount: 1,
      graphCalculator: 'NONE'
    }
  ]
};

export const MOCK_CONTENT_TRACKER: IAdminContentTracker = {
  summary: {
    totalUnits: 1,
    totalLectures: 2,
    totalAssessments: 1,
    missingPdfCount: 0,
    missingQuizCount: 0,
    missingModelAnswersCount: 0
  },
  missingPdfLectures: [],
  lecturesMissingQuiz: [],
  assessmentsMissingModelAnswers: []
};

export const MOCK_USAGE_AND_FUNNEL: IAdminUsageAndFunnel = {
  curriculumBreakdown: {
    EGYPTIAN: 10,
    AMERICAN: 5,
    INTERNATIONAL: 2,
    GULF: 3,
    totalActiveStudents: 20
  },
  resourceEngagement: [],
  overallPdfToQuizRatePct: 60,
  conversionFunnel: {
    placementAttemptsCount: 20,
    registeredAccountsCount: 12,
    activeSubscriptionsCount: 6,
    placementToRegPct: 60,
    regToSubPct: 50
  },
  landingBounce: {
    days: 30,
    landingViews: 100,
    landingEngagedClicks: 55,
    bounceDropOffPct: 45
  }
};

export const MOCK_ANALYTICS_SNAPSHOT: AnalyticsSnapshot = {
  registeredStudents: 120,
  activeSubscriptions: 85,
  pendingGradingCount: 4,
  pendingDevicesCount: 2,
  newLeadsCount: 7
};

export const MOCK_ASSESSMENT_SETTINGS: AssessmentSettingsFormValue = {
  assessmentType: 'QUIZ',
  titleAr: 'اختبار تجريبي',
  titleEn: 'Sample Quiz',
  curriculum: 'EGYPTIAN',
  gradeLevel: 'SEC_3',
  term: 'TERM_1',
  unitPackageId: null,
  lectureId: null,
  durationMinutes: 30,
  isMultiModule: false,
  module1TimeMinutes: 35,
  module2TimeMinutes: 35,
  passPercentage: 60,
  maxAttempts: 2,
  isScheduled: false,
  availableFrom: null,
  availableUntil: null,
  calculatorType: 'NONE',
  referenceSheetUrl: null,
  isPlacementTest: false,
  isFree: false,
  requiresTeacherReview: false,
  requiresPassToUnlockNext: true,
  delayedAnswerReveal: false,
  answersRevealedManually: false,
  xpReward: 50
};

export const MOCK_ASSESSMENT_ITEM: AssessmentItem = {
  id: '507f1f77bcf86cd799439022',
  titleAr: 'اختبار تجريبي',
  titleEn: 'Sample Quiz',
  curriculum: 'EGYPTIAN',
  gradeLevel: 'SEC_3',
  term: 'TERM_1',
  durationMinutes: 30,
  passPercentage: 60,
  maxAttempts: 2,
  totalPoints: 10,
  isPublished: true,
  isPlacementTest: false,
  calculatorType: 'NONE',
  submissionsCount: 0,
  questions: []
};

export const MOCK_PREVIEW_SCORING_SUMMARY: PreviewScoringSummary = {
  allQuestionsCount: 1,
  mcqCount: 1,
  inputTextCount: 0,
  essayCount: 0,
  hasEssayQuestions: false,
  totalPoints: 2,
  autoTotalPoints: 2,
  autoEarnedPoints: 2,
  mcqTotalPoints: 2,
  mcqEarnedPoints: 2,
  inputTextTotalPoints: 0,
  inputTextEarnedPoints: 0,
  essayTotalPoints: 0,
  percentage: 100,
  isPassed: true
};

export const MOCK_UNIT_FORM: UnitFormValue = {
  titleAr: 'الوحدة الأولى',
  titleEn: 'Unit 1',
  priceEgp: 350,
  originalPriceEgp: null,
  discountPercentage: null,
  isDiscounted: false,
  type: 'STUDY_UNIT'
};

export const MOCK_LECTURE_FORM: LectureFormValue = {
  titleAr: 'المحاضرة الأولى',
  youtubeUrl: '',
  googleDrivePdfFileId: '',
  pdfMaterials: [],
  isPrintAllowed: false,
  durationMinutes: 45,
  isFreeTrial: false,
  xpReward: 50
};

export const MOCK_CMS_CONFIG = { ...DEFAULT_ADMIN_CMS_CONFIG };

export const MOCK_QUESTION_COMPOSER_DRAFT: AdminQuestionComposerDraft = {
  type: 'MCQ',
  textAr: 'سؤال تجريبي',
  imageUrl: null,
  options: ['أ', 'ب', 'ج', 'د'],
  correctIndex: 0,
  acceptedAnswers: [],
  youtubeUrl: '',
  solutionType: 'VIDEO',
  points: 2,
  moduleIndex: 1
};

export const MOCK_CURRICULUM_UI_CARD: ICurriculumUiCard = {
  ...CANONICAL_CURRICULUM_TREE[0],
  availableGrades: [],
  isAvailable: true,
  publishedUnitsCount: 0
};

export const MOCK_GULF_COUNTRY = GULF_COUNTRIES_DATA[0];

export const MOCK_ENROLLED_UNIT_CARD: IEnrolledUnitCardData = {
  id: 'unit_1',
  titleAr: 'وحدة الجبر',
  titleEn: 'Algebra Unit',
  watchPercentage: 50,
  completedLectures: 1,
  totalLectures: 2,
  totalQuizzes: 1,
  isExpired: false,
  lectures: []
};

export const MOCK_LIVE_ATTENDANCE_SUMMARY: ILiveAttendanceSummary = {
  isLiveMember: true,
  groups: [],
  totalSessions: 4,
  presentCount: 3,
  lateCount: 1,
  excusedCount: 0,
  absentCount: 0,
  attendancePercentage: 100,
  recentSessions: []
};

export const MOCK_QUESTION_TYPE_SPLIT: IStudentAnalyticsQuestionTypeSplit = {
  mcqAccuracyPct: 80,
  mcqCount: 10,
  writtenAccuracyPct: 70,
  writtenCount: 5,
  inputTextAccuracyPct: 75,
  inputTextCount: 4,
  essayAccuracyPct: 60,
  essayCount: 1
};

export const MOCK_TIME_PER_QUESTION: IStudentAnalyticsTimePerQuestion = {
  overallAvgSec: 45,
  totalTrackedQuestions: 10,
  slowestTopics: [],
  slowestQuestions: []
};

export const MOCK_CONSISTENCY: IStudentAnalyticsConsistency = {
  stdDevPct: 6,
  stabilityScore: 88,
  status: 'STABLE',
  labelAr: 'أداء مستقر',
  labelEn: 'Stable Performance',
  recentSeries: []
};
