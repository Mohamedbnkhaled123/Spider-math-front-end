import type { IGradeOption } from '@core/models';
import {
  CANONICAL_ACADEMIC_TERMS,
  ICurriculumNode,
  IGradeLevelMeta,
  IGulfCountryData,
  IInternationalDivisionData,
  IStageGroupedGrades,
  ITermMeta
} from './curriculum-tree.types';
import { CANONICAL_CURRICULUM_TREE } from './curriculum-canonical.data';
import { GULF_COUNTRIES_DATA } from './curriculum-gulf.data';
import { INTERNATIONAL_DIVISIONS_DATA } from './curriculum-international.data';

/**
 * Fast lookup utilities
 */
export function findCurriculumByCode(code: string): ICurriculumNode | undefined {
  return CANONICAL_CURRICULUM_TREE.find(c => c.code === code);
}

export function findGradeByCode(curriculumCode: string, gradeCode: string): IGradeLevelMeta | undefined {
  const curriculum = findCurriculumByCode(curriculumCode);
  return curriculum?.grades.find(g => g.code === gradeCode);
}

export function findTermByCode(termCode: string): ITermMeta | undefined {
  return CANONICAL_ACADEMIC_TERMS.find(t => t.code === termCode);
}

export function findGulfCountry(code: string): IGulfCountryData | undefined {
  return GULF_COUNTRIES_DATA.find(c => c.code === code);
}

export function getGulfCountryGrades(countryCode: string): readonly IGradeLevelMeta[] {
  const country = findGulfCountry(countryCode);
  return country ? country.grades : (findCurriculumByCode('GULF')?.grades || []);
}

export function findInternationalDivision(code: string): IInternationalDivisionData | undefined {
  return INTERNATIONAL_DIVISIONS_DATA.find(d => d.code === code);
}

export function groupGradesByStage<T extends { stageAr?: string; stageEn?: string }>(
  grades: readonly T[],
  isArabic: boolean
): IStageGroupedGrades<T>[] {
  const groups: { stageLabel: string; grades: T[] }[] = [];
  for (const grade of grades) {
    const stageLabel =
      (isArabic ? grade.stageAr : (grade.stageEn || grade.stageAr)) ||
      (isArabic ? 'الصفوف الدراسية' : 'Grade Levels');
    let group = groups.find(g => g.stageLabel === stageLabel);
    if (!group) {
      group = { stageLabel, grades: [] };
      groups.push(group);
    }
    group.grades.push(grade);
  }
  return groups;
}

export function getGulfCountryShortName(code: 'SA' | 'QA' | 'AE' | 'KW', isArabic: boolean): string {
  switch (code) {
    case 'SA':
      return isArabic ? 'السعودية' : 'KSA';
    case 'QA':
      return isArabic ? 'قطر' : 'Qatar';
    case 'AE':
      return isArabic ? 'الإمارات' : 'UAE';
    case 'KW':
      return isArabic ? 'الكويت' : 'Kuwait';
  }
}

export function detectInternationalDivisionForGrade(
  gradeCode: string | null | undefined
): 'AMERICAN_CURRICULUM' | 'BRITISH_CURRICULUM' {
  if (!gradeCode) return 'AMERICAN_CURRICULUM';
  const normalized = gradeCode.trim().toUpperCase();
  const britishDiv = INTERNATIONAL_DIVISIONS_DATA.find(d => d.code === 'BRITISH_CURRICULUM');
  if (
    britishDiv?.grades.some(g => g.code === normalized) ||
    normalized.includes('IGCSE') ||
    normalized.includes('UK_') ||
    normalized.includes('ALEVEL') ||
    normalized.includes('OL_')
  ) {
    return 'BRITISH_CURRICULUM';
  }
  return 'AMERICAN_CURRICULUM';
}

const GRADE_DESCENDING_ORDER: Record<string, number> = {
  // Egyptian / Baccalaureate
  SEC_3: 10,
  SEC_2: 11,
  SEC_1: 12,
  BACC_12: 13,
  BACC_11: 14,
  BACC_10: 15,
  PREP_3: 20,
  PREP_2: 21,
  PREP_1: 22,
  PRI_6: 30,
  PRI_5: 31,
  PRI_4: 32,
  PRI_3: 33,
  PRI_2: 34,
  PRI_1: 35,

  // Gulf
  GRADE_12: 10,
  GRADE_11: 11,
  GRADE_10: 12,
  GRADE_9: 20,
  GRADE_8: 21,
  GRADE_7: 22,
  GRADE_6: 30,
  GRADE_5: 31,
  GRADE_4: 32,
  GRADE_3: 33,
  GRADE_2: 34,
  GRADE_1: 35,

  // International
  IGCSE_AL: 10,
  IGCSE_AS: 11,
  IGCSE_YEAR_13: 12,
  IGCSE_YEAR_12: 13,
  IGCSE_OL: 14,
  IGCSE_YEAR_11: 15,
  IGCSE_YEAR_10: 16,
  IGCSE_YEAR_9: 20,
  IGCSE_YEAR_8: 21,
  IGCSE_YEAR_7: 22,
  IGCSE_YEAR_6: 30,
  IGCSE_YEAR_5: 31,
  IGCSE_YEAR_4: 32,
  IGCSE_YEAR_3: 33,
  IGCSE_YEAR_2: 34,
  IGCSE_YEAR_1: 35,
  US_GRADE_12: 40,
  US_GRADE_11: 41,
  US_GRADE_10: 42,
  US_GRADE_9: 43,
  US_GRADE_8: 44,
  US_GRADE_7: 45,
  US_GRADE_6: 46,
  US_GRADE_5: 47,
  US_GRADE_4: 48,
  US_GRADE_3: 49,
  US_GRADE_2: 50,
  US_GRADE_1: 51,

  // American Diploma
  ACT_2: 10,
  ACT_1: 11,
  ACT_MATH: 12,
  EST_2: 13,
  EST_1: 14,
  EST_MATH: 15,
  SAT_2: 16,
  SAT_1: 17,
  SAT_MATH: 18,
  SAT: 19
};

export function sortGradesDescending(grades: IGradeOption[]): IGradeOption[] {
  const hasCustomOrder = grades.some((g) => g.order !== undefined);
  if (hasCustomOrder) {
    return [...grades].sort((a, b) => {
      const orderA = a.order ?? GRADE_DESCENDING_ORDER[a.code] ?? 999;
      const orderB = b.order ?? GRADE_DESCENDING_ORDER[b.code] ?? 999;
      if (orderA !== orderB) return orderA - orderB;
      return a.code.localeCompare(b.code);
    });
  }
  return [...grades].sort((a, b) => {
    const orderA = GRADE_DESCENDING_ORDER[a.code] ?? 999;
    const orderB = GRADE_DESCENDING_ORDER[b.code] ?? 999;
    if (orderA !== orderB) return orderA - orderB;
    return a.code.localeCompare(b.code);
  });
}

/**
 * Preserves teacher-configured dynamic grade order loaded from the backend.
 * If explicit numeric `order` values exist, sorts by them (breaking ties by saved array index);
 * otherwise preserves the exact saved array order from MongoDB and stamps `order`.
 */
export function normalizeDynamicTrackGrades(grades: IGradeOption[]): IGradeOption[] {
  if (!Array.isArray(grades) || grades.length === 0) return [];
  const indexed = grades.map((g, idx) => ({ g, idx }));
  const hasExplicitOrder = grades.some((g) => typeof g.order === 'number' && Number.isFinite(g.order));
  if (hasExplicitOrder) {
    indexed.sort((a, b) => {
      const orderA = typeof a.g.order === 'number' && Number.isFinite(a.g.order) ? a.g.order : a.idx + 1;
      const orderB = typeof b.g.order === 'number' && Number.isFinite(b.g.order) ? b.g.order : b.idx + 1;
      if (orderA !== orderB) return orderA - orderB;
      return a.idx - b.idx;
    });
  }
  return indexed.map(({ g }, i) => ({ ...g, order: i + 1 }));
}
