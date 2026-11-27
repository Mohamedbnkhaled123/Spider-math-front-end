import type { IGradeLevelMeta, IInternationalDivisionData } from './curriculum-tree.types';

function intlGrade(
  code: string,
  titleAr: string,
  titleEn: string,
  shortLabelAr: string,
  shortLabelEn: string,
  stageAr: string,
  stageEn: string,
  branchAr: string,
  branchEn: string
): IGradeLevelMeta {
  return { code, titleAr, titleEn, shortLabelAr, shortLabelEn, stageAr, stageEn, branchAr, branchEn };
}

const US_AR = 'المنهج الأمريكي';
const US_EN = 'American Curriculum';
const UK_AR = 'المنهج البريطاني';
const UK_EN = 'British Curriculum';

export const INTERNATIONAL_DIVISIONS_DATA: readonly IInternationalDivisionData[] = [
  // 1. المنهج الأمريكي (American Curriculum)
  {
    code: 'AMERICAN_CURRICULUM',
    nameAr: US_AR,
    nameEn: US_EN,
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
      intlGrade('US_GRADE_1', 'المنهج الأمريكي - الصف الأول (Grade 1)', 'American Curriculum — Grade 1 (Elementary)', 'Grade 1', 'Gr 1', 'المرحلة الابتدائية (Elementary School)', 'Elementary School', US_AR, US_EN),
      intlGrade('US_GRADE_2', 'المنهج الأمريكي - الصف الثاني (Grade 2)', 'American Curriculum — Grade 2 (Elementary)', 'Grade 2', 'Gr 2', 'المرحلة الابتدائية (Elementary School)', 'Elementary School', US_AR, US_EN),
      intlGrade('US_GRADE_3', 'المنهج الأمريكي - الصف الثالث (Grade 3)', 'American Curriculum — Grade 3 (Elementary)', 'Grade 3', 'Gr 3', 'المرحلة الابتدائية (Elementary School)', 'Elementary School', US_AR, US_EN),
      intlGrade('US_GRADE_4', 'المنهج الأمريكي - الصف الرابع (Grade 4)', 'American Curriculum — Grade 4 (Elementary)', 'Grade 4', 'Gr 4', 'المرحلة الابتدائية (Elementary School)', 'Elementary School', US_AR, US_EN),
      intlGrade('US_GRADE_5', 'المنهج الأمريكي - الصف الخامس (Grade 5)', 'American Curriculum — Grade 5 (Elementary)', 'Grade 5', 'Gr 5', 'المرحلة الابتدائية (Elementary School)', 'Elementary School', US_AR, US_EN),
      // Middle School
      intlGrade('US_GRADE_6', 'المنهج الأمريكي - الصف السادس (Grade 6)', 'American Curriculum — Grade 6 (Middle School)', 'Grade 6', 'Gr 6', 'المرحلة المتوسطة (Middle School)', 'Middle School', US_AR, US_EN),
      intlGrade('US_GRADE_7', 'المنهج الأمريكي - الصف السابع (Grade 7)', 'American Curriculum — Grade 7 (Middle School)', 'Grade 7', 'Gr 7', 'المرحلة المتوسطة (Middle School)', 'Middle School', US_AR, US_EN),
      intlGrade('US_GRADE_8', 'المنهج الأمريكي - الصف الثامن (Grade 8)', 'American Curriculum — Grade 8 (Middle School)', 'Grade 8', 'Gr 8', 'المرحلة المتوسطة (Middle School)', 'Middle School', US_AR, US_EN),
      // High School
      intlGrade('US_GRADE_9', 'المنهج الأمريكي - الصف التاسع (Grade 9)', 'American Curriculum — Grade 9 (High School)', 'Grade 9', 'Gr 9', 'المرحلة الثانوية (High School)', 'High School', US_AR, US_EN),
      intlGrade('US_GRADE_10', 'المنهج الأمريكي - الصف العاشر (Grade 10)', 'American Curriculum — Grade 10 (High School)', 'Grade 10', 'Gr 10', 'المرحلة الثانوية (High School)', 'High School', US_AR, US_EN),
      intlGrade('US_GRADE_11', 'المنهج الأمريكي - الصف الحادي عشر (Grade 11)', 'American Curriculum — Grade 11 (High School)', 'Grade 11', 'Gr 11', 'المرحلة الثانوية (High School)', 'High School', US_AR, US_EN),
      intlGrade('US_GRADE_12', 'المنهج الأمريكي - الصف الثاني عشر (Grade 12)', 'American Curriculum — Grade 12 (High School)', 'Grade 12', 'Gr 12', 'المرحلة الثانوية (High School)', 'High School', US_AR, US_EN)
    ]
  },

  // 2. المنهج البريطاني (British Curriculum)
  {
    code: 'BRITISH_CURRICULUM',
    nameAr: UK_AR,
    nameEn: UK_EN,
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
      intlGrade('IGCSE_YEAR_1', 'السنة الأولى البريطانية (Primary Key Stage 1 - Year 1)', 'British Curriculum — Primary Key Stage 1 (Year 1)', 'Year 1', 'Yr 1', 'المرحلة الابتدائية (Primary Key Stage 1)', 'Primary Key Stage 1', UK_AR, UK_EN),
      intlGrade('IGCSE_YEAR_2', 'السنة الثانية البريطانية (Primary Key Stage 1 - Year 2)', 'British Curriculum — Primary Key Stage 1 (Year 2)', 'Year 2', 'Yr 2', 'المرحلة الابتدائية (Primary Key Stage 1)', 'Primary Key Stage 1', UK_AR, UK_EN),
      // Primary Key Stage 2
      intlGrade('IGCSE_YEAR_3', 'السنة الثالثة البريطانية (Primary Key Stage 2 - Year 3)', 'British Curriculum — Primary Key Stage 2 (Year 3)', 'Year 3', 'Yr 3', 'المرحلة الابتدائية (Primary Key Stage 2)', 'Primary Key Stage 2', UK_AR, UK_EN),
      intlGrade('IGCSE_YEAR_4', 'السنة الرابعة البريطانية (Primary Key Stage 2 - Year 4)', 'British Curriculum — Primary Key Stage 2 (Year 4)', 'Year 4', 'Yr 4', 'المرحلة الابتدائية (Primary Key Stage 2)', 'Primary Key Stage 2', UK_AR, UK_EN),
      intlGrade('IGCSE_YEAR_5', 'السنة الخامسة البريطانية (Primary Key Stage 2 - Year 5)', 'British Curriculum — Primary Key Stage 2 (Year 5)', 'Year 5', 'Yr 5', 'المرحلة الابتدائية (Primary Key Stage 2)', 'Primary Key Stage 2', UK_AR, UK_EN),
      intlGrade('IGCSE_YEAR_6', 'السنة السادسة البريطانية (Primary Key Stage 2 - Year 6)', 'British Curriculum — Primary Key Stage 2 (Year 6)', 'Year 6', 'Yr 6', 'المرحلة الابتدائية (Primary Key Stage 2)', 'Primary Key Stage 2', UK_AR, UK_EN),
      // Secondary Key Stage 3
      intlGrade('IGCSE_YEAR_7', 'السنة السابعة البريطانية (Secondary Key Stage 3 - Year 7)', 'British Curriculum — Secondary Key Stage 3 (Year 7)', 'Year 7', 'Yr 7', 'المرحلة الثانوية الدنيا (Secondary Key Stage 3)', 'Secondary Key Stage 3', UK_AR, UK_EN),
      intlGrade('IGCSE_YEAR_8', 'السنة الثامنة البريطانية (Secondary Key Stage 3 - Year 8)', 'British Curriculum — Secondary Key Stage 3 (Year 8)', 'Year 8', 'Yr 8', 'المرحلة الثانوية الدنيا (Secondary Key Stage 3)', 'Secondary Key Stage 3', UK_AR, UK_EN),
      intlGrade('IGCSE_YEAR_9', 'السنة التاسعة البريطانية (Secondary Key Stage 3 - Year 9 / Pre-IG)', 'British Curriculum — Secondary Key Stage 3 (Year 9 / Pre-IGCSE)', 'Year 9', 'Yr 9', 'المرحلة الثانوية الدنيا (Secondary Key Stage 3)', 'Secondary Key Stage 3', UK_AR, UK_EN),
      // Key Stage 4 IGCSE
      intlGrade('IGCSE_YEAR_10', 'السنة العاشرة البريطانية (Key Stage 4 IGCSE - Year 10)', 'British Curriculum — Key Stage 4 IGCSE (Year 10)', 'Year 10', 'Yr 10', 'مرحلة IGCSE (Key Stage 4 IGCSE)', 'Key Stage 4 IGCSE', UK_AR, UK_EN),
      intlGrade('IGCSE_YEAR_11', 'السنة الحادية عشرة البريطانية (Key Stage 4 IGCSE - Year 11)', 'British Curriculum — Key Stage 4 IGCSE (Year 11)', 'Year 11', 'Yr 11', 'مرحلة IGCSE (Key Stage 4 IGCSE)', 'Key Stage 4 IGCSE', UK_AR, UK_EN),
      intlGrade('IGCSE_OL', 'مستوى IGCSE Ordinary Level (Key Stage 4 — Year 10-11)', 'IGCSE O-Level Math (Key Stage 4 — Year 10-11)', 'IGCSE OL', 'IG OL', 'مرحلة IGCSE (Key Stage 4 IGCSE)', 'Key Stage 4 IGCSE', UK_AR, UK_EN),
      // Sixth Form A-Level
      intlGrade('IGCSE_YEAR_12', 'السنة الثانية عشرة البريطانية (Sixth Form A-Level - Year 12)', 'British Curriculum — Sixth Form A-Level (Year 12)', 'Year 12', 'Yr 12', 'المرحلة المتقدمة (Sixth Form A-Level)', 'Sixth Form A-Level', UK_AR, UK_EN),
      intlGrade('IGCSE_YEAR_13', 'السنة الثالثة عشرة البريطانية (Sixth Form A-Level - Year 13)', 'British Curriculum — Sixth Form A-Level (Year 13)', 'Year 13', 'Yr 13', 'المرحلة المتقدمة (Sixth Form A-Level)', 'Sixth Form A-Level', UK_AR, UK_EN),
      intlGrade('IGCSE_AS', 'مستوى IGCSE AS-Level (Sixth Form — Year 12)', 'IGCSE AS-Level Math (Sixth Form — Year 12)', 'IGCSE AS', 'IG AS', 'المرحلة المتقدمة (Sixth Form A-Level)', 'Sixth Form A-Level', UK_AR, UK_EN),
      intlGrade('IGCSE_AL', 'مستوى IGCSE A-Level الكامل (Sixth Form — Year 13)', 'IGCSE Full A-Level Math (Sixth Form — Year 13)', 'IGCSE AL', 'IG AL', 'المرحلة المتقدمة (Sixth Form A-Level)', 'Sixth Form A-Level', UK_AR, UK_EN)
    ]
  }
] as const;
