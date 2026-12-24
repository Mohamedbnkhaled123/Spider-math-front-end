import {
  CANONICAL_CURRICULUM_TREE,
  CurriculumCode,
  AcademicTermCode,
  CurriculumTrackTermMeta,
  ICurriculumNode,
  IGradeLevelMeta,
  IGulfCountryData,
  IInternationalDivisionData,
  IInternationalStageDefinition,
  IGulfStageDefinition,
  curriculumHasTerms,
  formatCurriculumTermLabel
} from '../../../core/constants/curriculum-tree.constant';
import { IGradeQuizzesResponse, IGradeQuizItem } from '../../../core/services/public-discovery.models';
import { StageFilterType, resolveCustomStageLabel } from './curriculum-grade-resolver.util';
import { buildUnitSubscriptionWhatsAppLink } from '../../../core/utils/whatsapp-link.util';

export function findVisibleElementBySelector(selector: string): Element | null {
  if (typeof document === 'undefined') return null;
  const matches = Array.from(document.querySelectorAll(selector));
  return matches.find((el) => (el as HTMLElement).offsetParent !== null) ?? null;
}

export function scrollFirstVisibleSelector(
  selectors: readonly string[],
  allowFallback: boolean
): boolean {
  const primary = selectors[0];
  const primaryMatch = primary ? findVisibleElementBySelector(primary) : null;
  if (primaryMatch) {
    primaryMatch.scrollIntoView({ behavior: 'smooth', block: 'start' });
    return true;
  }
  if (!allowFallback) return false;
  for (let i = 1; i < selectors.length; i++) {
    const fb = findVisibleElementBySelector(selectors[i]) || document.querySelector(selectors[i]);
    if (fb) {
      fb.scrollIntoView({ behavior: 'smooth', block: 'start' });
      return true;
    }
  }
  return true;
}

export interface ICurriculumSelection {
  curriculum: CurriculumCode;
  gradeLevel: string;
  academicTerm: AcademicTermCode;
}

export interface IGradeLevelAvailability extends IGradeLevelMeta {
  isAvailable: boolean;
  publishedUnitsCount: number;
  hasPublishedUnits: boolean;
  hasPlacementTest?: boolean;
  isActive?: boolean;
  countryCode?: string;
  countryTitles?: Record<string, { titleAr: string; titleEn?: string }>;
  divisionCode?: string;
  isCustom?: boolean;
}

export interface ICurriculumUiCard extends ICurriculumNode {
  availableGrades: IGradeLevelAvailability[];
  isAvailable: boolean;
  publishedUnitsCount: number;
}

export interface IStageGradesGroup {
  readonly code: string;
  readonly label: string;
  readonly badgeClass: string;
  readonly grades: readonly IGradeLevelAvailability[];
}

export function buildInitialExpandedAccordions(res: IGradeQuizzesResponse | null | undefined): Set<string> {
  const initialExpanded = new Set<string>();
  const units = res?.units || [];
  const firstUnitWithQuizzes = units.find((u) => u.quizzes && u.quizzes.length > 0);
  if (firstUnitWithQuizzes) {
    initialExpanded.add(firstUnitWithQuizzes.unitId);
  } else if (units.length > 0) {
    initialExpanded.add(units[0].unitId);
  } else if (res?.generalQuizzes?.length) {
    initialExpanded.add('general');
  }
  return initialExpanded;
}

export function buildPlacementQueryParams(
  curriculum: CurriculumCode,
  gradeLevel: string,
  hasTerms: boolean,
  term: AcademicTermCode,
  gulfCountry: string,
  intlDivision: string
): Record<string, string> {
  const queryParams: Record<string, string> = { curriculum, gradeLevel };
  if (hasTerms) queryParams['term'] = term;
  if (curriculum === 'GULF') queryParams['countryCode'] = gulfCountry;
  else if (curriculum === 'INTERNATIONAL') queryParams['divisionCode'] = intlDivision;
  return queryParams;
}

export function buildQuizStartConfirmConfig(quiz: IGradeQuizItem, isAr: boolean) {
  return {
    title: isAr ? 'بدء الاختبار' : 'Start Exam',
    message: isAr ? `بدء "${quiz.titleAr || quiz.titleEn}"؟` : `Start "${quiz.titleEn || quiz.titleAr}"?`,
    confirmLabel: isAr ? 'ابدأ الاختبار' : 'Start Exam',
    cancelLabel: isAr ? 'إلغاء' : 'Cancel',
    icon: 'play-circle' as const,
    isDestructive: false
  };
}

export function getCustomEgyptianGrades(
  curr: ICurriculumUiCard | undefined,
  isGradeActiveFn: (code: string) => boolean
): IGradeLevelAvailability[] {
  if (!curr || curr.code === 'GULF' || curr.code === 'INTERNATIONAL' || curr.code === 'AMERICAN') return [];
  const standardCodes = new Set(
    CANONICAL_CURRICULUM_TREE.find((c) => c.code === curr.code)?.grades.map((g) => g.code) || []
  );
  return curr.availableGrades.filter(
    (g) => (g.isActive ?? isGradeActiveFn(g.code)) && (!standardCodes.has(g.code) || g.isCustom === true)
  );
}

export function buildStagedGradeGroups(params: {
  curriculumCode: CurriculumCode;
  isAr: boolean;
  activeIntlDivision: IInternationalDivisionData;
  activeGulfCountry: IGulfCountryData;
  getIntlStageGrades: (stage: IInternationalStageDefinition) => IGradeLevelAvailability[];
  getOtherIntlGrades: () => IGradeLevelAvailability[];
  getOtherIntlStageLabel: (isAr: boolean) => string;
  getGulfStageGrades: (stage: IGulfStageDefinition) => IGradeLevelAvailability[];
  getOtherGulfGrades: () => IGradeLevelAvailability[];
  getOtherGulfStageLabel: (isAr: boolean) => string;
}): IStageGradesGroup[] {
  const groups: IStageGradesGroup[] = [];
  if (params.curriculumCode === 'INTERNATIONAL') {
    for (const stage of params.activeIntlDivision.stages) {
      const grades = params.getIntlStageGrades(stage);
      if (grades.length > 0) {
        groups.push({
          code: stage.code,
          label: params.isAr ? stage.nameAr : stage.nameEn,
          badgeClass: stage.badgeColorClass || 'text-cyan-400 bg-cyan-500/10 border-cyan-500/20',
          grades
        });
      }
    }
    const other = params.getOtherIntlGrades();
    if (other.length > 0) {
      groups.push({
        code: 'OTHER_INTL',
        label: params.getOtherIntlStageLabel(params.isAr),
        badgeClass: 'text-amber-400 bg-amber-500/10 border-amber-500/20',
        grades: other
      });
    }
  } else if (params.curriculumCode === 'GULF') {
    for (const stage of params.activeGulfCountry.stages) {
      const grades = params.getGulfStageGrades(stage);
      if (grades.length > 0) {
        groups.push({
          code: stage.code,
          label: params.isAr ? stage.nameAr : stage.nameEn,
          badgeClass: 'text-cyan-400 bg-cyan-500/10 border-cyan-500/20',
          grades
        });
      }
    }
    const other = params.getOtherGulfGrades();
    if (other.length > 0) {
      groups.push({
        code: 'OTHER_GULF',
        label: params.getOtherGulfStageLabel(params.isAr),
        badgeClass: 'text-amber-400 bg-amber-500/10 border-amber-500/20',
        grades: other
      });
    }
  }
  return groups;
}

export function resolveOtherEgyptianStageLabelFromCard(
  curr: ICurriculumUiCard | undefined,
  isGradeActiveFn: (code: string) => boolean,
  isAr: boolean
): string {
  const custom = getCustomEgyptianGrades(curr, isGradeActiveFn);
  return resolveCustomStageLabel(custom, isAr, 'صفوف دراسية أخرى');
}

export function buildGuestQuizReturnUrl(
  quiz: IGradeQuizItem,
  curriculum: CurriculumCode,
  gradeLevel: string,
  term?: AcademicTermCode | null,
  tracks?: readonly CurriculumTrackTermMeta[]
): string {
  if (!quiz.isPlacementTest) {
    return `/student/assessments/${quiz.id}?returnToHome=true`;
  }
  const termParam = curriculumHasTerms(curriculum, gradeLevel, tracks) && term ? `&term=${term}` : '';
  return `/placement-test?curriculum=${curriculum}&gradeLevel=${gradeLevel}${termParam}&testId=${quiz.id}`;
}

export function resolveLockedQuizTitle(quiz: IGradeQuizItem, isAr: boolean): string {
  const fallback = quiz.assessmentType === 'HOMEWORK'
    ? (isAr ? 'واجب خاص' : 'Private Homework')
    : (isAr ? 'كويز خاص' : 'Private Quiz');
  return quiz.titleAr || quiz.titleEn || fallback;
}

export function isFreeLectureItem(lec: any): boolean {
  return !!(lec?.is_free || lec?.is_free_trial || lec?.isFree || lec?.isFreeTrial);
}

export function resolveLockedLectureTitle(lec: any, isAr: boolean): string {
  return lec?.lecture_title_ar || lec?.titleAr || lec?.title || (isAr ? 'محاضرة خاصة' : 'Private Lecture');
}

export function buildLockedUnitWhatsAppUrl(params: {
  supportPhone: string;
  unitTitle: string;
  curriculum?: ICurriculumUiCard;
  curriculumCode: CurriculumCode;
  gradeLabel: string;
  gradeLevel?: string | null;
  hasTerms: boolean;
  termCode?: AcademicTermCode | null;
  tracks?: readonly CurriculumTrackTermMeta[];
  studentName?: string | null;
  studentCode?: string | null;
  isAr: boolean;
}): string {
  const termLabel = params.hasTerms
    ? formatCurriculumTermLabel({
        curriculum: params.curriculumCode,
        gradeLevel: params.gradeLevel,
        term: params.termCode,
        isArabic: params.isAr,
        tracks: params.tracks,
        defaultTermIfMissing: true
      }) || null
    : null;
  return buildUnitSubscriptionWhatsAppLink(
    params.supportPhone,
    {
      unitTitle: params.unitTitle,
      curriculumLabel: params.curriculum
        ? params.isAr ? params.curriculum.titleAr : params.curriculum.titleEn
        : params.curriculumCode,
      gradeLabel: params.gradeLabel,
      termLabel,
      studentName: params.studentName ?? null,
      studentCode: params.studentCode ?? null,
      isArabic: params.isAr
    },
    '201012345678'
  );
}

export interface IPersistedCurriculumPanelState {
  readonly curriculumCode: CurriculumCode;
  readonly gradeCode: string;
  readonly modalStep: 'GRADES' | 'UNITS';
  readonly stageFilter: StageFilterType;
  readonly gulfCountry: 'SA' | 'QA' | 'AE' | 'KW';
  readonly intlDivision: 'AMERICAN_CURRICULUM' | 'BRITISH_CURRICULUM';
  readonly previewUnitId?: string | null;
}

export const CURRICULUM_PANEL_STORAGE_KEY = 'spider_math_curriculum_panel_v1';

export function formatPublicAssessmentTypeLabel(type: string | undefined, isAr: boolean): string {
  const normalized = (type || 'QUIZ').toUpperCase();
  if (normalized === 'HOMEWORK') return isAr ? 'واجب' : 'Homework';
  if (normalized === 'COMPREHENSIVE_EXAM' || normalized === 'EXAM') {
    return isAr ? 'امتحان شامل' : 'Exam';
  }
  return isAr ? 'كويز' : 'Quiz';
}

export function mapUnitPreviewAssessments(rawAssessments: readonly Record<string, unknown>[] | undefined): IGradeQuizItem[] {
  if (!Array.isArray(rawAssessments)) return [];
  return rawAssessments
    .map((raw) => {
      const id = String(raw['_id'] || raw['id'] || '').trim();
      const titleAr = String(raw['title_ar'] || raw['titleAr'] || '').trim();
      const rawTitleEn = String(raw['title_en'] || raw['titleEn'] || '').trim();
      const titleEn = !rawTitleEn || rawTitleEn.toLowerCase() === 'unit package' ? titleAr : rawTitleEn;
      const questionsArr = Array.isArray(raw['questions']) ? raw['questions'] : [];
      return {
        id,
        titleAr,
        titleEn,
        assessmentType: String(raw['assessment_type'] || raw['assessmentType'] || 'QUIZ'),
        timeLimitMinutes: Number(raw['time_limit_minutes'] ?? raw['timeLimitMinutes'] ?? 0),
        totalPoints: Number(raw['total_points'] ?? raw['totalPoints'] ?? 0),
        questionsCount: Number(raw['questionsCount'] ?? raw['questions_count'] ?? questionsArr.length ?? 0),
        isFree: Boolean(raw['is_free'] ?? raw['isFree']),
        isPlacementTest: Boolean(raw['is_placement_test'] ?? raw['isPlacementTest']),
        xpReward: Number(raw['xp_reward'] ?? raw['xpReward'] ?? 0)
      };
    })
    .filter((item) => Boolean(item.id));
}

