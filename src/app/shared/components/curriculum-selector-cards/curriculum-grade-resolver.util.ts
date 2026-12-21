import { AppIconName } from '../app-icon/app-icon.component';
import {
  CANONICAL_CURRICULUM_TREE,
  CurriculumCode,
  INTERNATIONAL_DIVISIONS_DATA,
  IInternationalDivisionData,
  IInternationalStageDefinition,
  IGulfCountryData,
  IGulfStageDefinition
} from '../../../core/constants/curriculum-tree.constant';
import {
  ICurriculumTrackItemData,
  ICurriculumTreeItem
} from '../../../core/services/public-discovery.models';
import {
  ICurriculumUiCard,
  IGradeLevelAvailability
} from './curriculum-selector-cards.models';

export type StageFilterType = 'ALL' | 'PRIMARY' | 'PREPARATORY' | 'SECONDARY' | 'OTHER';
export type GradeMathIconType = 'operators' | 'division' | 'triangle' | 'calculus';

const PRIMARY_GRADE_CODES = new Set([
  'GRADE_1', 'GRADE_2', 'GRADE_3', 'GRADE_4', 'GRADE_5', 'GRADE_6',
  'US_GRADE_1', 'US_GRADE_2', 'US_GRADE_3', 'US_GRADE_4', 'US_GRADE_5',
  'IGCSE_YEAR_1', 'IGCSE_YEAR_2', 'IGCSE_YEAR_3', 'IGCSE_YEAR_4', 'IGCSE_YEAR_5', 'IGCSE_YEAR_6'
]);
const PREP_GRADE_CODES = new Set([
  'US_GRADE_6', 'US_GRADE_7', 'US_GRADE_8', 'GRADE_7', 'GRADE_8', 'GRADE_9',
  'IGCSE_YEAR_7', 'IGCSE_YEAR_8', 'IGCSE_YEAR_9'
]);
const SEC_GRADE_CODES = new Set(['GRADE_9', 'GRADE_10', 'GRADE_11', 'GRADE_12', 'SAT']);

const PRIMARY_PREFIXES = ['PRI'];
const SEC_PREFIXES = [
  'SEC', 'BACC', 'SAT', 'EST', 'ACT',
  'US_GRADE_9', 'US_GRADE_10', 'US_GRADE_11', 'US_GRADE_12',
  'IGCSE_YEAR_10', 'IGCSE_YEAR_11', 'IGCSE_YEAR_12', 'IGCSE_YEAR_13',
  'IGCSE_OL', 'IGCSE_AS', 'IGCSE_AL'
];

export function matchesPrimaryStage(grade: IGradeLevelAvailability): boolean {
  const stageEn = (grade.stageEn || '').toLowerCase();
  const code = grade.code;
  return (
    stageEn.includes('primary') ||
    stageEn.includes('elementary') ||
    PRIMARY_GRADE_CODES.has(code) ||
    PRIMARY_PREFIXES.some((p) => code.startsWith(p))
  );
}

export function matchesPreparatoryStage(grade: IGradeLevelAvailability): boolean {
  const stageEn = (grade.stageEn || '').toLowerCase();
  const code = grade.code;
  return (
    stageEn.includes('prep') ||
    stageEn.includes('middle') ||
    code.startsWith('PREP') ||
    PREP_GRADE_CODES.has(code)
  );
}

export function matchesSecondaryStage(grade: IGradeLevelAvailability): boolean {
  const stageEn = (grade.stageEn || '').toLowerCase();
  const code = grade.code;
  return (
    stageEn.includes('second') ||
    stageEn.includes('high') ||
    stageEn.includes('entrance') ||
    stageEn.includes('bacc') ||
    SEC_GRADE_CODES.has(code) ||
    SEC_PREFIXES.some((p) => code.startsWith(p))
  );
}

export function matchesStageFilter(grade: IGradeLevelAvailability, filter: StageFilterType): boolean {
  if (filter === 'ALL') return true;
  if (filter === 'PRIMARY') return matchesPrimaryStage(grade);
  if (filter === 'PREPARATORY') return matchesPreparatoryStage(grade);
  if (filter === 'SECONDARY') return matchesSecondaryStage(grade);
  if (filter === 'OTHER') {
    return (
      (!matchesPrimaryStage(grade) && !matchesPreparatoryStage(grade) && !matchesSecondaryStage(grade)) ||
      grade.isCustom === true
    );
  }
  return true;
}

export function buildCurriculumUiCards(
  rawTree: readonly ICurriculumTreeItem[],
  tracks: readonly ICurriculumTrackItemData[],
  isGradeActiveFn: (code: string) => boolean
): ICurriculumUiCard[] {
  return CANONICAL_CURRICULUM_TREE.map((node) => {
    const serverCurriculum = rawTree.find((c) => c.curriculum === node.code);
    const configuredTrack = tracks.find((t) => t.code === node.code);
    const canonicalCodes = new Set(node.grades.map((g) => g.code));
    const configuredMap = new Map((configuredTrack?.grades || []).map((g) => [g.code, g]));
    const canonicalMerged = node.grades.map((cg) => {
      const conf = configuredMap.get(cg.code);
      return conf ? { ...cg, ...conf } : cg;
    });
    const extraCustomGrades = (configuredTrack?.grades || []).filter((g) => !canonicalCodes.has(g.code));
    const gradesToMap = [...canonicalMerged, ...extraCustomGrades];

    const availableGrades: IGradeLevelAvailability[] = gradesToMap.map((configuredGrade) => {
      const canonicalMeta = node.grades.find((g) => g.code === configuredGrade.code);
      const serverGrade = serverCurriculum?.gradeLevels.find((g) => g.gradeLevel === configuredGrade.code);
      const hasPublished = serverGrade ? serverGrade.hasPublishedUnits : false;
      const count = serverGrade ? serverGrade.totalPublishedUnitsCount : 0;
      const hasPlacement = serverGrade
        ? serverGrade.hasPlacementTest ?? serverGrade.terms?.some((t) => t.hasPlacementTest) ?? false
        : false;
      const isActive = isGradeActiveFn(configuredGrade.code);
      const isAvail = serverGrade ? serverGrade.isAvailable || hasPlacement : false;

      let stageAr =
        canonicalMeta?.stageAr ||
        (configuredGrade as any).stageAr ||
        (node.code === 'INTERNATIONAL'
          ? 'صفوف دراسية دولية أخرى'
          : node.code === 'AMERICAN'
            ? 'امتحانات القبول بالدبلومة الأمريكية'
            : 'صفوف دراسية أخرى');
      let stageEn =
        canonicalMeta?.stageEn ||
        (configuredGrade as any).stageEn ||
        (node.code === 'INTERNATIONAL'
          ? 'Other International Grade Levels'
          : node.code === 'AMERICAN'
            ? 'American Diploma (Entrance Exams)'
            : 'Other Grade Levels');

      if (node.code === 'INTERNATIONAL' && configuredTrack?.divisions) {
        for (const div of configuredTrack.divisions) {
          const canonDiv = INTERNATIONAL_DIVISIONS_DATA.find((cd) => cd.code === div.code);
          const canonStage = canonDiv?.stages.find((cs) => cs.gradeCodes.includes(configuredGrade.code));
          if (canonStage) {
            const configuredStage = div.stages?.find((s) => s.code === canonStage.code);
            if (configuredStage?.nameAr) stageAr = configuredStage.nameAr;
            if (configuredStage?.nameEn) stageEn = configuredStage.nameEn;
            break;
          }
        }
      }

      return {
        code: configuredGrade.code,
        titleAr: configuredGrade.titleAr || canonicalMeta?.titleAr || configuredGrade.code,
        titleEn: configuredGrade.titleEn || canonicalMeta?.titleEn || configuredGrade.code,
        shortLabelAr: (configuredGrade as any).shortLabelAr || canonicalMeta?.shortLabelAr || configuredGrade.titleAr || configuredGrade.code,
        shortLabelEn: (configuredGrade as any).shortLabelEn || canonicalMeta?.shortLabelEn || configuredGrade.titleEn || configuredGrade.code,
        stageAr,
        stageEn,
        subjectAr: canonicalMeta?.subjectAr,
        subjectEn: canonicalMeta?.subjectEn,
        branchAr: canonicalMeta?.branchAr,
        branchEn: canonicalMeta?.branchEn,
        tracks: canonicalMeta?.tracks,
        isAvailable: isAvail && isActive,
        isActive,
        hasPublishedUnits: hasPublished,
        publishedUnitsCount: count,
        hasPlacementTest: hasPlacement,
        countryCode: (configuredGrade as any).countryCode,
        countryTitles: (configuredGrade as any).countryTitles,
        divisionCode: (configuredGrade as any).divisionCode,
        isCustom: (configuredGrade as any).isCustom ?? !canonicalMeta
      };
    });

    const isLegacyName =
      node.code === 'INTERNATIONAL' && (!configuredTrack?.nameAr || configuredTrack.nameAr.includes('البريطانية'));
    return {
      ...node,
      titleAr: isLegacyName ? 'المناهج الدولية' : configuredTrack?.nameAr || node.titleAr,
      titleEn: isLegacyName ? 'International Curriculum' : configuredTrack?.nameEn || node.titleEn,
      availableGrades,
      isAvailable: serverCurriculum ? serverCurriculum.hasPublishedUnits : false,
      publishedUnitsCount: serverCurriculum ? serverCurriculum.totalPublishedUnitsCount : 0
    };
  });
}

export function buildInternationalDivisions(tracks: readonly ICurriculumTrackItemData[]): IInternationalDivisionData[] {
  const intlTrack = tracks.find((t) => t.code === 'INTERNATIONAL');
  return INTERNATIONAL_DIVISIONS_DATA.map((div) => {
    const configuredDiv = intlTrack?.divisions?.find((d) => d.code === div.code);
    return {
      ...div,
      nameAr: configuredDiv?.nameAr || div.nameAr,
      nameEn: configuredDiv?.nameEn || div.nameEn,
      stages: div.stages.map((st) => {
        const configuredStage = configuredDiv?.stages?.find((s) => s.code === st.code);
        return {
          ...st,
          nameAr: configuredStage?.nameAr || st.nameAr,
          nameEn: configuredStage?.nameEn || st.nameEn
        };
      })
    };
  });
}

export function resolveGulfStageGrades(
  curr: ICurriculumUiCard | undefined,
  country: IGulfCountryData,
  stage: IGulfStageDefinition,
  filter: StageFilterType,
  isGradeActiveFn: (code: string) => boolean
): IGradeLevelAvailability[] {
  return stage.gradeCodes
    .map((code) => {
      const countryGradeMeta = country.grades.find((g) => g.code === code);
      const availGrade = curr?.availableGrades.find((g) => g.code === code);
      const isActive = availGrade?.isActive ?? isGradeActiveFn(code);
      const isAvailable = availGrade?.isAvailable ?? false;

      const mapped = availGrade?.countryTitles?.[country.code];
      const customAr = mapped?.titleAr || '';
      const customEn = mapped ? mapped.titleEn || mapped.titleAr : '';
      return {
        code,
        titleAr: customAr || countryGradeMeta?.titleAr || availGrade?.titleAr || code,
        titleEn: customEn || countryGradeMeta?.titleEn || availGrade?.titleEn || code,
        shortLabelAr: countryGradeMeta?.shortLabelAr || availGrade?.shortLabelAr || code,
        shortLabelEn: countryGradeMeta?.shortLabelEn || availGrade?.shortLabelEn || code,
        stageAr: stage.nameAr,
        stageEn: stage.nameEn,
        isAvailable: isAvailable && isActive,
        isActive,
        hasPublishedUnits: availGrade?.hasPublishedUnits ?? false,
        publishedUnitsCount: availGrade?.publishedUnitsCount ?? 0,
        hasPlacementTest: availGrade?.hasPlacementTest ?? false,
        countryCode: country.code,
        isCustom: Boolean(customAr)
      } as IGradeLevelAvailability;
    })
    .filter((grade) => {
      if (!grade.isActive || filter === 'OTHER') return false;
      if (filter === 'ALL') return true;
      const sCode = stage.code;
      if (filter === 'PRIMARY') return sCode === 'PRIMARY' || sCode === 'CYCLE_1';
      if (filter === 'PREPARATORY') return sCode === 'INTERMEDIATE' || sCode === 'PREPARATORY' || sCode === 'CYCLE_2';
      if (filter === 'SECONDARY') return sCode === 'SECONDARY' || sCode === 'CYCLE_3';
      return true;
    });
}

export function resolveOtherSubgroupGrades(
  curr: ICurriculumUiCard | undefined,
  expectedCurriculum: 'GULF' | 'INTERNATIONAL',
  allStageGradeCodes: Set<string>,
  filter: StageFilterType,
  isGradeActiveFn: (code: string) => boolean,
  scopeKey: 'countryCode' | 'divisionCode',
  scopeValue: string,
  isAr: boolean,
  ignoreFilter: boolean = false
): IGradeLevelAvailability[] {
  if (curr?.code !== expectedCurriculum) return [];
  if (!ignoreFilter && filter !== 'ALL' && filter !== 'OTHER') return [];

  const defaultAr = expectedCurriculum === 'INTERNATIONAL' ? 'صفوف دراسية دولية أخرى' : 'صفوف دراسية أخرى';
  const defaultEn = expectedCurriculum === 'INTERNATIONAL' ? 'Other International Grade Levels' : 'Other Grade Levels';

  return curr.availableGrades
    .filter((g) => {
      const isActive = g.isActive ?? isGradeActiveFn(g.code);
      if (!isActive || allStageGradeCodes.has(g.code)) return false;
      if (g[scopeKey] && g[scopeKey] !== scopeValue) return false;
      return true;
    })
    .map((g) => ({
      ...g,
      stageAr: g.stageAr && g.stageAr !== 'المرحلة الدراسية' ? g.stageAr : isAr ? defaultAr : defaultEn,
      stageEn: g.stageEn && g.stageEn !== 'Academic Stage' ? g.stageEn : defaultEn
    }));
}

export function resolveCustomStageLabel(
  grades: readonly IGradeLevelAvailability[],
  isAr: boolean,
  defaultAr: string,
  defaultEn: string = 'Other Stages'
): string {
  const firstCustom = grades.find(
    (g) => g.stageAr && g.stageAr !== 'المرحلة الدراسية' && g.stageAr !== defaultAr
  );
  if (firstCustom) {
    return isAr ? firstCustom.stageAr || defaultAr : firstCustom.stageEn || defaultEn;
  }
  return isAr ? defaultAr : defaultEn;
}

export function resolveDivisionIcon(name?: string, code?: string): AppIconName {
  if (name === 'award' || name === 'graduation-cap' || name === 'book-open' || name === 'globe') return name;
  if (code === 'AMERICAN_CURRICULUM') return 'award';
  if (code === 'BRITISH_CURRICULUM') return 'graduation-cap';
  return 'book-open';
}

export function resolveGradeMathIcon(code: string): GradeMathIconType {
  if (code.includes('SEC_2') || code.includes('SEC_3') || code.includes('11') || code.includes('12') || code.includes('13') || code.includes('AL') || code.includes('AS')) {
    return 'calculus';
  }
  if (code.includes('PREP_3') || code.includes('SEC_1') || code.includes('9') || code.includes('10') || code.includes('OL')) {
    return 'triangle';
  }
  if (code.includes('PREP_1') || code.includes('PREP_2') || code.includes('7') || code.includes('8')) {
    return 'division';
  }
  return 'operators';
}

export function resolveGradeDisplayTitle(
  grade: IGradeLevelAvailability,
  curriculumCode: CurriculumCode,
  activeGulfCountry: IGulfCountryData,
  isAr: boolean
): string {
  if (curriculumCode === 'GULF') {
    const countryGrade = activeGulfCountry.grades.find((g) => g.code === grade.code);
    if (countryGrade) return isAr ? countryGrade.titleAr : countryGrade.titleEn;
  }
  if (isAr && grade.titleAr) return grade.titleAr;
  if (!isAr && grade.titleEn) return grade.titleEn;
  for (const node of CANONICAL_CURRICULUM_TREE) {
    const meta = node.grades.find((g) => g.code === grade.code);
    if (meta) return isAr ? meta.titleAr : meta.titleEn;
  }
  return isAr ? grade.shortLabelAr || grade.titleAr : grade.shortLabelEn || grade.titleEn;
}

export function resolveGradeStageLabel(grade: IGradeLevelAvailability, isAr: boolean): string {
  if (grade.stageAr && grade.stageAr !== 'المرحلة الدراسية') {
    return isAr ? grade.stageAr : grade.stageEn || grade.stageAr;
  }
  const code = grade.code;
  if (code.startsWith('PRI') || code.includes('PRIMARY') || PRIMARY_GRADE_CODES.has(code)) {
    return isAr ? 'المرحلة الابتدائية' : 'Primary Stage';
  }
  if (code.startsWith('PREP') || code.includes('PREP') || ['GRADE_7', 'GRADE_8', 'GRADE_9'].includes(code)) {
    return isAr ? 'المرحلة الإعدادية' : 'Preparatory Stage';
  }
  if (code.startsWith('SEC') || code.includes('HIGH') || code.includes('SECONDARY') || ['GRADE_10', 'GRADE_11', 'GRADE_12'].includes(code)) {
    return isAr ? 'المرحلة الثانوية' : 'Secondary Stage';
  }
  return isAr ? grade.stageAr || 'المرحلة الدراسية' : grade.stageEn || 'Academic Stage';
}

export function resolveGradeSubtitle(grade: IGradeLevelAvailability, isAr: boolean): string {
  if (grade.hasPublishedUnits && grade.publishedUnitsCount > 0) {
    return isAr ? `${grade.publishedUnitsCount} وحدات متاحة` : `${grade.publishedUnitsCount} Units Available`;
  }
  if (grade.hasPlacementTest) {
    return isAr ? 'امتحان تحديد المستوى متاح' : 'Placement Test Available';
  }
  return isAr ? 'قريباً' : 'Coming Soon';
}

export function resolveGulfCountryShortNameAr(code: string): string {
  switch (code) {
    case 'SA': return 'السعودية';
    case 'QA': return 'قطر';
    case 'AE': return 'الإمارات';
    case 'KW': return 'الكويت';
    default: return code;
  }
}

export function resolveCurriculumSummary(code: CurriculumCode, isAr: boolean): string {
  switch (code) {
    case 'EGYPTIAN': return isAr ? 'الثانوية العامة • صفوف 1-3 ثانوي' : 'Thanawiya Amma • Sec 1-3';
    case 'GULF': return isAr ? 'السعودية • الإمارات • الكويت • قطر' : 'KSA • UAE • Kuwait • Qatar';
    case 'INTERNATIONAL': return isAr ? 'كامبريدج • إدكسل • أكسفورد' : 'Cambridge • Edexcel • Oxford';
    case 'AMERICAN': return isAr ? 'Digital SAT • EST I & II • ACT' : 'Digital SAT • EST I & II • ACT';
  }
}

export function resolveCurriculumBranches(code: CurriculumCode, isAr: boolean): string {
  switch (code) {
    case 'EGYPTIAN': return isAr ? 'الجبر والهندسة • التفاضل والتكامل • الاستاتيكا والديناميكا' : 'Algebra & Geometry • Calculus • Statics & Dynamics';
    case 'GULF': return isAr ? 'القدرات • التحصيلي • الرياضيات المتقدمة' : 'Qudurat • Tahsili • Advanced Math';
    case 'INTERNATIONAL': return isAr ? 'الرياضيات البحتة والميكانيكا والإحصاء' : 'OL & AL Pure Math • Mechanics • Statistics';
    case 'AMERICAN': return isAr ? 'الجبر المتقدم وحل المسائل الهندسية' : 'Heart of Algebra • Problem Solving • Advanced Math';
  }
}

export function resolveCurriculumBgImage(code: CurriculumCode): string {
  switch (code) {
    case 'AMERICAN': return '/assets/branding/curriculum-card-sat.webp';
    case 'EGYPTIAN': return '/assets/branding/curriculum-card-egyptian.webp';
    case 'GULF': return '/assets/branding/curriculum-card-gulf.webp';
    case 'INTERNATIONAL':
    default: return '/assets/branding/curriculum-card-british.webp?v=10';
  }
}

export function resolveCurriculumBgSrcset(code: CurriculumCode): string {
  switch (code) {
    case 'AMERICAN': return '/assets/branding/curriculum-card-sat-sm.webp 320w, /assets/branding/curriculum-card-sat.webp 512w';
    case 'EGYPTIAN': return '/assets/branding/curriculum-card-egyptian-sm.webp 320w, /assets/branding/curriculum-card-egyptian.webp 512w';
    case 'GULF': return '/assets/branding/curriculum-card-gulf-sm.webp 320w, /assets/branding/curriculum-card-gulf.webp 512w';
    case 'INTERNATIONAL':
    default: return '/assets/branding/curriculum-card-british-sm.webp?v=10 320w, /assets/branding/curriculum-card-british.webp?v=10 512w';
  }
}
