export interface IDailyMotivationalMessage {
  ar: string;
  en: string;
}

export interface IResolvedDailyMessage extends IDailyMotivationalMessage {
  dayIndex: number;
  totalMessages: number;
}

export type PublicTelemetryEventType =
  | 'LANDING_VIEW'
  | 'LANDING_ENGAGED_CLICK'
  | 'PLACEMENT_START';

export interface IPublicSocialProofStats {
  totalStudents: number;
  totalAssessmentsSolved: number;
  totalDownloads: number;
  placementTestsTaken: number;
}

export interface IPublicSocialProofResponse {
  enabled: boolean;
  stats: IPublicSocialProofStats | null;
}

export interface IStudentAnalyticsNextDueItem {
  assessmentId: string;
  titleAr: string;
  titleEn: string;
  assessmentType: string;
  unitTitleAr: string;
  unitTitleEn: string;
  availableUntil: string | null;
  isInProgress: boolean;
  lectureId: string | null;
}

export interface IStudentAnalyticsNextDue {
  count: number;
  items: IStudentAnalyticsNextDueItem[];
}

export type AnalyticsTrendDirection = 'UP' | 'DOWN' | 'FLAT';

export interface IStudentAnalyticsScoreOverview {
  currentAvgPct: number | null;
  previous30dAvgPct: number | null;
  trendDeltaPct: number | null;
  trendDirection: AnalyticsTrendDirection;
  gradedCount: number;
  currentPeriodCount: number;
}

export interface IStudentAnalyticsTopicMasteryItem {
  topicKey: string;
  nameAr: string;
  nameEn: string;
  earnedPoints: number;
  totalPoints: number;
  masteryPct: number;
  questionsCount: number;
  avgTimeSec: number | null;
}

export interface IStudentAnalyticsSlowestTopicItem {
  topicKey: string;
  nameAr: string;
  nameEn: string;
  avgTimeSec: number;
  questionsCount: number;
}

export interface IStudentAnalyticsSlowestQuestionItem {
  questionId: string;
  assessmentId?: string;
  assessmentTitleAr: string;
  assessmentTitleEn: string;
  topicKey: string;
  topicNameAr: string;
  topicNameEn: string;
  timeSpentSec: number;
}

export interface IStudentAnalyticsTimePerQuestion {
  overallAvgSec: number | null;
  totalTrackedQuestions: number;
  slowestTopics: IStudentAnalyticsSlowestTopicItem[];
  slowestQuestions: IStudentAnalyticsSlowestQuestionItem[];
}

export type ConsistencyStatus = 'STABLE' | 'FLUCTUATING' | 'INSUFFICIENT_DATA';

export interface IStudentAnalyticsConsistencyPoint {
  assessmentId?: string;
  titleAr: string;
  titleEn: string;
  percentage: number;
  submittedAt: string | null;
}

export interface IStudentAnalyticsConsistency {
  stdDevPct: number | null;
  stabilityScore: number | null;
  status: ConsistencyStatus;
  labelAr: string;
  labelEn: string;
  recentSeries: IStudentAnalyticsConsistencyPoint[];
}

export interface IStudentAnalyticsQuestionTypeSplit {
  mcqAccuracyPct: number | null;
  mcqCount: number;
  writtenAccuracyPct: number | null;
  writtenCount: number;
  inputTextAccuracyPct: number | null;
  inputTextCount: number;
  essayAccuracyPct: number | null;
  essayCount: number;
}

export interface IStudentAnalyticsMistakeBankProgress {
  totalMistakes: number;
  activeMistakes: number;
  masteredMistakes: number;
  recoveryPct: number;
  attempt1AccuracyPct: number;
  retakeMasteryPct: number;
  improvementPct: number;
}

export interface IStudentAnalyticsSmartNextStep {
  hasRecommendation: boolean;
  weakestTopicKey: string | null;
  weakestTopicNameAr: string | null;
  weakestTopicNameEn: string | null;
  masteryPct: number | null;
  activeMistakesInTopic: number;
  actionRoute: string;
  actionQueryParams: { topicKey?: string };
  summaryAr: string;
  summaryEn: string;
}

export interface IStudentAnalyticsReport {
  nextDue: IStudentAnalyticsNextDue;
  scoreOverview: IStudentAnalyticsScoreOverview;
  topicMastery: IStudentAnalyticsTopicMasteryItem[];
  timePerQuestion: IStudentAnalyticsTimePerQuestion;
  consistency: IStudentAnalyticsConsistency;
  questionTypeSplit: IStudentAnalyticsQuestionTypeSplit;
  mistakeBankProgress: IStudentAnalyticsMistakeBankProgress;
  smartNextStep: IStudentAnalyticsSmartNextStep;
  dailyMessage: IResolvedDailyMessage;
}

export interface IParentMonthlySummary {
  ar: string;
  en: string;
  improvementPct: number | null;
  strongestTopicAr: string | null;
  strongestTopicEn: string | null;
  focusTopicAr: string | null;
  focusTopicEn: string | null;
}

export interface IParentCommitmentMetrics {
  isLiveMember: boolean;
  liveAttendancePct: number | null;
  onTimeHomeworkPct: number | null;
  onTimeHomeworkCount: number;
  totalHomeworkCount: number;
  gradeRank: number | null;
  gradeTotalStudents: number;
  groupRank: number | null;
  groupTotalStudents: number;
  avgExamPct: number | null;
}

export interface IParentWeeklyTrendItem {
  weekLabelAr: string;
  weekLabelEn: string;
  avgPct: number;
  count: number;
}

export interface IParentProgressAnalysis {
  weeklyTrend: IParentWeeklyTrendItem[];
  mistakeRecoveryPct: number;
  masteredMistakes: number;
  activeMistakes: number;
  consistencyStatus: ConsistencyStatus;
  stdDevPct: number | null;
  mcqAccuracyPct: number | null;
  writtenAccuracyPct: number | null;
}

export interface ITeacherMonthlyNote {
  monthKey: string;
  noteText: string;
  writtenByName: string;
  updatedAt: string | null;
}

export interface IParentInsights {
  monthlySummary: IParentMonthlySummary;
  commitment: IParentCommitmentMetrics;
  progressAnalysis: IParentProgressAnalysis;
  teacherMonthlyNote: ITeacherMonthlyNote | null;
}

export interface IAdminTopMistakeItem {
  assessmentId: string;
  assessmentTitleAr: string;
  assessmentTitleEn: string;
  questionId: string;
  questionText: string;
  topicKey: string;
  topicNameAr: string;
  topicNameEn: string;
  attemptsCount: number;
  wrongCount: number;
  missRatePct: number;
}

export interface IAdminContentTracker {
  summary: {
    totalUnits: number;
    totalLectures: number;
    totalAssessments: number;
    missingPdfCount: number;
    missingQuizCount: number;
    missingModelAnswersCount: number;
  };
  missingPdfLectures: Array<{
    lectureId: string;
    titleAr: string;
    unitTitleAr: string;
    curriculum: string;
    gradeLevel: string;
  }>;
  lecturesMissingQuiz: Array<{
    lectureId: string;
    titleAr: string;
    unitTitleAr: string;
    curriculum: string;
    gradeLevel: string;
  }>;
  assessmentsMissingModelAnswers: Array<{
    assessmentId: string;
    titleAr: string;
    unitTitleAr: string;
    missingQuestionsCount: number;
    totalQuestionsCount: number;
  }>;
}

export interface IAdminAtRiskStudent {
  studentId: string;
  fullName: string;
  studentHaCode: string;
  curriculum: string;
  gradeLevel: string;
  reasonType: 'SCORE_DROP' | 'MISSED_HOMEWORKS' | 'BOTH';
  scoreDropPct: number | null;
  missedHomeworksCount: number;
  recentAvgPct: number | null;
}

export interface IAdminExamIntegrityItem {
  submissionId: string;
  studentId: string;
  studentName: string;
  studentHaCode: string;
  assessmentId: string;
  assessmentTitleAr: string;
  tabSwitchCount: number;
  isSuspiciousFastSolve: boolean;
  clockTamperDetected: boolean;
  elapsedTimeSec: number;
  submittedAt: string | null;
}

export interface IAdminResourceEngagementRow {
  resourceType: 'LECTURE_PDF' | 'ASSESSMENT';
  resourceId: string;
  titleSnapshot: string;
  curriculum: string | null;
  gradeLevel: string | null;
  viewsCount: number;
  uniqueStudentsCount: number;
  quizConversionCount: number;
  conversionRatePct: number;
}

export interface IAdminUsageAndFunnel {
  curriculumBreakdown: {
    EGYPTIAN: number;
    AMERICAN: number;
    INTERNATIONAL: number;
    GULF: number;
    totalActiveStudents: number;
  };
  resourceEngagement: IAdminResourceEngagementRow[];
  overallPdfToQuizRatePct: number;
  conversionFunnel: {
    placementAttemptsCount: number;
    registeredAccountsCount: number;
    activeSubscriptionsCount: number;
    placementToRegPct: number;
    regToSubPct: number;
  };
  landingBounce: {
    days: number;
    landingViews: number;
    landingEngagedClicks: number;
    bounceDropOffPct: number;
  };
}

export interface IAdminAnalyticsHubResponse {
  topGroupMistakes: IAdminTopMistakeItem[];
  contentTracker: IAdminContentTracker;
  atRiskStudents: IAdminAtRiskStudent[];
  examIntegrity: IAdminExamIntegrityItem[];
  usageAndFunnel: IAdminUsageAndFunnel;
  socialProofToggle: { showPublicSocialProof: boolean };
}

export interface IAdminAnalyticsHubQuery {
  curriculum?: string;
  gradeLevel?: string;
  groupId?: string;
  days?: number;
}
