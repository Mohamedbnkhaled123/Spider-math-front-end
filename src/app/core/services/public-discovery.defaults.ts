import {
  ICurriculumTrackItemData,
  ICurriculumTreeItem,
  IPublicLandingData
} from './public-discovery.models';
import {
  IDailyMotivationalMessage,
  IResolvedDailyMessage
} from './analytics.models';
import {
  CANONICAL_CURRICULUM_TREE,
  CurriculumCode
} from '../constants/curriculum-tree.constant';

export const DEFAULT_DAILY_MOTIVATIONAL_MESSAGES: IDailyMotivationalMessage[] = [
  {
    ar: 'الرياضيات تُفهم بالمنطق والتدرج، خصص اليوم عشرين دقيقة لحل مسألتين بتركيز كامل',
    en: 'Mathematics rewards steady reasoning. Spend twenty focused minutes solving two problems today'
  },
  {
    ar: 'كل مسألة تحلها بخطوات مرتبة تبني ثقة حقيقية قبل يوم الامتحان',
    en: 'Every problem solved step by step builds genuine confidence before exam day'
  },
  {
    ar: 'مراجعة خطأ واحد وفهم سببه تضيف لقوتك أكثر من حل عشر مسائل مكررة',
    en: 'Reviewing one mistake and understanding why it happened adds more strength than ten routine drills'
  },
  {
    ar: 'اقرأ المعطيات بهدوء، ثم ارسم خطة الحل قبل أن تبدأ الحساب',
    en: 'Read the givens calmly, then sketch your solution plan before computing'
  },
  {
    ar: 'التفوق الهندسي يصنعه الانضباط اليومي، خطوة ثابتة كل يوم تصنع فارقاً كبيراً',
    en: 'Engineering mastery comes from daily discipline; one steady step each day compounds over time'
  },
  {
    ar: 'تحقق من إشارة كل حد ومن وحدات القياس في السطر الأخير من حلك',
    en: 'Double-check every sign and unit in the final line of your solution'
  },
  {
    ar: 'تنظيم خطوات البرهان نصف الإجابة الصحيحة في الهندسة والجبر',
    en: 'Clear, structured steps make up half of a solid proof in geometry and algebra'
  },
  {
    ar: 'استمر في التدريب على الفروع التي تحتاج مراجعة، فالتحسن يظهر بالتراكم',
    en: 'Keep practicing the topics that challenge you; measurable progress follows consistency'
  },
  {
    ar: 'اجعل دفتر ملاحظاتك مرجعاً لأهم القوانين والأفكار التي تتكرر في الواجبات',
    en: 'Keep a concise notebook of core formulas and recurring patterns from your assignments'
  },
  {
    ar: 'الفهم العميق للفكرة الأساسية يغنيك عن حفظ عشرات المسائل المتشابهة',
    en: 'Deep mastery of the core concept saves you from memorizing dozens of similar exercises'
  },
  {
    ar: 'قسّم المسألة المركبة إلى أجزاء صغيرة، وتأكد من صحة كل جزء على حدة',
    en: 'Break complex problems into smaller parts and verify each piece independently'
  },
  {
    ar: 'الهدوء أثناء التفكير يختصر وقت الحل ويقلل الأخطاء الحسابية البسيطة',
    en: 'Calm thinking shortens solving time and prevents avoidable arithmetic slips'
  },
  {
    ar: 'اختبر نفسك في الأسئلة المتنوعة لتكتشف جاهزيتك الحقيقية في كل وحدة',
    en: 'Test yourself across varied question types to gauge your true readiness in every unit'
  },
  {
    ar: 'كتابة القانون أولاً ثم التعويض بالأرقام تحفظ الدرجات الكاملة في الأسئلة المقالية',
    en: 'Writing the formula first before substituting values protects full credit on written problems'
  },
  {
    ar: 'اجعل هدفك اليوم إتقان فكرة جديدة واحدة ومراجعة درس سابق بتركيز',
    en: 'Aim to master one new concept today and revisit one previous lesson with focus'
  }
];

export function resolveLocalDailyMessage(
  messages?: ReadonlyArray<IDailyMotivationalMessage> | null,
  now = new Date()
): IResolvedDailyMessage {
  const pool =
    Array.isArray(messages) && messages.length > 0
      ? messages
      : DEFAULT_DAILY_MOTIVATIONAL_MESSAGES;
  let dayOfYear = 0;
  try {
    const cairoStr = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Africa/Cairo',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit'
    }).format(now);
    const [y, m, d] = cairoStr.split('-').map(Number);
    const utcCurrent = Date.UTC(y, m - 1, d);
    const utcYearStart = Date.UTC(y, 0, 1);
    dayOfYear = Math.max(0, Math.floor((utcCurrent - utcYearStart) / (24 * 60 * 60 * 1000)));
  } catch {
    const utcYearStart = Date.UTC(now.getUTCFullYear(), 0, 1);
    dayOfYear = Math.max(0, Math.floor((now.getTime() - utcYearStart) / (24 * 60 * 60 * 1000)));
  }
  const dayIndex = dayOfYear % pool.length;
  const chosen = pool[dayIndex] ?? DEFAULT_DAILY_MOTIVATIONAL_MESSAGES[0];
  return {
    ar: chosen.ar,
    en: chosen.en,
    dayIndex,
    totalMessages: pool.length
  };
}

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
        type: 'STUDY_UNIT',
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
    honorBoardList: [],
    showPublicSocialProof: true,
    dailyMotivationalMessages: [...DEFAULT_DAILY_MOTIVATIONAL_MESSAGES]
  };
}
