/**
 * Spider Math Educational Platform
 * Core Domain Models — Academic Primitives & Curriculum Hierarchy
 * Single Source of Truth for curriculum codes, terms, grades, and tracks.
 */

export const CURRICULUM_CODES = [
  'EGYPTIAN',
  'GULF',
  'INTERNATIONAL',
  'AMERICAN'
] as const;

export type CurriculumCode = (typeof CURRICULUM_CODES)[number];

export const ACADEMIC_TERM_CODES = ['TERM_1', 'TERM_2'] as const;
export type AcademicTermCode = (typeof ACADEMIC_TERM_CODES)[number];

export type ModuleIndex = 1 | 2;
export type CalculatorType = 'NONE' | 'DESMOS';
export type QuestionType = 'MCQ' | 'ESSAY' | 'ESSAY_PHOTO' | 'INPUT_TEXT';
export type StudentQuestionType = Exclude<QuestionType, 'ESSAY_PHOTO'>;
export type AssessmentKind = 'QUIZ' | 'HOMEWORK' | 'EXAM' | 'COMPREHENSIVE_EXAM';
export type AccessScope = 'FULL' | 'ASSESSMENTS_ONLY';
export type UnitPackageCategory = 'STUDY_UNIT';

export type GulfCountryOverrideCode = 'SA' | 'QA' | 'AE' | 'KW';

export interface ICountryGradeTitleOverride {
  titleAr: string;
  titleEn?: string;
}

export type ICountryGradeTitlesMap = Partial<
  Record<GulfCountryOverrideCode, ICountryGradeTitleOverride>
>;

export interface IGradeOption {
  code: string;
  order?: number;
  titleAr: string;
  titleEn?: string;
  shortLabelAr?: string;
  shortLabelEn?: string;
  stageCode?: string;
  stageAr?: string;
  stageEn?: string;
  countryCode?: string;
  countryTitles?: ICountryGradeTitlesMap;
  divisionCode?: string;
  isCustom?: boolean;
  hasTerms?: boolean;
  has_terms?: boolean;
}

export interface ICurriculumStage {
  code: string;
  order?: number;
  nameAr: string;
  nameEn?: string;
  gradeCodes?: string[];
}

export interface ICurriculumDivision {
  code: string;
  nameAr: string;
  nameEn?: string;
  iconName?: string;
  stages?: ICurriculumStage[];
}

export interface ICurriculumTrack {
  code: CurriculumCode;
  nameAr: string;
  nameEn?: string;
  hasTerms?: boolean;
  has_terms?: boolean;
  divisions?: ICurriculumDivision[];
  stages?: ICurriculumStage[];
  grades: IGradeOption[];
}
