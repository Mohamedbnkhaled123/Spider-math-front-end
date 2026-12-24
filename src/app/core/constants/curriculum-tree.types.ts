import {
  ACADEMIC_TERM_CODES,
  AcademicTermCode,
  CURRICULUM_CODES,
  CurriculumCode
} from '@core/models';

export { ACADEMIC_TERM_CODES, CURRICULUM_CODES };
export type { AcademicTermCode, CurriculumCode };

export type CurriculumTrackTermMeta = {
  readonly code: string;
  readonly hasTerms?: boolean;
  readonly has_terms?: boolean;
};

export function resolveTrackHasTermsFlag(
  track: { readonly hasTerms?: boolean; readonly has_terms?: boolean } | null | undefined,
  fallback?: boolean
): boolean | undefined {
  if (typeof track?.hasTerms === 'boolean') return track.hasTerms;
  if (typeof track?.has_terms === 'boolean') return track.has_terms;
  return fallback;
}

export function normalizeCurriculumCodeForTerms(
  curriculum?: string | null,
  gradeLevel?: string | null
): string {
  const cleanCurr = (curriculum || '').trim().toUpperCase();
  if (!cleanCurr) return '';
  if (cleanCurr === 'ALL') return 'ALL';

  let normCurr = cleanCurr;
  if (cleanCurr === 'EGYPTIAN' || cleanCurr.includes('EGYPT') || cleanCurr.includes('مصر')) {
    normCurr = 'EGYPTIAN';
  } else if (cleanCurr === 'GULF' || cleanCurr.includes('GULF') || cleanCurr.includes('خليج')) {
    normCurr = 'GULF';
  } else if (
    cleanCurr === 'INTERNATIONAL' ||
    cleanCurr.includes('INT') ||
    cleanCurr.includes('IGCSE') ||
    cleanCurr.includes('بريطان') ||
    cleanCurr.includes('دول')
  ) {
    normCurr = 'INTERNATIONAL';
  } else if (
    cleanCurr === 'AMERICAN' ||
    cleanCurr.includes('AMER') ||
    cleanCurr.includes('أمر') ||
    cleanCurr.includes('امريك') ||
    cleanCurr.includes('دبلوم')
  ) {
    normCurr = 'AMERICAN';
  }

  const cleanGrade = (gradeLevel || '').trim().toUpperCase();
  if (normCurr === 'AMERICAN' && /^US_GRADE_\d+$/i.test(cleanGrade)) {
    return 'INTERNATIONAL';
  }
  return normCurr;
}

/**
 * Pure helper function to determine whether a given curriculum operates on academic terms (Term 1 / Term 2).
 * Respects explicit `hasTerms`/`has_terms` on dynamic CMS tracks and falls back to EGYPTIAN | GULF.
 * Maps AMERICAN + US_GRADE_* to INTERNATIONAL (term-less).
 */
export function curriculumHasTerms(
  curriculum: string | null | undefined,
  gradeLevel?: string | null,
  tracks?: readonly CurriculumTrackTermMeta[]
): boolean {
  const effective = normalizeCurriculumCodeForTerms(curriculum, gradeLevel);
  if (!effective || effective === 'ALL') {
    return false;
  }
  if (tracks?.length) {
    const track = tracks.find((t) => t.code?.trim().toUpperCase() === effective);
    const trackFlag = resolveTrackHasTermsFlag(track);
    if (typeof trackFlag === 'boolean') {
      return trackFlag;
    }
  }
  return effective === 'EGYPTIAN' || effective === 'GULF';
}

export function normalizeAcademicTermCode(raw?: string | null): AcademicTermCode | '' {
  const val = (raw || '').trim().toUpperCase();
  if (!val) return '';
  if (val === 'TERM_1' || val === 'TERM 1' || val.includes('أول') || val.includes('اول')) return 'TERM_1';
  if (val === 'TERM_2' || val === 'TERM 2' || val.includes('ثان')) return 'TERM_2';
  return '';
}

export function formatCurriculumTermLabel(params: {
  curriculum?: string | null;
  gradeLevel?: string | null;
  term?: string | null;
  isArabic: boolean;
  tracks?: readonly CurriculumTrackTermMeta[];
  defaultTermIfMissing?: boolean;
}): string {
  if (!curriculumHasTerms(params.curriculum, params.gradeLevel, params.tracks)) {
    return '';
  }
  const code =
    normalizeAcademicTermCode(params.term) || (params.defaultTermIfMissing ? 'TERM_1' : '');
  if (code === 'TERM_1') return params.isArabic ? 'الترم الأول' : 'Term 1';
  if (code === 'TERM_2') return params.isArabic ? 'الترم الثاني' : 'Term 2';
  return '';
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
