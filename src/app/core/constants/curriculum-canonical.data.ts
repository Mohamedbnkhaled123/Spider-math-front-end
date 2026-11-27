import { CANONICAL_ACADEMIC_TERMS, ICurriculumNode } from './curriculum-tree.types';
import { INTERNATIONAL_DIVISIONS_DATA } from './curriculum-international.data';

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
