import {
  ACADEMIC_TERM_CODES,
  AcademicTermCode,
  CURRICULUM_CODES,
  CurriculumCode
} from '@core/models';

export { ACADEMIC_TERM_CODES, CURRICULUM_CODES };
export type { AcademicTermCode, CurriculumCode };

/**
 * Pure helper function to determine whether a given curriculum operates on academic terms (Term 1 / Term 2).
 * Only EGYPTIAN and GULF have academic terms. AMERICAN and INTERNATIONAL operate continuously without terms.
 */
export function curriculumHasTerms(curriculumCode: string | null | undefined): boolean {
  return curriculumCode === 'EGYPTIAN' || curriculumCode === 'GULF';
}

export interface IGradeLevelMeta {
  readonly code: string;
  readonly titleAr: string;
  readonly titleEn: string;
  readonly shortLabelAr: string;
  readonly shortLabelEn: string;
  readonly stageAr: string;
  readonly stageEn: string;
  readonly subjectAr?: string;
  readonly subjectEn?: string;
  readonly branchAr?: string;
  readonly branchEn?: string;
  readonly tracks?: readonly { readonly code: string; readonly titleAr: string; readonly titleEn: string; }[];
}

export interface ITermMeta {
  readonly code: AcademicTermCode;
  readonly titleAr: string;
  readonly titleEn: string;
  readonly labelAr: string;
  readonly labelEn: string;
}

export interface ICurriculumNode {
  readonly code: CurriculumCode;
  readonly titleAr: string;
  readonly titleEn: string;
  readonly subtitleAr: string;
  readonly subtitleEn: string;
  readonly taglineAr: string;
  readonly taglineEn: string;
  readonly descriptionAr: string;
  readonly descriptionEn: string;
  readonly iconName: string;
  readonly mathWatermarkSymbol: 'π' | 'Σ' | '∞' | '✦';
  readonly accentColorHex: string;
  readonly badgeTextAr: string;
  readonly badgeTextEn: string;
  readonly hasTerms: boolean;
  readonly grades: readonly IGradeLevelMeta[];
  readonly terms: readonly ITermMeta[];
}

export const CANONICAL_ACADEMIC_TERMS: readonly ITermMeta[] = [
  {
    code: 'TERM_1',
    titleAr: 'الفصل الدراسي الأول',
    titleEn: 'First Term (Fall Semester)',
    labelAr: 'الترم الأول',
    labelEn: 'Term 1'
  },
  {
    code: 'TERM_2',
    titleAr: 'الفصل الدراسي الثاني',
    titleEn: 'Second Term (Spring Semester)',
    labelAr: 'الترم الثاني',
    labelEn: 'Term 2'
  }
] as const;

export interface IGulfStageDefinition {
  readonly code: string;
  readonly nameAr: string;
  readonly nameEn: string;
  readonly gradeCodes: readonly string[];
}

export interface IGulfCountryData {
  readonly code: 'SA' | 'QA' | 'AE' | 'KW';
  readonly nameAr: string;
  readonly nameEn: string;
  readonly flagEmoji: string;
  readonly stages: readonly IGulfStageDefinition[];
  readonly grades: readonly IGradeLevelMeta[];
}

export interface IInternationalStageDefinition {
  readonly code: string;
  readonly nameAr: string;
  readonly nameEn: string;
  readonly badgeColorClass?: string;
  readonly gradeCodes: readonly string[];
}

export interface IInternationalDivisionData {
  readonly code: 'AMERICAN_CURRICULUM' | 'BRITISH_CURRICULUM';
  readonly nameAr: string;
  readonly nameEn: string;
  readonly iconName: string;
  readonly mathSymbol: string;
  readonly accentColorHex: string;
  readonly stages: readonly IInternationalStageDefinition[];
  readonly grades: readonly IGradeLevelMeta[];
}

export interface IStageGroupedGrades<T = IGradeLevelMeta> {
  readonly stageLabel: string;
  readonly grades: readonly T[];
}
