/**
 * Spider Math Educational Platform — Canonical Academic UI Hierarchy Tree
 * Version: v2.3
 *
 * 1. Curriculum Track (CURRICULUMS)
 *    └── 2. Grade Level (GRADE_LEVELS_BY_CURRICULUM)
 *        └── 3. Academic Term (ACADEMIC_TERMS: TERM_1, TERM_2 where applicable)
 *            └── 4. Unit Package (UnitPackage)
 *                └── 5. Lectures & Assessments
 */

import {
  ACADEMIC_TERM_CODES,
  AcademicTermCode,
  CURRICULUM_CODES,
  CurriculumCode,
  IGradeOption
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

export const GULF_COUNTRIES_DATA: readonly IGulfCountryData[] = [
  // 1. المملكة العربية السعودية (ابتدائي 1-6، متوسط 7-9، ثانوي 10-12)
  {
    code: 'SA',
    nameAr: 'المملكة العربية السعودية',
    nameEn: 'Saudi Arabia',
    flagEmoji: '',
    stages: [
      {
        code: 'SECONDARY',
        nameAr: 'المرحلة الثانوية',
        nameEn: 'Secondary Stage',
        gradeCodes: ['GRADE_12', 'GRADE_11', 'GRADE_10']
      },
      {
        code: 'INTERMEDIATE',
        nameAr: 'المرحلة المتوسطة',
        nameEn: 'Intermediate Stage',
        gradeCodes: ['GRADE_9', 'GRADE_8', 'GRADE_7']
      },
      {
        code: 'PRIMARY',
        nameAr: 'المرحلة الابتدائية',
        nameEn: 'Primary Stage',
        gradeCodes: ['GRADE_6', 'GRADE_5', 'GRADE_4', 'GRADE_3', 'GRADE_2', 'GRADE_1']
      }
    ],
    grades: [
      {
        code: 'GRADE_12',
        titleAr: 'الصف الثالث الثانوي (السعودية)',
        titleEn: 'Grade 12 (3rd Secondary — KSA)',
        shortLabelAr: '٣ ثانوي',
        shortLabelEn: 'Sec 3',
        stageAr: 'المرحلة الثانوية',
        stageEn: 'Secondary Stage'
      },
      {
        code: 'GRADE_11',
        titleAr: 'الصف الثاني الثانوي (السعودية)',
        titleEn: 'Grade 11 (2nd Secondary — KSA)',
        shortLabelAr: '٢ ثانوي',
        shortLabelEn: 'Sec 2',
        stageAr: 'المرحلة الثانوية',
        stageEn: 'Secondary Stage'
      },
      {
        code: 'GRADE_10',
        titleAr: 'الصف الأول الثانوي (السعودية)',
        titleEn: 'Grade 10 (1st Secondary — KSA)',
        shortLabelAr: '١ ثانوي',
        shortLabelEn: 'Sec 1',
        stageAr: 'المرحلة الثانوية',
        stageEn: 'Secondary Stage'
      },
      {
        code: 'GRADE_9',
        titleAr: 'الصف الثالث المتوسط (السعودية)',
        titleEn: 'Grade 9 (3rd Intermediate — KSA)',
        shortLabelAr: '٣ متوسط',
        shortLabelEn: 'Inter 3',
        stageAr: 'المرحلة المتوسطة',
        stageEn: 'Intermediate Stage'
      },
      {
        code: 'GRADE_8',
        titleAr: 'الصف الثاني المتوسط (السعودية)',
        titleEn: 'Grade 8 (2nd Intermediate — KSA)',
        shortLabelAr: '٢ متوسط',
        shortLabelEn: 'Inter 2',
        stageAr: 'المرحلة المتوسطة',
        stageEn: 'Intermediate Stage'
      },
      {
        code: 'GRADE_7',
        titleAr: 'الصف الأول المتوسط (السعودية)',
        titleEn: 'Grade 7 (1st Intermediate — KSA)',
        shortLabelAr: '١ متوسط',
        shortLabelEn: 'Inter 1',
        stageAr: 'المرحلة المتوسطة',
        stageEn: 'Intermediate Stage'
      },
      {
        code: 'GRADE_6',
        titleAr: 'الصف السادس الابتدائي (السعودية)',
        titleEn: 'Grade 6 (Primary — KSA)',
        shortLabelAr: '٦ ابتدائي',
        shortLabelEn: 'Pri 6',
        stageAr: 'المرحلة الابتدائية',
        stageEn: 'Primary Stage'
      },
      {
        code: 'GRADE_5',
        titleAr: 'الصف الخامس الابتدائي (السعودية)',
        titleEn: 'Grade 5 (Primary — KSA)',
        shortLabelAr: '٥ ابتدائي',
        shortLabelEn: 'Pri 5',
        stageAr: 'المرحلة الابتدائية',
        stageEn: 'Primary Stage'
      },
      {
        code: 'GRADE_4',
        titleAr: 'الصف الرابع الابتدائي (السعودية)',
        titleEn: 'Grade 4 (Primary — KSA)',
        shortLabelAr: '٤ ابتدائي',
        shortLabelEn: 'Pri 4',
        stageAr: 'المرحلة الابتدائية',
        stageEn: 'Primary Stage'
      },
      {
        code: 'GRADE_3',
        titleAr: 'الصف الثالث الابتدائي (السعودية)',
        titleEn: 'Grade 3 (Primary — KSA)',
        shortLabelAr: '٣ ابتدائي',
        shortLabelEn: 'Pri 3',
        stageAr: 'المرحلة الابتدائية',
        stageEn: 'Primary Stage'
      },
      {
        code: 'GRADE_2',
        titleAr: 'الصف الثاني الابتدائي (السعودية)',
        titleEn: 'Grade 2 (Primary — KSA)',
        shortLabelAr: '٢ ابتدائي',
        shortLabelEn: 'Pri 2',
        stageAr: 'المرحلة الابتدائية',
        stageEn: 'Primary Stage'
      },
      {
        code: 'GRADE_1',
        titleAr: 'الصف الأول الابتدائي (السعودية)',
        titleEn: 'Grade 1 (Primary — KSA)',
        shortLabelAr: '١ ابتدائي',
        shortLabelEn: 'Pri 1',
        stageAr: 'المرحلة الابتدائية',
        stageEn: 'Primary Stage'
      }
    ]
  },

  // 2. دولة قطر (ابتدائي 1-6، إعدادي 7-9، ثانوي 10-12)
  {
    code: 'QA',
    nameAr: 'دولة قطر',
    nameEn: 'Qatar',
    flagEmoji: '',
    stages: [
      {
        code: 'SECONDARY',
        nameAr: 'المرحلة الثانوية',
        nameEn: 'Secondary Stage',
        gradeCodes: ['GRADE_12', 'GRADE_11', 'GRADE_10']
      },
      {
        code: 'PREPARATORY',
        nameAr: 'المرحلة الإعدادية',
        nameEn: 'Preparatory Stage',
        gradeCodes: ['GRADE_9', 'GRADE_8', 'GRADE_7']
      },
      {
        code: 'PRIMARY',
        nameAr: 'المرحلة الابتدائية',
        nameEn: 'Primary Stage',
        gradeCodes: ['GRADE_6', 'GRADE_5', 'GRADE_4', 'GRADE_3', 'GRADE_2', 'GRADE_1']
      }
    ],
    grades: [
      {
        code: 'GRADE_12',
        titleAr: 'الصف الثاني عشر الثانوي (قطر)',
        titleEn: 'Grade 12 (Secondary — Qatar)',
        shortLabelAr: '١٢ ثانوي',
        shortLabelEn: 'Sec 12',
        stageAr: 'المرحلة الثانوية',
        stageEn: 'Secondary Stage'
      },
      {
        code: 'GRADE_11',
        titleAr: 'الصف الحادي عشر الثانوي (قطر)',
        titleEn: 'Grade 11 (Secondary — Qatar)',
        shortLabelAr: '١١ ثانوي',
        shortLabelEn: 'Sec 11',
        stageAr: 'المرحلة الثانوية',
        stageEn: 'Secondary Stage'
      },
      {
        code: 'GRADE_10',
        titleAr: 'الصف العاشر الثانوي (قطر)',
        titleEn: 'Grade 10 (Secondary — Qatar)',
        shortLabelAr: '١٠ ثانوي',
        shortLabelEn: 'Sec 10',
        stageAr: 'المرحلة الثانوية',
        stageEn: 'Secondary Stage'
      },
      {
        code: 'GRADE_9',
        titleAr: 'الصف التاسع - الثالث الإعدادي (قطر)',
        titleEn: 'Grade 9 (3rd Preparatory — Qatar)',
        shortLabelAr: '٣ إعدادي',
        shortLabelEn: 'Prep 3',
        stageAr: 'المرحلة الإعدادية',
        stageEn: 'Preparatory Stage'
      },
      {
        code: 'GRADE_8',
        titleAr: 'الصف الثامن - الثاني الإعدادي (قطر)',
        titleEn: 'Grade 8 (2nd Preparatory — Qatar)',
        shortLabelAr: '٢ إعدادي',
        shortLabelEn: 'Prep 2',
        stageAr: 'المرحلة الإعدادية',
        stageEn: 'Preparatory Stage'
      },
      {
        code: 'GRADE_7',
        titleAr: 'الصف السابع - الأول الإعدادي (قطر)',
        titleEn: 'Grade 7 (1st Preparatory — Qatar)',
        shortLabelAr: '١ إعدادي',
        shortLabelEn: 'Prep 1',
        stageAr: 'المرحلة الإعدادية',
        stageEn: 'Preparatory Stage'
      },
      {
        code: 'GRADE_6',
        titleAr: 'الصف السادس الابتدائي (قطر)',
        titleEn: 'Grade 6 (Primary — Qatar)',
        shortLabelAr: '٦ ابتدائي',
        shortLabelEn: 'Pri 6',
        stageAr: 'المرحلة الابتدائية',
        stageEn: 'Primary Stage'
      },
      {
        code: 'GRADE_5',
        titleAr: 'الصف الخامس الابتدائي (قطر)',
        titleEn: 'Grade 5 (Primary — Qatar)',
        shortLabelAr: '٥ ابتدائي',
        shortLabelEn: 'Pri 5',
        stageAr: 'المرحلة الابتدائية',
        stageEn: 'Primary Stage'
      },
      {
        code: 'GRADE_4',
        titleAr: 'الصف الرابع الابتدائي (قطر)',
        titleEn: 'Grade 4 (Primary — Qatar)',
        shortLabelAr: '٤ ابتدائي',
        shortLabelEn: 'Pri 4',
        stageAr: 'المرحلة الابتدائية',
        stageEn: 'Primary Stage'
      },
      {
        code: 'GRADE_3',
        titleAr: 'الصف الثالث الابتدائي (قطر)',
        titleEn: 'Grade 3 (Primary — Qatar)',
        shortLabelAr: '٣ ابتدائي',
        shortLabelEn: 'Pri 3',
        stageAr: 'المرحلة الابتدائية',
        stageEn: 'Primary Stage'
      },
      {
        code: 'GRADE_2',
        titleAr: 'الصف الثاني الابتدائي (قطر)',
        titleEn: 'Grade 2 (Primary — Qatar)',
        shortLabelAr: '٢ ابتدائي',
        shortLabelEn: 'Pri 2',
        stageAr: 'المرحلة الابتدائية',
        stageEn: 'Primary Stage'
      },
      {
        code: 'GRADE_1',
        titleAr: 'الصف الأول الابتدائي (قطر)',
        titleEn: 'Grade 1 (Primary — Qatar)',
        shortLabelAr: '١ ابتدائي',
        shortLabelEn: 'Pri 1',
        stageAr: 'المرحلة الابتدائية',
        stageEn: 'Primary Stage'
      }
    ]
  },

  // 3. الإمارات العربية المتحدة (الحلقة الأولى 1-4، الحلقة الثانية 5-8، الحلقة الثالثة 9-12)
  {
    code: 'AE',
    nameAr: 'الإمارات العربية المتحدة',
    nameEn: 'United Arab Emirates',
    flagEmoji: '',
    stages: [
      {
        code: 'CYCLE_3',
        nameAr: 'الحلقة الثالثة',
        nameEn: 'Cycle 3 (Grades 9-12)',
        gradeCodes: ['GRADE_12', 'GRADE_11', 'GRADE_10', 'GRADE_9']
      },
      {
        code: 'CYCLE_2',
        nameAr: 'الحلقة الثانية',
        nameEn: 'Cycle 2 (Grades 5-8)',
        gradeCodes: ['GRADE_8', 'GRADE_7', 'GRADE_6', 'GRADE_5']
      },
      {
        code: 'CYCLE_1',
        nameAr: 'الحلقة الأولى',
        nameEn: 'Cycle 1 (Grades 1-4)',
        gradeCodes: ['GRADE_4', 'GRADE_3', 'GRADE_2', 'GRADE_1']
      }
    ],
    grades: [
      {
        code: 'GRADE_12',
        titleAr: 'الصف الثاني عشر - الحلقة 3 (الإمارات)',
        titleEn: 'Grade 12 (Cycle 3 — UAE)',
        shortLabelAr: 'صف ١٢',
        shortLabelEn: 'Gr 12',
        stageAr: 'الحلقة الثالثة',
        stageEn: 'Cycle 3'
      },
      {
        code: 'GRADE_11',
        titleAr: 'الصف الحادي عشر - الحلقة 3 (الإمارات)',
        titleEn: 'Grade 11 (Cycle 3 — UAE)',
        shortLabelAr: 'صف ١١',
        shortLabelEn: 'Gr 11',
        stageAr: 'الحلقة الثالثة',
        stageEn: 'Cycle 3'
      },
      {
        code: 'GRADE_10',
        titleAr: 'الصف العاشر - الحلقة 3 (الإمارات)',
        titleEn: 'Grade 10 (Cycle 3 — UAE)',
        shortLabelAr: 'صف ١٠',
        shortLabelEn: 'Gr 10',
        stageAr: 'الحلقة الثالثة',
        stageEn: 'Cycle 3'
      },
      {
        code: 'GRADE_9',
        titleAr: 'الصف التاسع - الحلقة 3 (الإمارات)',
        titleEn: 'Grade 9 (Cycle 3 — UAE)',
        shortLabelAr: 'صف ٩',
        shortLabelEn: 'Gr 9',
        stageAr: 'الحلقة الثالثة',
        stageEn: 'Cycle 3'
      },
      {
        code: 'GRADE_8',
        titleAr: 'الصف الثامن - الحلقة 2 (الإمارات)',
        titleEn: 'Grade 8 (Cycle 2 — UAE)',
        shortLabelAr: 'صف ٨',
        shortLabelEn: 'Gr 8',
        stageAr: 'الحلقة الثانية',
        stageEn: 'Cycle 2'
      },
      {
        code: 'GRADE_7',
        titleAr: 'الصف السابع - الحلقة 2 (الإمارات)',
        titleEn: 'Grade 7 (Cycle 2 — UAE)',
        shortLabelAr: 'صف ٧',
        shortLabelEn: 'Gr 7',
        stageAr: 'الحلقة الثانية',
        stageEn: 'Cycle 2'
      },
      {
        code: 'GRADE_6',
        titleAr: 'الصف السادس - الحلقة 2 (الإمارات)',
        titleEn: 'Grade 6 (Cycle 2 — UAE)',
        shortLabelAr: 'صف ٦',
        shortLabelEn: 'Gr 6',
        stageAr: 'الحلقة الثانية',
        stageEn: 'Cycle 2'
      },
      {
        code: 'GRADE_5',
        titleAr: 'الصف الخامس - الحلقة 2 (الإمارات)',
        titleEn: 'Grade 5 (Cycle 2 — UAE)',
        shortLabelAr: 'صف ٥',
        shortLabelEn: 'Gr 5',
        stageAr: 'الحلقة الثانية',
        stageEn: 'Cycle 2'
      },
      {
        code: 'GRADE_4',
        titleAr: 'الصف الرابع - الحلقة 1 (الإمارات)',
        titleEn: 'Grade 4 (Cycle 1 — UAE)',
        shortLabelAr: 'صف ٤',
        shortLabelEn: 'Gr 4',
        stageAr: 'الحلقة الأولى',
        stageEn: 'Cycle 1'
      },
      {
        code: 'GRADE_3',
        titleAr: 'الصف الثالث - الحلقة 1 (الإمارات)',
        titleEn: 'Grade 3 (Cycle 1 — UAE)',
        shortLabelAr: 'صف ٣',
        shortLabelEn: 'Gr 3',
        stageAr: 'الحلقة الأولى',
        stageEn: 'Cycle 1'
      },
      {
        code: 'GRADE_2',
        titleAr: 'الصف الثاني - الحلقة 1 (الإمارات)',
        titleEn: 'Grade 2 (Cycle 1 — UAE)',
        shortLabelAr: 'صف ٢',
        shortLabelEn: 'Gr 2',
        stageAr: 'الحلقة الأولى',
        stageEn: 'Cycle 1'
      },
      {
        code: 'GRADE_1',
        titleAr: 'الصف الأول - الحلقة 1 (الإمارات)',
        titleEn: 'Grade 1 (Cycle 1 — UAE)',
        shortLabelAr: 'صف ١',
        shortLabelEn: 'Gr 1',
        stageAr: 'الحلقة الأولى',
        stageEn: 'Cycle 1'
      }
    ]
  },

  // 4. دولة الكويت (ابتدائي 1-5، متوسط 6-9، ثانوي 10-12)
  {
    code: 'KW',
    nameAr: 'دولة الكويت',
    nameEn: 'Kuwait',
    flagEmoji: '',
    stages: [
      {
        code: 'SECONDARY',
        nameAr: 'المرحلة الثانوية',
        nameEn: 'Secondary Stage',
        gradeCodes: ['GRADE_12', 'GRADE_11', 'GRADE_10']
      },
      {
        code: 'INTERMEDIATE',
        nameAr: 'المرحلة المتوسطة',
        nameEn: 'Intermediate Stage',
        gradeCodes: ['GRADE_9', 'GRADE_8', 'GRADE_7', 'GRADE_6']
      },
      {
        code: 'PRIMARY',
        nameAr: 'المرحلة الابتدائية',
        nameEn: 'Primary Stage',
        gradeCodes: ['GRADE_5', 'GRADE_4', 'GRADE_3', 'GRADE_2', 'GRADE_1']
      }
    ],
    grades: [
      {
        code: 'GRADE_12',
        titleAr: 'الصف الثاني عشر الثانوي (الكويت)',
        titleEn: 'Grade 12 (Secondary — Kuwait)',
        shortLabelAr: '١٢ ثانوي',
        shortLabelEn: 'Sec 12',
        stageAr: 'المرحلة الثانوية',
        stageEn: 'Secondary Stage'
      },
      {
        code: 'GRADE_11',
        titleAr: 'الصف الحادي عشر الثانوي (الكويت)',
        titleEn: 'Grade 11 (Secondary — Kuwait)',
        shortLabelAr: '١١ ثانوي',
        shortLabelEn: 'Sec 11',
        stageAr: 'المرحلة الثانوية',
        stageEn: 'Secondary Stage'
      },
      {
        code: 'GRADE_10',
        titleAr: 'الصف العاشر الثانوي (الكويت)',
        titleEn: 'Grade 10 (Secondary — Kuwait)',
        shortLabelAr: '١٠ ثانوي',
        shortLabelEn: 'Sec 10',
        stageAr: 'المرحلة الثانوية',
        stageEn: 'Secondary Stage'
      },
      {
        code: 'GRADE_9',
        titleAr: 'الصف التاسع المتوسط (الكويت)',
        titleEn: 'Grade 9 (Intermediate — Kuwait)',
        shortLabelAr: '٩ متوسط',
        shortLabelEn: 'Inter 9',
        stageAr: 'المرحلة المتوسطة',
        stageEn: 'Intermediate Stage'
      },
      {
        code: 'GRADE_8',
        titleAr: 'الصف الثامن المتوسط (الكويت)',
        titleEn: 'Grade 8 (Intermediate — Kuwait)',
        shortLabelAr: '٨ متوسط',
        shortLabelEn: 'Inter 8',
        stageAr: 'المرحلة المتوسطة',
        stageEn: 'Intermediate Stage'
      },
      {
        code: 'GRADE_7',
        titleAr: 'الصف السابع المتوسط (الكويت)',
        titleEn: 'Grade 7 (Intermediate — Kuwait)',
        shortLabelAr: '٧ متوسط',
        shortLabelEn: 'Inter 7',
        stageAr: 'المرحلة المتوسطة',
        stageEn: 'Intermediate Stage'
      },
      {
        code: 'GRADE_6',
        titleAr: 'الصف السادس المتوسط (الكويت)',
        titleEn: 'Grade 6 (Intermediate — Kuwait)',
        shortLabelAr: '٦ متوسط',
        shortLabelEn: 'Inter 6',
        stageAr: 'المرحلة المتوسطة',
        stageEn: 'Intermediate Stage'
      },
      {
        code: 'GRADE_5',
        titleAr: 'الصف الخامس الابتدائي (الكويت)',
        titleEn: 'Grade 5 (Primary — Kuwait)',
        shortLabelAr: '٥ ابتدائي',
        shortLabelEn: 'Pri 5',
        stageAr: 'المرحلة الابتدائية',
        stageEn: 'Primary Stage'
      },
      {
        code: 'GRADE_4',
        titleAr: 'الصف الرابع الابتدائي (الكويت)',
        titleEn: 'Grade 4 (Primary — Kuwait)',
        shortLabelAr: '٤ ابتدائي',
        shortLabelEn: 'Pri 4',
        stageAr: 'المرحلة الابتدائية',
        stageEn: 'Primary Stage'
      },
      {
        code: 'GRADE_3',
        titleAr: 'الصف الثالث الابتدائي (الكويت)',
        titleEn: 'Grade 3 (Primary — Kuwait)',
        shortLabelAr: '٣ ابتدائي',
        shortLabelEn: 'Pri 3',
        stageAr: 'المرحلة الابتدائية',
        stageEn: 'Primary Stage'
      },
      {
        code: 'GRADE_2',
        titleAr: 'الصف الثاني الابتدائي (الكويت)',
        titleEn: 'Grade 2 (Primary — Kuwait)',
        shortLabelAr: '٢ ابتدائي',
        shortLabelEn: 'Pri 2',
        stageAr: 'المرحلة الابتدائية',
        stageEn: 'Primary Stage'
      },
      {
        code: 'GRADE_1',
        titleAr: 'الصف الأول الابتدائي (الكويت)',
        titleEn: 'Grade 1 (Primary — Kuwait)',
        shortLabelAr: '١ ابتدائي',
        shortLabelEn: 'Pri 1',
        stageAr: 'المرحلة الابتدائية',
        stageEn: 'Primary Stage'
      }
    ]
  }
] as const;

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

export const INTERNATIONAL_DIVISIONS_DATA: readonly IInternationalDivisionData[] = [
  // 1. المنهج الأمريكي (American Curriculum)
  {
    code: 'AMERICAN_CURRICULUM',
    nameAr: 'المنهج الأمريكي',
    nameEn: 'American Curriculum',
    iconName: 'award',
    mathSymbol: '★',
    accentColorHex: '#3B82F6',
    stages: [
      {
        code: 'ELEMENTARY_SCHOOL',
        nameAr: 'المرحلة الابتدائية (Elementary School)',
        nameEn: 'Elementary School',
        badgeColorClass: 'text-emerald-500 bg-emerald-500/10 border-emerald-500/20',
        gradeCodes: ['US_GRADE_1', 'US_GRADE_2', 'US_GRADE_3', 'US_GRADE_4', 'US_GRADE_5']
      },
      {
        code: 'MIDDLE_SCHOOL',
        nameAr: 'المرحلة المتوسطة (Middle School)',
        nameEn: 'Middle School',
        badgeColorClass: 'text-sky-500 bg-sky-500/10 border-sky-500/20',
        gradeCodes: ['US_GRADE_6', 'US_GRADE_7', 'US_GRADE_8']
      },
      {
        code: 'HIGH_SCHOOL',
        nameAr: 'المرحلة الثانوية (High School)',
        nameEn: 'High School',
        badgeColorClass: 'text-indigo-500 bg-indigo-500/10 border-indigo-500/20',
        gradeCodes: ['US_GRADE_9', 'US_GRADE_10', 'US_GRADE_11', 'US_GRADE_12']
      }
    ],
    grades: [
      // Elementary School
      {
        code: 'US_GRADE_1',
        titleAr: 'المنهج الأمريكي - الصف الأول (Grade 1)',
        titleEn: 'American Curriculum — Grade 1 (Elementary)',
        shortLabelAr: 'Grade 1',
        shortLabelEn: 'Gr 1',
        stageAr: 'المرحلة الابتدائية (Elementary School)',
        stageEn: 'Elementary School',
        branchAr: 'المنهج الأمريكي',
        branchEn: 'American Curriculum'
      },
      {
        code: 'US_GRADE_2',
        titleAr: 'المنهج الأمريكي - الصف الثاني (Grade 2)',
        titleEn: 'American Curriculum — Grade 2 (Elementary)',
        shortLabelAr: 'Grade 2',
        shortLabelEn: 'Gr 2',
        stageAr: 'المرحلة الابتدائية (Elementary School)',
        stageEn: 'Elementary School',
        branchAr: 'المنهج الأمريكي',
        branchEn: 'American Curriculum'
      },
      {
        code: 'US_GRADE_3',
        titleAr: 'المنهج الأمريكي - الصف الثالث (Grade 3)',
        titleEn: 'American Curriculum — Grade 3 (Elementary)',
        shortLabelAr: 'Grade 3',
        shortLabelEn: 'Gr 3',
        stageAr: 'المرحلة الابتدائية (Elementary School)',
        stageEn: 'Elementary School',
        branchAr: 'المنهج الأمريكي',
        branchEn: 'American Curriculum'
      },
      {
        code: 'US_GRADE_4',
        titleAr: 'المنهج الأمريكي - الصف الرابع (Grade 4)',
        titleEn: 'American Curriculum — Grade 4 (Elementary)',
        shortLabelAr: 'Grade 4',
        shortLabelEn: 'Gr 4',
        stageAr: 'المرحلة الابتدائية (Elementary School)',
        stageEn: 'Elementary School',
        branchAr: 'المنهج الأمريكي',
        branchEn: 'American Curriculum'
      },
      {
        code: 'US_GRADE_5',
        titleAr: 'المنهج الأمريكي - الصف الخامس (Grade 5)',
        titleEn: 'American Curriculum — Grade 5 (Elementary)',
        shortLabelAr: 'Grade 5',
        shortLabelEn: 'Gr 5',
        stageAr: 'المرحلة الابتدائية (Elementary School)',
        stageEn: 'Elementary School',
        branchAr: 'المنهج الأمريكي',
        branchEn: 'American Curriculum'
      },
      // Middle School
      {
        code: 'US_GRADE_6',
        titleAr: 'المنهج الأمريكي - الصف السادس (Grade 6)',
        titleEn: 'American Curriculum — Grade 6 (Middle School)',
        shortLabelAr: 'Grade 6',
        shortLabelEn: 'Gr 6',
        stageAr: 'المرحلة المتوسطة (Middle School)',
        stageEn: 'Middle School',
        branchAr: 'المنهج الأمريكي',
        branchEn: 'American Curriculum'
      },
      {
        code: 'US_GRADE_7',
        titleAr: 'المنهج الأمريكي - الصف السابع (Grade 7)',
        titleEn: 'American Curriculum — Grade 7 (Middle School)',
        shortLabelAr: 'Grade 7',
        shortLabelEn: 'Gr 7',
        stageAr: 'المرحلة المتوسطة (Middle School)',
        stageEn: 'Middle School',
        branchAr: 'المنهج الأمريكي',
        branchEn: 'American Curriculum'
      },
      {
        code: 'US_GRADE_8',
        titleAr: 'المنهج الأمريكي - الصف الثامن (Grade 8)',
        titleEn: 'American Curriculum — Grade 8 (Middle School)',
        shortLabelAr: 'Grade 8',
        shortLabelEn: 'Gr 8',
        stageAr: 'المرحلة المتوسطة (Middle School)',
        stageEn: 'Middle School',
        branchAr: 'المنهج الأمريكي',
        branchEn: 'American Curriculum'
      },
      // High School
      {
        code: 'US_GRADE_9',
        titleAr: 'المنهج الأمريكي - الصف التاسع (Grade 9)',
        titleEn: 'American Curriculum — Grade 9 (High School)',
        shortLabelAr: 'Grade 9',
        shortLabelEn: 'Gr 9',
        stageAr: 'المرحلة الثانوية (High School)',
        stageEn: 'High School',
        branchAr: 'المنهج الأمريكي',
        branchEn: 'American Curriculum'
      },
      {
        code: 'US_GRADE_10',
        titleAr: 'المنهج الأمريكي - الصف العاشر (Grade 10)',
        titleEn: 'American Curriculum — Grade 10 (High School)',
        shortLabelAr: 'Grade 10',
        shortLabelEn: 'Gr 10',
        stageAr: 'المرحلة الثانوية (High School)',
        stageEn: 'High School',
        branchAr: 'المنهج الأمريكي',
        branchEn: 'American Curriculum'
      },
      {
        code: 'US_GRADE_11',
        titleAr: 'المنهج الأمريكي - الصف الحادي عشر (Grade 11)',
        titleEn: 'American Curriculum — Grade 11 (High School)',
        shortLabelAr: 'Grade 11',
        shortLabelEn: 'Gr 11',
        stageAr: 'المرحلة الثانوية (High School)',
        stageEn: 'High School',
        branchAr: 'المنهج الأمريكي',
        branchEn: 'American Curriculum'
      },
      {
        code: 'US_GRADE_12',
        titleAr: 'المنهج الأمريكي - الصف الثاني عشر (Grade 12)',
        titleEn: 'American Curriculum — Grade 12 (High School)',
        shortLabelAr: 'Grade 12',
        shortLabelEn: 'Gr 12',
        stageAr: 'المرحلة الثانوية (High School)',
        stageEn: 'High School',
        branchAr: 'المنهج الأمريكي',
        branchEn: 'American Curriculum'
      }
    ]
  },

  // 2. المنهج البريطاني (British Curriculum)
  {
    code: 'BRITISH_CURRICULUM',
    nameAr: 'المنهج البريطاني',
    nameEn: 'British Curriculum',
    iconName: 'graduation-cap',
    mathSymbol: '∫',
    accentColorHex: '#EC4899',
    stages: [
      {
        code: 'PRIMARY_KS1',
        nameAr: 'المرحلة الابتدائية (Primary Key Stage 1)',
        nameEn: 'Primary Key Stage 1',
        badgeColorClass: 'text-amber-500 bg-amber-500/10 border-amber-500/20',
        gradeCodes: ['IGCSE_YEAR_1', 'IGCSE_YEAR_2']
      },
      {
        code: 'PRIMARY_KS2',
        nameAr: 'المرحلة الابتدائية (Primary Key Stage 2)',
        nameEn: 'Primary Key Stage 2',
        badgeColorClass: 'text-orange-500 bg-orange-500/10 border-orange-500/20',
        gradeCodes: ['IGCSE_YEAR_3', 'IGCSE_YEAR_4', 'IGCSE_YEAR_5', 'IGCSE_YEAR_6']
      },
      {
        code: 'SECONDARY_KS3',
        nameAr: 'المرحلة الثانوية الدنيا (Secondary Key Stage 3)',
        nameEn: 'Secondary Key Stage 3',
        badgeColorClass: 'text-purple-500 bg-purple-500/10 border-purple-500/20',
        gradeCodes: ['IGCSE_YEAR_7', 'IGCSE_YEAR_8', 'IGCSE_YEAR_9']
      },
      {
        code: 'KS4_IGCSE',
        nameAr: 'مرحلة IGCSE (Key Stage 4 IGCSE)',
        nameEn: 'Key Stage 4 IGCSE',
        badgeColorClass: 'text-violet-500 bg-violet-500/10 border-violet-500/20',
        gradeCodes: ['IGCSE_YEAR_10', 'IGCSE_YEAR_11', 'IGCSE_OL']
      },
      {
        code: 'SIXTH_FORM_ALEVEL',
        nameAr: 'المرحلة المتقدمة (Sixth Form A-Level)',
        nameEn: 'Sixth Form A-Level',
        badgeColorClass: 'text-fuchsia-500 bg-fuchsia-500/10 border-fuchsia-500/20',
        gradeCodes: ['IGCSE_YEAR_12', 'IGCSE_YEAR_13', 'IGCSE_AS', 'IGCSE_AL']
      }
    ],
    grades: [
      // Primary Key Stage 1
      {
        code: 'IGCSE_YEAR_1',
        titleAr: 'السنة الأولى البريطانية (Primary Key Stage 1 - Year 1)',
        titleEn: 'British Curriculum — Primary Key Stage 1 (Year 1)',
        shortLabelAr: 'Year 1',
        shortLabelEn: 'Yr 1',
        stageAr: 'المرحلة الابتدائية (Primary Key Stage 1)',
        stageEn: 'Primary Key Stage 1',
        branchAr: 'المنهج البريطاني',
        branchEn: 'British Curriculum'
      },
      {
        code: 'IGCSE_YEAR_2',
        titleAr: 'السنة الثانية البريطانية (Primary Key Stage 1 - Year 2)',
        titleEn: 'British Curriculum — Primary Key Stage 1 (Year 2)',
        shortLabelAr: 'Year 2',
        shortLabelEn: 'Yr 2',
        stageAr: 'المرحلة الابتدائية (Primary Key Stage 1)',
        stageEn: 'Primary Key Stage 1',
        branchAr: 'المنهج البريطاني',
        branchEn: 'British Curriculum'
      },
      // Primary Key Stage 2
      {
        code: 'IGCSE_YEAR_3',
        titleAr: 'السنة الثالثة البريطانية (Primary Key Stage 2 - Year 3)',
        titleEn: 'British Curriculum — Primary Key Stage 2 (Year 3)',
        shortLabelAr: 'Year 3',
        shortLabelEn: 'Yr 3',
        stageAr: 'المرحلة الابتدائية (Primary Key Stage 2)',
        stageEn: 'Primary Key Stage 2',
        branchAr: 'المنهج البريطاني',
        branchEn: 'British Curriculum'
      },
      {
        code: 'IGCSE_YEAR_4',
        titleAr: 'السنة الرابعة البريطانية (Primary Key Stage 2 - Year 4)',
        titleEn: 'British Curriculum — Primary Key Stage 2 (Year 4)',
        shortLabelAr: 'Year 4',
        shortLabelEn: 'Yr 4',
        stageAr: 'المرحلة الابتدائية (Primary Key Stage 2)',
        stageEn: 'Primary Key Stage 2',
        branchAr: 'المنهج البريطاني',
        branchEn: 'British Curriculum'
      },
      {
        code: 'IGCSE_YEAR_5',
        titleAr: 'السنة الخامسة البريطانية (Primary Key Stage 2 - Year 5)',
        titleEn: 'British Curriculum — Primary Key Stage 2 (Year 5)',
        shortLabelAr: 'Year 5',
        shortLabelEn: 'Yr 5',
        stageAr: 'المرحلة الابتدائية (Primary Key Stage 2)',
        stageEn: 'Primary Key Stage 2',
        branchAr: 'المنهج البريطاني',
        branchEn: 'British Curriculum'
      },
      {
        code: 'IGCSE_YEAR_6',
        titleAr: 'السنة السادسة البريطانية (Primary Key Stage 2 - Year 6)',
        titleEn: 'British Curriculum — Primary Key Stage 2 (Year 6)',
        shortLabelAr: 'Year 6',
        shortLabelEn: 'Yr 6',
        stageAr: 'المرحلة الابتدائية (Primary Key Stage 2)',
        stageEn: 'Primary Key Stage 2',
        branchAr: 'المنهج البريطاني',
        branchEn: 'British Curriculum'
      },
      // Secondary Key Stage 3
      {
        code: 'IGCSE_YEAR_7',
        titleAr: 'السنة السابعة البريطانية (Secondary Key Stage 3 - Year 7)',
        titleEn: 'British Curriculum — Secondary Key Stage 3 (Year 7)',
        shortLabelAr: 'Year 7',
        shortLabelEn: 'Yr 7',
        stageAr: 'المرحلة الثانوية الدنيا (Secondary Key Stage 3)',
        stageEn: 'Secondary Key Stage 3',
        branchAr: 'المنهج البريطاني',
        branchEn: 'British Curriculum'
      },
      {
        code: 'IGCSE_YEAR_8',
        titleAr: 'السنة الثامنة البريطانية (Secondary Key Stage 3 - Year 8)',
        titleEn: 'British Curriculum — Secondary Key Stage 3 (Year 8)',
        shortLabelAr: 'Year 8',
        shortLabelEn: 'Yr 8',
        stageAr: 'المرحلة الثانوية الدنيا (Secondary Key Stage 3)',
        stageEn: 'Secondary Key Stage 3',
        branchAr: 'المنهج البريطاني',
        branchEn: 'British Curriculum'
      },
      {
        code: 'IGCSE_YEAR_9',
        titleAr: 'السنة التاسعة البريطانية (Secondary Key Stage 3 - Year 9 / Pre-IG)',
        titleEn: 'British Curriculum — Secondary Key Stage 3 (Year 9 / Pre-IGCSE)',
        shortLabelAr: 'Year 9',
        shortLabelEn: 'Yr 9',
        stageAr: 'المرحلة الثانوية الدنيا (Secondary Key Stage 3)',
        stageEn: 'Secondary Key Stage 3',
        branchAr: 'المنهج البريطاني',
        branchEn: 'British Curriculum'
      },
      // Key Stage 4 IGCSE
      {
        code: 'IGCSE_YEAR_10',
        titleAr: 'السنة العاشرة البريطانية (Key Stage 4 IGCSE - Year 10)',
        titleEn: 'British Curriculum — Key Stage 4 IGCSE (Year 10)',
        shortLabelAr: 'Year 10',
        shortLabelEn: 'Yr 10',
        stageAr: 'مرحلة IGCSE (Key Stage 4 IGCSE)',
        stageEn: 'Key Stage 4 IGCSE',
        branchAr: 'المنهج البريطاني',
        branchEn: 'British Curriculum'
      },
      {
        code: 'IGCSE_YEAR_11',
        titleAr: 'السنة الحادية عشرة البريطانية (Key Stage 4 IGCSE - Year 11)',
        titleEn: 'British Curriculum — Key Stage 4 IGCSE (Year 11)',
        shortLabelAr: 'Year 11',
        shortLabelEn: 'Yr 11',
        stageAr: 'مرحلة IGCSE (Key Stage 4 IGCSE)',
        stageEn: 'Key Stage 4 IGCSE',
        branchAr: 'المنهج البريطاني',
        branchEn: 'British Curriculum'
      },
      {
        code: 'IGCSE_OL',
        titleAr: 'مستوى IGCSE Ordinary Level (Key Stage 4 — Year 10-11)',
        titleEn: 'IGCSE O-Level Math (Key Stage 4 — Year 10-11)',
        shortLabelAr: 'IGCSE OL',
        shortLabelEn: 'IG OL',
        stageAr: 'مرحلة IGCSE (Key Stage 4 IGCSE)',
        stageEn: 'Key Stage 4 IGCSE',
        branchAr: 'المنهج البريطاني',
        branchEn: 'British Curriculum'
      },
      // Sixth Form A-Level
      {
        code: 'IGCSE_YEAR_12',
        titleAr: 'السنة الثانية عشرة البريطانية (Sixth Form A-Level - Year 12)',
        titleEn: 'British Curriculum — Sixth Form A-Level (Year 12)',
        shortLabelAr: 'Year 12',
        shortLabelEn: 'Yr 12',
        stageAr: 'المرحلة المتقدمة (Sixth Form A-Level)',
        stageEn: 'Sixth Form A-Level',
        branchAr: 'المنهج البريطاني',
        branchEn: 'British Curriculum'
      },
      {
        code: 'IGCSE_YEAR_13',
        titleAr: 'السنة الثالثة عشرة البريطانية (Sixth Form A-Level - Year 13)',
        titleEn: 'British Curriculum — Sixth Form A-Level (Year 13)',
        shortLabelAr: 'Year 13',
        shortLabelEn: 'Yr 13',
        stageAr: 'المرحلة المتقدمة (Sixth Form A-Level)',
        stageEn: 'Sixth Form A-Level',
        branchAr: 'المنهج البريطاني',
        branchEn: 'British Curriculum'
      },
      {
        code: 'IGCSE_AS',
        titleAr: 'مستوى IGCSE AS-Level (Sixth Form — Year 12)',
        titleEn: 'IGCSE AS-Level Math (Sixth Form — Year 12)',
        shortLabelAr: 'IGCSE AS',
        shortLabelEn: 'IG AS',
        stageAr: 'المرحلة المتقدمة (Sixth Form A-Level)',
        stageEn: 'Sixth Form A-Level',
        branchAr: 'المنهج البريطاني',
        branchEn: 'British Curriculum'
      },
      {
        code: 'IGCSE_AL',
        titleAr: 'مستوى IGCSE A-Level الكامل (Sixth Form — Year 13)',
        titleEn: 'IGCSE Full A-Level Math (Sixth Form — Year 13)',
        shortLabelAr: 'IGCSE AL',
        shortLabelEn: 'IG AL',
        stageAr: 'المرحلة المتقدمة (Sixth Form A-Level)',
        stageEn: 'Sixth Form A-Level',
        branchAr: 'المنهج البريطاني',
        branchEn: 'British Curriculum'
      }
    ]
  }
] as const;

export const CANONICAL_CURRICULUM_TREE: readonly ICurriculumNode[] = [
  // 1. المنهج المصري (الابتدائي، الإعدادي، الثانوي العام 2027، والبكالوريا)
  {
    code: 'EGYPTIAN',
    titleAr: 'المنهج المصري',
    titleEn: 'Egyptian Curriculum',
    subtitleAr: 'من الأساسيات للتميّز',
    subtitleEn: 'From Fundamentals to Thanaweya Amma Excellence',
    taglineAr: 'من الأساسيات للتميّز',
    taglineEn: 'From Fundamentals to Excellence',
    descriptionAr: 'تغطية شاملة ومبسطة لمادة الرياضيات لجميع المراحل من الابتدائي وحتى الثانوية العامة والبكالوريا بأحدث طرق التدريس وحل نماذج الامتحانات الوزارية والتجريبية.',
    descriptionEn: 'Comprehensive and structured mathematics curriculum from Primary 1 through Thanaweya Amma & Baccalaureate with intensive exam workouts.',
    iconName: 'pyramid',
    mathWatermarkSymbol: 'π',
    accentColorHex: '#6D28D9',
    badgeTextAr: 'الأكثر طلباً',
    badgeTextEn: 'Most Popular',
    hasTerms: true,
    terms: CANONICAL_ACADEMIC_TERMS,
    grades: [
      // المرحلة الثانوية — الفرع الأول: الثانوية العامة المصرية 2027
      {
        code: 'SEC_3',
        titleAr: 'الصف الثالث الثانوي (الثانوية العامة - علمي / رياضة / أدبي)',
        titleEn: 'Secondary 3 (Grade 12 — Thanaweya Amma — Science / Math / Literary)',
        shortLabelAr: '٣ ثانوي',
        shortLabelEn: 'Sec 3',
        stageAr: 'المرحلة الثانوية العامة',
        stageEn: 'Secondary Stage (Thanaweya Amma)',
        branchAr: 'الثانوية العامة',
        branchEn: 'Thanaweya Amma',
        tracks: [
          { code: 'SCIENCE', titleAr: 'علمي علوم', titleEn: 'Science' },
          { code: 'MATH', titleAr: 'علمي رياضة', titleEn: 'Math' },
          { code: 'LITERARY', titleAr: 'أدبي', titleEn: 'Literary' }
        ]
      },
      {
        code: 'SEC_2',
        titleAr: 'الصف الثاني الثانوي (علمي / أدبي)',
        titleEn: 'Secondary 2 (Grade 11 — Science / Math / Literary)',
        shortLabelAr: '٢ ثانوي',
        shortLabelEn: 'Sec 2',
        stageAr: 'المرحلة الثانوية العامة',
        stageEn: 'Secondary Stage (Thanaweya Amma)',
        branchAr: 'الثانوية العامة',
        branchEn: 'Thanaweya Amma',
        tracks: [
          { code: 'SCIENCE', titleAr: 'علمي', titleEn: 'Science' },
          { code: 'MATH', titleAr: 'علمي رياضة', titleEn: 'Math' },
          { code: 'LITERARY', titleAr: 'أدبي', titleEn: 'Literary' }
        ]
      },
      {
        code: 'SEC_1',
        titleAr: 'الصف الأول الثانوي',
        titleEn: 'Secondary 1 (Grade 10)',
        shortLabelAr: '١ ثانوي',
        shortLabelEn: 'Sec 1',
        stageAr: 'المرحلة الثانوية العامة',
        stageEn: 'Secondary Stage (Thanaweya Amma)',
        branchAr: 'الثانوية العامة',
        branchEn: 'Thanaweya Amma'
      },

      // المرحلة الثانوية — الفرع الثاني: نظام البكالوريا 2027
      {
        code: 'BACC_12',
        titleAr: 'الصف الثاني عشر - المرحلة الأساسية (البكالوريا)',
        titleEn: 'Grade 12 — Main Stage (Baccalaureate)',
        shortLabelAr: '١٢ بكالوريا',
        shortLabelEn: 'Bacc 12',
        stageAr: 'مرحلة البكالوريا',
        stageEn: 'Baccalaureate Stage',
        branchAr: 'البكالوريا',
        branchEn: 'Baccalaureate',
        tracks: [
          { code: 'MEDICINE_LIFE_SCIENCE', titleAr: 'طب وعلوم الحياة', titleEn: 'Medicine & Life Science' },
          { code: 'ENGINEERING_COMPUTER_SCIENCE', titleAr: 'هندسة وحاسبات', titleEn: 'Engineering & Computer Science' },
          { code: 'BUSINESS', titleAr: 'أعمال وإدارة', titleEn: 'Business' },
          { code: 'ARTS_HUMANITIES', titleAr: 'فنون وإنسانيات', titleEn: 'Arts & Humanities' }
        ]
      },
      {
        code: 'BACC_11',
        titleAr: 'الصف الحادي عشر - المرحلة الأساسية (البكالوريا)',
        titleEn: 'Grade 11 — Main Stage (Baccalaureate)',
        shortLabelAr: '١١ بكالوريا',
        shortLabelEn: 'Bacc 11',
        stageAr: 'مرحلة البكالوريا',
        stageEn: 'Baccalaureate Stage',
        branchAr: 'البكالوريا',
        branchEn: 'Baccalaureate',
        tracks: [
          { code: 'MEDICINE_LIFE_SCIENCE', titleAr: 'طب وعلوم الحياة', titleEn: 'Medicine & Life Science' },
          { code: 'ENGINEERING_COMPUTER_SCIENCE', titleAr: 'هندسة وحاسبات', titleEn: 'Engineering & Computer Science' },
          { code: 'BUSINESS', titleAr: 'أعمال وإدارة', titleEn: 'Business' },
          { code: 'ARTS_HUMANITIES', titleAr: 'فنون وإنسانيات', titleEn: 'Arts & Humanities' }
        ]
      },
      {
        code: 'BACC_10',
        titleAr: 'الصف العاشر - المرحلة التمهيدية (البكالوريا)',
        titleEn: 'Grade 10 — Preparatory Stage (Baccalaureate)',
        shortLabelAr: '١٠ بكالوريا',
        shortLabelEn: 'Bacc 10',
        stageAr: 'مرحلة البكالوريا',
        stageEn: 'Baccalaureate Stage',
        branchAr: 'البكالوريا',
        branchEn: 'Baccalaureate'
      },

      // المرحلة الإعدادية (الصفوف 7 - 9: جبر + هندسة)
      {
        code: 'PREP_3',
        titleAr: 'الصف الثالث الإعدادي (الشهادة الإعدادية - جبر + هندسة)',
        titleEn: 'Prep 3 (Grade 9 — General Certificate — Algebra + Geometry)',
        shortLabelAr: '٣ إعدادي',
        shortLabelEn: 'Prep 3',
        stageAr: 'المرحلة الإعدادية',
        stageEn: 'Preparatory Stage',
        subjectAr: 'جبر + هندسة',
        subjectEn: 'Algebra + Geometry'
      },
      {
        code: 'PREP_2',
        titleAr: 'الصف الثاني الإعدادي (جبر + هندسة)',
        titleEn: 'Prep 2 (Grade 8 — Algebra + Geometry)',
        shortLabelAr: '٢ إعدادي',
        shortLabelEn: 'Prep 2',
        stageAr: 'المرحلة الإعدادية',
        stageEn: 'Preparatory Stage',
        subjectAr: 'جبر + هندسة',
        subjectEn: 'Algebra + Geometry'
      },
      {
        code: 'PREP_1',
        titleAr: 'الصف الأول الإعدادي (جبر + هندسة)',
        titleEn: 'Prep 1 (Grade 7 — Algebra + Geometry)',
        shortLabelAr: '١ إعدادي',
        shortLabelEn: 'Prep 1',
        stageAr: 'المرحلة الإعدادية',
        stageEn: 'Preparatory Stage',
        subjectAr: 'جبر + هندسة',
        subjectEn: 'Algebra + Geometry'
      },

      // المرحلة الابتدائية (الصفوف 1 - 6)
      {
        code: 'PRI_6',
        titleAr: 'الصف السادس الابتدائي',
        titleEn: 'Primary 6 (Grade 6)',
        shortLabelAr: '٦ ابتدائي',
        shortLabelEn: 'Pri 6',
        stageAr: 'المرحلة الابتدائية',
        stageEn: 'Primary Stage'
      },
      {
        code: 'PRI_5',
        titleAr: 'الصف الخامس الابتدائي',
        titleEn: 'Primary 5 (Grade 5)',
        shortLabelAr: '٥ ابتدائي',
        shortLabelEn: 'Pri 5',
        stageAr: 'المرحلة الابتدائية',
        stageEn: 'Primary Stage'
      },
      {
        code: 'PRI_4',
        titleAr: 'الصف الرابع الابتدائي',
        titleEn: 'Primary 4 (Grade 4)',
        shortLabelAr: '٤ ابتدائي',
        shortLabelEn: 'Pri 4',
        stageAr: 'المرحلة الابتدائية',
        stageEn: 'Primary Stage'
      },
      {
        code: 'PRI_3',
        titleAr: 'الصف الثالث الابتدائي',
        titleEn: 'Primary 3 (Grade 3)',
        shortLabelAr: '٣ ابتدائي',
        shortLabelEn: 'Pri 3',
        stageAr: 'المرحلة الابتدائية',
        stageEn: 'Primary Stage'
      },
      {
        code: 'PRI_2',
        titleAr: 'الصف الثاني الابتدائي',
        titleEn: 'Primary 2 (Grade 2)',
        shortLabelAr: '٢ ابتدائي',
        shortLabelEn: 'Pri 2',
        stageAr: 'المرحلة الابتدائية',
        stageEn: 'Primary Stage'
      },
      {
        code: 'PRI_1',
        titleAr: 'الصف الأول الابتدائي',
        titleEn: 'Primary 1 (Grade 1)',
        shortLabelAr: '١ ابتدائي',
        shortLabelEn: 'Pri 1',
        stageAr: 'المرحلة الابتدائية',
        stageEn: 'Primary Stage'
      }
    ]
  },

  // 2. المنهج الخليجي (السعودية، قطر، الإمارات، الكويت — مع تطبيق الترمين الدراسيين)
  {
    code: 'GULF',
    titleAr: 'المنهج الخليجي',
    titleEn: 'Gulf Curriculum',
    subtitleAr: 'شرح واضح وتدريب مستمر',
    subtitleEn: 'Clear Explanations & Continuous Practice',
    taglineAr: 'شرح واضح وتدريب مستمر',
    taglineEn: 'Clear Explanation & Continuous Practice',
    descriptionAr: 'منهج مخصص لطلاب دول الخليج العربي (السعودية، الإمارات، الكويت، قطر) متوافق مع المعايير الوزارية والتقسيمات الدراسية المعتمدة من الابتدائي حتى الثانوي.',
    descriptionEn: 'Custom curriculum tailored to Saudi, Qatari, Emirati, and Kuwaiti ministerial standards from Grade 1 through Grade 12 with continuous assessments.',
    iconName: 'landmark',
    mathWatermarkSymbol: 'Σ',
    accentColorHex: '#0891B2',
    badgeTextAr: 'معتمد خليجياً',
    badgeTextEn: 'GCC Accredited',
    hasTerms: true,
    terms: CANONICAL_ACADEMIC_TERMS,
    grades: [
      {
        code: 'GRADE_12',
        titleAr: 'الصف الثاني عشر (توجيهي / ثالث ثانوي)',
        titleEn: 'Grade 12 (Senior / Thanaweya / Cycle 3)',
        shortLabelAr: 'صف ١٢',
        shortLabelEn: 'Gr 12',
        stageAr: 'المرحلة الثانوية',
        stageEn: 'Secondary Stage'
      },
      {
        code: 'GRADE_11',
        titleAr: 'الصف الحادي عشر (ثاني ثانوي)',
        titleEn: 'Grade 11 (Secondary 2 / Cycle 3)',
        shortLabelAr: 'صف ١١',
        shortLabelEn: 'Gr 11',
        stageAr: 'المرحلة الثانوية',
        stageEn: 'Secondary Stage'
      },
      {
        code: 'GRADE_10',
        titleAr: 'الصف العاشر (أول ثانوي)',
        titleEn: 'Grade 10 (Secondary 1 / Cycle 3)',
        shortLabelAr: 'صف ١٠',
        shortLabelEn: 'Gr 10',
        stageAr: 'المرحلة الثانوية',
        stageEn: 'Secondary Stage'
      },
      {
        code: 'GRADE_9',
        titleAr: 'الصف التاسع',
        titleEn: 'Grade 9 (Intermediate / Prep / Cycle 3)',
        shortLabelAr: 'صف ٩',
        shortLabelEn: 'Gr 9',
        stageAr: 'المرحلة المتوسطة / الإعدادية',
        stageEn: 'Intermediate / Preparatory'
      },
      {
        code: 'GRADE_8',
        titleAr: 'الصف الثامن',
        titleEn: 'Grade 8 (Intermediate / Prep / Cycle 2)',
        shortLabelAr: 'صف ٨',
        shortLabelEn: 'Gr 8',
        stageAr: 'المتوسطة (السعودية، الكويت) • الإعدادية (قطر) • الحلقة 2 (الإمارات)',
        stageEn: 'Intermediate / Preparatory'
      },
      {
        code: 'GRADE_7',
        titleAr: 'الصف السابع',
        titleEn: 'Grade 7 (Intermediate / Prep / Cycle 2)',
        shortLabelAr: 'صف ٧',
        shortLabelEn: 'Gr 7',
        stageAr: 'المتوسطة (السعودية، الكويت) • الإعدادية (قطر) • الحلقة 2 (الإمارات)',
        stageEn: 'Intermediate / Preparatory'
      },
      {
        code: 'GRADE_6',
        titleAr: 'الصف السادس',
        titleEn: 'Grade 6 (Primary / Intermediate / Cycle 2)',
        shortLabelAr: 'صف ٦',
        shortLabelEn: 'Gr 6',
        stageAr: 'الابتدائية (السعودية، قطر) • المتوسطة (الكويت) • الحلقة 2 (الإمارات)',
        stageEn: 'Primary (KSA, Qatar) • Intermediate (Kuwait) • Cycle 2 (UAE)'
      },
      {
        code: 'GRADE_5',
        titleAr: 'الصف الخامس الابتدائي',
        titleEn: 'Grade 5 (Primary / Cycle 2)',
        shortLabelAr: 'صف ٥',
        shortLabelEn: 'Gr 5',
        stageAr: 'المرحلة الابتدائية',
        stageEn: 'Primary Stage'
      },
      {
        code: 'GRADE_4',
        titleAr: 'الصف الرابع الابتدائي',
        titleEn: 'Grade 4 (Primary / Cycle 1)',
        shortLabelAr: 'صف ٤',
        shortLabelEn: 'Gr 4',
        stageAr: 'المرحلة الابتدائية',
        stageEn: 'Primary Stage'
      },
      {
        code: 'GRADE_3',
        titleAr: 'الصف الثالث الابتدائي',
        titleEn: 'Grade 3 (Primary / Cycle 1)',
        shortLabelAr: 'صف ٣',
        shortLabelEn: 'Gr 3',
        stageAr: 'المرحلة الابتدائية',
        stageEn: 'Primary Stage'
      },
      {
        code: 'GRADE_2',
        titleAr: 'الصف الثاني الابتدائي',
        titleEn: 'Grade 2 (Primary / Cycle 1)',
        shortLabelAr: 'صف ٢',
        shortLabelEn: 'Gr 2',
        stageAr: 'المرحلة الابتدائية',
        stageEn: 'Primary Stage'
      },
      {
        code: 'GRADE_1',
        titleAr: 'الصف الأول الابتدائي',
        titleEn: 'Grade 1 (Primary / Cycle 1)',
        shortLabelAr: 'صف ١',
        shortLabelEn: 'Gr 1',
        stageAr: 'المرحلة الابتدائية',
        stageEn: 'Primary Stage'
      }
    ]
  },

  // 3. المناهج الدولية (المنهج الأمريكي Gr 1-12 والمنهج البريطاني KS1-KS4 & A-Level — بدون ترم أول وثاني)
  {
    code: 'INTERNATIONAL',
    titleAr: 'المناهج الدولية',
    titleEn: 'International Curriculum',
    subtitleAr: 'American & British Curriculum',
    subtitleEn: 'American & British Curriculum',
    taglineAr: 'رياضيات بمعايير عالمية',
    taglineEn: 'World-Class Global Standards',
    descriptionAr: 'برنامج دولي شامل يغطي المنهج الأمريكي (Grades 1-12) ومناهج كامبريدج وإديكسل البريطانية (KS1-KS4 IGCSE & Sixth Form A-Level) بنظام سنوي مستمر دون تقسيم ترم أول وثان.',
    descriptionEn: 'Comprehensive international program covering the American Curriculum (Grades 1-12) and British Curriculum (Cambridge & Edexcel IGCSE & A-Level) on a continuous yearly cycle without terms.',
    iconName: 'globe',
    mathWatermarkSymbol: '∞',
    accentColorHex: '#9333EA',
    badgeTextAr: 'معايير كامبريدج وإديكسل والمنهج الأمريكي',
    badgeTextEn: 'Cambridge & Edexcel & US Curriculum',
    hasTerms: false,
    terms: [],
    grades: [
      ...INTERNATIONAL_DIVISIONS_DATA[0].grades,
      ...INTERNATIONAL_DIVISIONS_DATA[1].grades
    ]
  },

  // 4. الدبلومة الأمريكية (امتحانات القبول الجامعي الخمسة: SAT • EST 1 • EST 2 • ACT 1 • ACT 2 — بدون ترم أول وثاني)
  {
    code: 'AMERICAN',
    titleAr: 'الدبلومة الأمريكية (SAT • EST • ACT)',
    titleEn: 'American Diploma (SAT • EST • ACT)',
    subtitleAr: 'امتحانات القبول الجامعي المؤهلة للجامعات',
    subtitleEn: 'Standardized University Entrance Exams',
    taglineAr: 'SAT • EST • ACT',
    taglineEn: 'SAT • EST • ACT',
    descriptionAr: 'برنامج تحضيري مكثف لاختبارات الدبلومة الأمريكية المعتمدة للقبول الجامعي (SAT • EST 1 • EST 2 • ACT 1 • ACT 2) مع احتراف الآلة الحاسبة البيانية Desmos ونماذج المحاكاة الرسمية دون تقسيم ترم أول وثان.',
    descriptionEn: 'Intensive standardized exam preparation for American Diploma entrance exams (SAT, EST 1, EST 2, ACT 1, ACT 2) with Desmos mastery and official practice tests without term divisions.',
    iconName: 'graduation-cap',
    mathWatermarkSymbol: '✦',
    accentColorHex: '#00B4D8',
    badgeTextAr: 'سكور 800 في الماث',
    badgeTextEn: 'Target 800 Math Score',
    hasTerms: false,
    terms: [],
    grades: [
      {
        code: 'SAT',
        titleAr: 'اختبار SAT (Digital SAT Math)',
        titleEn: 'Digital SAT Math Exam',
        shortLabelAr: 'SAT',
        shortLabelEn: 'SAT',
        stageAr: 'امتحانات القبول بالدبلومة الأمريكية',
        stageEn: 'American Diploma (Entrance Exams)'
      },
      {
        code: 'EST_1',
        titleAr: 'اختبار EST 1 (Egyptian Scholastic Test I)',
        titleEn: 'EST 1 Math (Literacy I Math)',
        shortLabelAr: 'EST 1',
        shortLabelEn: 'EST 1',
        stageAr: 'امتحانات القبول بالدبلومة الأمريكية',
        stageEn: 'American Diploma (Entrance Exams)'
      },
      {
        code: 'EST_2',
        titleAr: 'اختبار EST 2 (Egyptian Scholastic Test II)',
        titleEn: 'EST 2 Math (Advanced Mathematics)',
        shortLabelAr: 'EST 2',
        shortLabelEn: 'EST 2',
        stageAr: 'امتحانات القبول بالدبلومة الأمريكية',
        stageEn: 'American Diploma (Entrance Exams)'
      },
      {
        code: 'ACT_1',
        titleAr: 'اختبار ACT 1 (American College Testing I)',
        titleEn: 'ACT 1 Math (60 Questions Drills)',
        shortLabelAr: 'ACT 1',
        shortLabelEn: 'ACT 1',
        stageAr: 'امتحانات القبول بالدبلومة الأمريكية',
        stageEn: 'American Diploma (Entrance Exams)'
      },
      {
        code: 'ACT_2',
        titleAr: 'اختبار ACT 2 (American College Testing II)',
        titleEn: 'ACT 2 Math (Advanced Trigonometry & Functions)',
        shortLabelAr: 'ACT 2',
        shortLabelEn: 'ACT 2',
        stageAr: 'امتحانات القبول بالدبلومة الأمريكية',
        stageEn: 'American Diploma (Entrance Exams)'
      }
    ]
  }
] as const;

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

export interface IStageGroupedGrades<T = IGradeLevelMeta> {
  readonly stageLabel: string;
  readonly grades: readonly T[];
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
