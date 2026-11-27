import {
  ICurriculumTrackItemData,
  ICurriculumTreeItem,
  IPublicLandingData
} from './public-discovery.models';
import {
  CANONICAL_CURRICULUM_TREE,
  CurriculumCode
} from '../constants/curriculum-tree.constant';

export function buildDefaultCurriculaTracks(): ICurriculumTrackItemData[] {
  return CANONICAL_CURRICULUM_TREE.map((c) => ({
    code: c.code as CurriculumCode,
    nameAr: c.titleAr,
    grades: c.grades.map((g) => ({
      code: g.code,
      titleAr: g.titleAr,
      titleEn: g.titleEn
    }))
  }));
}

export function buildFallbackCurriculumTree(): ICurriculumTreeItem[] {
  return CANONICAL_CURRICULUM_TREE.map((c) => ({
    curriculum: c.code,
    hasPublishedUnits: true,
    totalPublishedUnitsCount: 12,
    gradeLevels: c.grades.map((g, idx) => ({
      gradeLevel: g.code,
      hasPublishedUnits: idx < 4,
      totalPublishedUnitsCount: idx < 4 ? 6 : 0,
      isAvailable: idx < 4,
      terms: [
        {
          term: 'TERM_1',
          publishedUnitsCount: idx < 4 ? 3 : 0,
          hasPublishedUnits: idx < 4,
          hasPlacementTest: true
        },
        {
          term: 'TERM_2',
          publishedUnitsCount: idx < 4 ? 3 : 0,
          hasPublishedUnits: idx < 4,
          hasPlacementTest: true
        }
      ]
    }))
  }));
}

export function buildFallbackLandingData(): IPublicLandingData {
  return {
    heroHeadlineAr: 'التميز الرياضي المتقدم',
    heroHeadlineEn: 'Advanced Mathematics Mastery',
    heroSubheadlineAr:
      'إعداد جامعي وتميز لطلاب الثانوية العامة والأنظمة الدولية (الثانوية العامة • IGCSE • SAT)',
    heroSubheadlineEn: 'University-Prep & High School Excellence (Thanweya Amma • IGCSE • SAT)',
    heroBadgeAr: 'Spider Math✦ المنظومة الهندسية الرائدة',
    heroBadgeEn: 'Spider Math✦ Engineering Excellence',
    heroCtaPrimaryAr: 'استكشف المناهج',
    heroCtaPrimaryEn: 'Explore Curricula',
    heroCtaSecondaryAr: 'امتحان تحديد المستوى المجاني',
    heroCtaSecondaryEn: 'Free Placement Test',
    heroVideoUrl: 'https://www.youtube.com/watch?v=AOtzdDq7vrI',
    announcementBannerText:
      '✦ خصم 20% لفترة محدودة على اشتراك باقات الترم الأول بمناسبة تدشين المنصة ✦',
    announcementBannerTextEn:
      '✦ 20% Limited Discount on Term 1 Master Packages for Platform Launch ✦',
    isAnnouncementActive: false,
    activeAcademicYear: '2026 / 2027',
    activeAcademicTerm: 'TERM_1',
    aboutHeadlineAr: 'تعلم تفاعلي\nالمفاهيم أولاً\nبمنهجية هندسية',
    aboutHeadlineEn: 'Interactive\nConcept-First\nLearning',
    curriculumBadgeAr: 'المسارات الأكاديمية والمناهج',
    curriculumBadgeEn: 'Academic Tracks & Curriculums',
    curriculumTitleAr: 'استكشف مساراتنا الأكاديمية',
    curriculumTitleEn: 'Explore Our Curricula',
    curriculumSubtitleAr: 'مناهج تعليمية متكاملة مصممة بأعلى معايير الجودة لتناسب نظامك الدراسي',
    curriculumSubtitleEn: 'Comprehensive educational tracks designed with high engineering standards',
    placementRibbonAr: 'مجاني',
    placementRibbonEn: 'Free',
    placementBadgeAr: 'اختبار تحديد المستوى وتقييم مستواك الفعلي',
    placementBadgeEn: 'Free Placement & Diagnostic Assessment',
    placementHeadlineAr: 'اختبار تحديد المستوى واكتشاف نقاط القوة والضعف',
    placementHeadlineEn: 'Smart Diagnostic Skill Assessment',
    placementSubtitleAr:
      'تقييم تشخيصي تفاعلي ذكي يقيس مهاراتك التأسيسية وحل المسائل التحليلية لتحديد خطتك الأكاديمية بدقة وبإشراف مباشر من المهندسة هبة عبدالوهاب.',
    placementSubtitleEn:
      'Interactive diagnostic assessment designed to evaluate core foundational concepts and analytical problem solving with instant insights.',
    placementFeature1Ar: 'تقييم ذكي ومباشر',
    placementFeature1En: 'Instant Diagnostic Feedback',
    placementFeature2Ar: 'تقرير مفصل بنقاط القوة والضعف',
    placementFeature2En: 'Strengths & Weaknesses Report',
    placementFeature3Ar: 'متابعة شخصية من م/ هبة عبدالوهاب',
    placementFeature3En: 'Eng. Heba Follow-up',
    placementCtaAr: 'ابدأ الآن',
    placementCtaEn: 'Start now',
    teacherBio: {
      nameAr: 'المهندسة / هبة عبدالوهاب',
      nameEn: 'Eng. Heba Abdel-Wahab',
      titleAr: 'كبير محاضري الرياضيات للشهادات العامة والدولية وخبير الدبلومة الأمريكية و Desmos',
      titleEn: 'Principal Mathematics Educator, American Diploma & Desmos Graphing Specialist',
      bioAr:
        'خبرة تزيد عن 14 عاماً في تدريس وتبسيط مناهج الرياضيات المصرية والخليجية والدولية (IGCSE) والدبلومة الأمريكية (SAT/EST/ACT). متخصصة في توظيف حاسبة ديسموس البيانية وحل المسائل الهندسية المعقدة بأسهل الطرق.',
      bioEn:
        'Over 14 years of excellence in teaching Egyptian, Gulf, IGCSE, and American Diploma Mathematics with deep interactive mastery of the Desmos Graphing Calculator.',
      yearsOfExperience: 14,
      totalStudentsTaught: 8500,
      avatarUrl: '/assets/branding/spider-math-logo-v3.webp?v=4',
      qualifications: [
        'بكالوريوس هندسة — جامعة القاهرة مع مرتبة الشرف',
        'خبير معتمد ومحاضر دولي في حاسبة Desmos البيانية المتقدمة',
        'مدرب معتمد لاختبارات الـ SAT I/II و EST I/II و ACT Math',
        'أعلى نسب تفوق في الثانوية العامة والشهادة الإعدادية لسنوات متتالية'
      ]
    },
    schedules: [],
    pricingPackages: [
      {
        _id: 'pkg_sec3_term1',
        curriculum: 'EGYPTIAN',
        gradeLevel: 'SEC_3',
        term: 'TERM_1',
        type: 'STUDY_UNIT',
        titleAr: 'باقة التفاضل والتكامل الكاملة (الترم الأول)',
        titleEn: 'Comprehensive Calculus Master Package',
        descriptionAr:
          'شرح تفاعلي لكافة الدروس، بنك أسئلة بنك المعرفة والوزارة، امتحانات أسبوعية وكويزات تصحيح آلي.',
        descriptionEn:
          'Full video lectures, smart question banks, weekly homeworks and automated auto-grading quizzes.',
        priceEgp: 450,
        originalPriceEgp: 600,
        isPopular: true,
        featuresAr: [
          'مشاهدة غير محدودة للمحاضرات بجودة HD مع حماية DRM',
          'مذكرات وتلخيصات PDF قابلة للمطالعة المباشرة',
          'واجبات أسبوعية ومتابعة دقيقة للأخطاء مع م/ هبة',
          'شروحات خاصة لحاسبة ديسموس البيانية'
        ],
        featuresEn: [
          'Unlimited DRM-protected HD lecture streaming',
          'Direct in-browser interactive PDF study handouts',
          'Weekly homeworks and error-diagnostic feedback',
          'Exclusive Desmos Graphing Calculator walkthroughs'
        ]
      },
      {
        _id: 'pkg_sat_master',
        curriculum: 'AMERICAN',
        gradeLevel: 'SAT_1',
        term: 'TERM_1',
        type: 'FINAL_REVISION',
        titleAr: 'معسكر مراجعة الـ Digital SAT Math المكثف',
        titleEn: 'Digital SAT Math Intensive Bootcamp',
        descriptionAr:
          'تدريب مكثف على نماذج Bluebook الرسمية واستراتيجيات السرعة والحل العكسي بحاسبة Desmos.',
        descriptionEn:
          'High-yield Bluebook test drills, backsolving tactics, and speed optimization via Desmos.',
        priceEgp: 850,
        originalPriceEgp: 1100,
        isPopular: true,
        featuresAr: [
          'أكثر من 500 سؤال محاكي للامتحان الفعلي مع الحل بالفيديو',
          'تطبيق استراتيجيات توفير الوقت بديسموس لتوفير 40% من وقت الامتحان',
          'امتحان تحديد مستوى دقيق وتقارير تقدم تفصيلية',
          'جروب مناقشات واتساب خاص للمتابعة المباشرة'
        ],
        featuresEn: [
          '500+ Bluebook-style questions with video walkthroughs',
          'Desmos speed hacks to save up to 40% of test time',
          'Detailed diagnostic reports and skill breakdown',
          'Direct WhatsApp study circle with Eng. Heba'
        ]
      }
    ],
    whatsappSupportNumber: '',
    contactChannels: {
      subscription_whatsapp: '',
      support_whatsapp: ''
    },
    hallOfFameBadgeAr: 'لوحة الشرف • أبطال الرياضيات',
    hallOfFameBadgeEn: 'Hall of Fame • Top Math Masters',
    hallOfFameTitleAr: 'لوحة الشرف والتفوق الأكاديمي',
    hallOfFameTitleEn: 'Academic Hall of Fame & Honor Roll',
    hallOfFameSubtitleAr: 'نخبة طلابنا الذين حققوا العلامات الكاملة وأعلى مراتب التميز والذكاء الرياضي.',
    hallOfFameSubtitleEn:
      'Elite students who achieved perfect scores and mathematical excellence across all academic curricula.',
    honorBoardList: []
  };
}
