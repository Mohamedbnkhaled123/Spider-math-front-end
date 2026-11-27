import type { IGradeLevelMeta, IGulfCountryData } from './curriculum-tree.types';

function gulfGrade(
  code: string,
  titleAr: string,
  titleEn: string,
  shortLabelAr: string,
  shortLabelEn: string,
  stageAr: string,
  stageEn: string
): IGradeLevelMeta {
  return { code, titleAr, titleEn, shortLabelAr, shortLabelEn, stageAr, stageEn };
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
      gulfGrade('GRADE_12', 'الصف الثالث الثانوي (السعودية)', 'Grade 12 (3rd Secondary — KSA)', '٣ ثانوي', 'Sec 3', 'المرحلة الثانوية', 'Secondary Stage'),
      gulfGrade('GRADE_11', 'الصف الثاني الثانوي (السعودية)', 'Grade 11 (2nd Secondary — KSA)', '٢ ثانوي', 'Sec 2', 'المرحلة الثانوية', 'Secondary Stage'),
      gulfGrade('GRADE_10', 'الصف الأول الثانوي (السعودية)', 'Grade 10 (1st Secondary — KSA)', '١ ثانوي', 'Sec 1', 'المرحلة الثانوية', 'Secondary Stage'),
      gulfGrade('GRADE_9', 'الصف الثالث المتوسط (السعودية)', 'Grade 9 (3rd Intermediate — KSA)', '٣ متوسط', 'Inter 3', 'المرحلة المتوسطة', 'Intermediate Stage'),
      gulfGrade('GRADE_8', 'الصف الثاني المتوسط (السعودية)', 'Grade 8 (2nd Intermediate — KSA)', '٢ متوسط', 'Inter 2', 'المرحلة المتوسطة', 'Intermediate Stage'),
      gulfGrade('GRADE_7', 'الصف الأول المتوسط (السعودية)', 'Grade 7 (1st Intermediate — KSA)', '١ متوسط', 'Inter 1', 'المرحلة المتوسطة', 'Intermediate Stage'),
      gulfGrade('GRADE_6', 'الصف السادس الابتدائي (السعودية)', 'Grade 6 (Primary — KSA)', '٦ ابتدائي', 'Pri 6', 'المرحلة الابتدائية', 'Primary Stage'),
      gulfGrade('GRADE_5', 'الصف الخامس الابتدائي (السعودية)', 'Grade 5 (Primary — KSA)', '٥ ابتدائي', 'Pri 5', 'المرحلة الابتدائية', 'Primary Stage'),
      gulfGrade('GRADE_4', 'الصف الرابع الابتدائي (السعودية)', 'Grade 4 (Primary — KSA)', '٤ ابتدائي', 'Pri 4', 'المرحلة الابتدائية', 'Primary Stage'),
      gulfGrade('GRADE_3', 'الصف الثالث الابتدائي (السعودية)', 'Grade 3 (Primary — KSA)', '٣ ابتدائي', 'Pri 3', 'المرحلة الابتدائية', 'Primary Stage'),
      gulfGrade('GRADE_2', 'الصف الثاني الابتدائي (السعودية)', 'Grade 2 (Primary — KSA)', '٢ ابتدائي', 'Pri 2', 'المرحلة الابتدائية', 'Primary Stage'),
      gulfGrade('GRADE_1', 'الصف الأول الابتدائي (السعودية)', 'Grade 1 (Primary — KSA)', '١ ابتدائي', 'Pri 1', 'المرحلة الابتدائية', 'Primary Stage')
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
      gulfGrade('GRADE_12', 'الصف الثاني عشر الثانوي (قطر)', 'Grade 12 (Secondary — Qatar)', '١٢ ثانوي', 'Sec 12', 'المرحلة الثانوية', 'Secondary Stage'),
      gulfGrade('GRADE_11', 'الصف الحادي عشر الثانوي (قطر)', 'Grade 11 (Secondary — Qatar)', '١١ ثانوي', 'Sec 11', 'المرحلة الثانوية', 'Secondary Stage'),
      gulfGrade('GRADE_10', 'الصف العاشر الثانوي (قطر)', 'Grade 10 (Secondary — Qatar)', '١٠ ثانوي', 'Sec 10', 'المرحلة الثانوية', 'Secondary Stage'),
      gulfGrade('GRADE_9', 'الصف التاسع - الثالث الإعدادي (قطر)', 'Grade 9 (3rd Preparatory — Qatar)', '٣ إعدادي', 'Prep 3', 'المرحلة الإعدادية', 'Preparatory Stage'),
      gulfGrade('GRADE_8', 'الصف الثامن - الثاني الإعدادي (قطر)', 'Grade 8 (2nd Preparatory — Qatar)', '٢ إعدادي', 'Prep 2', 'المرحلة الإعدادية', 'Preparatory Stage'),
      gulfGrade('GRADE_7', 'الصف السابع - الأول الإعدادي (قطر)', 'Grade 7 (1st Preparatory — Qatar)', '١ إعدادي', 'Prep 1', 'المرحلة الإعدادية', 'Preparatory Stage'),
      gulfGrade('GRADE_6', 'الصف السادس الابتدائي (قطر)', 'Grade 6 (Primary — Qatar)', '٦ ابتدائي', 'Pri 6', 'المرحلة الابتدائية', 'Primary Stage'),
      gulfGrade('GRADE_5', 'الصف الخامس الابتدائي (قطر)', 'Grade 5 (Primary — Qatar)', '٥ ابتدائي', 'Pri 5', 'المرحلة الابتدائية', 'Primary Stage'),
      gulfGrade('GRADE_4', 'الصف الرابع الابتدائي (قطر)', 'Grade 4 (Primary — Qatar)', '٤ ابتدائي', 'Pri 4', 'المرحلة الابتدائية', 'Primary Stage'),
      gulfGrade('GRADE_3', 'الصف الثالث الابتدائي (قطر)', 'Grade 3 (Primary — Qatar)', '٣ ابتدائي', 'Pri 3', 'المرحلة الابتدائية', 'Primary Stage'),
      gulfGrade('GRADE_2', 'الصف الثاني الابتدائي (قطر)', 'Grade 2 (Primary — Qatar)', '٢ ابتدائي', 'Pri 2', 'المرحلة الابتدائية', 'Primary Stage'),
      gulfGrade('GRADE_1', 'الصف الأول الابتدائي (قطر)', 'Grade 1 (Primary — Qatar)', '١ ابتدائي', 'Pri 1', 'المرحلة الابتدائية', 'Primary Stage')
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
      gulfGrade('GRADE_12', 'الصف الثاني عشر - الحلقة 3 (الإمارات)', 'Grade 12 (Cycle 3 — UAE)', 'صف ١٢', 'Gr 12', 'الحلقة الثالثة', 'Cycle 3'),
      gulfGrade('GRADE_11', 'الصف الحادي عشر - الحلقة 3 (الإمارات)', 'Grade 11 (Cycle 3 — UAE)', 'صف ١١', 'Gr 11', 'الحلقة الثالثة', 'Cycle 3'),
      gulfGrade('GRADE_10', 'الصف العاشر - الحلقة 3 (الإمارات)', 'Grade 10 (Cycle 3 — UAE)', 'صف ١٠', 'Gr 10', 'الحلقة الثالثة', 'Cycle 3'),
      gulfGrade('GRADE_9', 'الصف التاسع - الحلقة 3 (الإمارات)', 'Grade 9 (Cycle 3 — UAE)', 'صف ٩', 'Gr 9', 'الحلقة الثالثة', 'Cycle 3'),
      gulfGrade('GRADE_8', 'الصف الثامن - الحلقة 2 (الإمارات)', 'Grade 8 (Cycle 2 — UAE)', 'صف ٨', 'Gr 8', 'الحلقة الثانية', 'Cycle 2'),
      gulfGrade('GRADE_7', 'الصف السابع - الحلقة 2 (الإمارات)', 'Grade 7 (Cycle 2 — UAE)', 'صف ٧', 'Gr 7', 'الحلقة الثانية', 'Cycle 2'),
      gulfGrade('GRADE_6', 'الصف السادس - الحلقة 2 (الإمارات)', 'Grade 6 (Cycle 2 — UAE)', 'صف ٦', 'Gr 6', 'الحلقة الثانية', 'Cycle 2'),
      gulfGrade('GRADE_5', 'الصف الخامس - الحلقة 2 (الإمارات)', 'Grade 5 (Cycle 2 — UAE)', 'صف ٥', 'Gr 5', 'الحلقة الثانية', 'Cycle 2'),
      gulfGrade('GRADE_4', 'الصف الرابع - الحلقة 1 (الإمارات)', 'Grade 4 (Cycle 1 — UAE)', 'صف ٤', 'Gr 4', 'الحلقة الأولى', 'Cycle 1'),
      gulfGrade('GRADE_3', 'الصف الثالث - الحلقة 1 (الإمارات)', 'Grade 3 (Cycle 1 — UAE)', 'صف ٣', 'Gr 3', 'الحلقة الأولى', 'Cycle 1'),
      gulfGrade('GRADE_2', 'الصف الثاني - الحلقة 1 (الإمارات)', 'Grade 2 (Cycle 1 — UAE)', 'صف ٢', 'Gr 2', 'الحلقة الأولى', 'Cycle 1'),
      gulfGrade('GRADE_1', 'الصف الأول - الحلقة 1 (الإمارات)', 'Grade 1 (Cycle 1 — UAE)', 'صف ١', 'Gr 1', 'الحلقة الأولى', 'Cycle 1')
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
      gulfGrade('GRADE_12', 'الصف الثاني عشر الثانوي (الكويت)', 'Grade 12 (Secondary — Kuwait)', '١٢ ثانوي', 'Sec 12', 'المرحلة الثانوية', 'Secondary Stage'),
      gulfGrade('GRADE_11', 'الصف الحادي عشر الثانوي (الكويت)', 'Grade 11 (Secondary — Kuwait)', '١١ ثانوي', 'Sec 11', 'المرحلة الثانوية', 'Secondary Stage'),
      gulfGrade('GRADE_10', 'الصف العاشر الثانوي (الكويت)', 'Grade 10 (Secondary — Kuwait)', '١٠ ثانوي', 'Sec 10', 'المرحلة الثانوية', 'Secondary Stage'),
      gulfGrade('GRADE_9', 'الصف التاسع المتوسط (الكويت)', 'Grade 9 (Intermediate — Kuwait)', '٩ متوسط', 'Inter 9', 'المرحلة المتوسطة', 'Intermediate Stage'),
      gulfGrade('GRADE_8', 'الصف الثامن المتوسط (الكويت)', 'Grade 8 (Intermediate — Kuwait)', '٨ متوسط', 'Inter 8', 'المرحلة المتوسطة', 'Intermediate Stage'),
      gulfGrade('GRADE_7', 'الصف السابع المتوسط (الكويت)', 'Grade 7 (Intermediate — Kuwait)', '٧ متوسط', 'Inter 7', 'المرحلة المتوسطة', 'Intermediate Stage'),
      gulfGrade('GRADE_6', 'الصف السادس المتوسط (الكويت)', 'Grade 6 (Intermediate — Kuwait)', '٦ متوسط', 'Inter 6', 'المرحلة المتوسطة', 'Intermediate Stage'),
      gulfGrade('GRADE_5', 'الصف الخامس الابتدائي (الكويت)', 'Grade 5 (Primary — Kuwait)', '٥ ابتدائي', 'Pri 5', 'المرحلة الابتدائية', 'Primary Stage'),
      gulfGrade('GRADE_4', 'الصف الرابع الابتدائي (الكويت)', 'Grade 4 (Primary — Kuwait)', '٤ ابتدائي', 'Pri 4', 'المرحلة الابتدائية', 'Primary Stage'),
      gulfGrade('GRADE_3', 'الصف الثالث الابتدائي (الكويت)', 'Grade 3 (Primary — Kuwait)', '٣ ابتدائي', 'Pri 3', 'المرحلة الابتدائية', 'Primary Stage'),
      gulfGrade('GRADE_2', 'الصف الثاني الابتدائي (الكويت)', 'Grade 2 (Primary — Kuwait)', '٢ ابتدائي', 'Pri 2', 'المرحلة الابتدائية', 'Primary Stage'),
      gulfGrade('GRADE_1', 'الصف الأول الابتدائي (الكويت)', 'Grade 1 (Primary — Kuwait)', '١ ابتدائي', 'Pri 1', 'المرحلة الابتدائية', 'Primary Stage')
    ]
  }
] as const;
