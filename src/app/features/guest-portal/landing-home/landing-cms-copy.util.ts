import { IPublicLandingData } from '../../../core/services/public-discovery.models';

export interface IHallOfFameCopy {
  readonly badge: string;
  readonly title: string;
  readonly subtitle: string;
  readonly ctaTitle: string;
  readonly ctaSubtitle: string;
  readonly ctaButton: string;
}

export interface ITestimonialsSectionCopy {
  readonly badge: string;
  readonly title: string;
  readonly subtitle: string;
}

export interface ILandingSectionHeaderCopy {
  readonly badge: string;
  readonly title: string;
  readonly subtitle: string;
}

export interface IPlacementSectionCopy {
  readonly ribbon: string;
  readonly badge: string;
  readonly headline: string;
  readonly subtitle: string;
  readonly feature1: string;
  readonly feature2: string;
  readonly feature3: string;
  readonly cta: string;
}

export function splitHeadlineLines(raw: string): string[] {
  return raw
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
}

export function resolveAnnouncementCopy(data: IPublicLandingData | null, isAr: boolean) {
  const rawText = isAr ? data?.announcementBannerText : data?.announcementBannerTextEn;
  const text =
    rawText !== undefined
      ? rawText.trim()
      : isAr
        ? '✦ خصم 20% لفترة محدودة على اشتراك باقات الترم الأول بمناسبة تدشين المنصة ✦'
        : '✦ 20% Limited Discount on Term 1 Master Packages for Platform Launch ✦';
  return { text, isActive: !!(data?.isAnnouncementActive && text) };
}

export function resolveTeacherProfileCopy(data: IPublicLandingData | null, isAr: boolean) {
  const bio = data?.teacherBio;
  return {
    name: isAr
      ? data?.teacherNameAr || bio?.nameAr || 'المهندسة / هبة عبدالوهاب'
      : data?.teacherNameEn || bio?.nameEn || 'Eng. Heba Abdel-Wahab',
    title: isAr
      ? data?.teacherTitleAr || bio?.titleAr || 'كبير محاضري الرياضيات للشهادات العامة والدولية وخبير الدبلومة الأمريكية و Desmos'
      : data?.teacherTitleEn || bio?.titleEn || 'Principal Mathematics Educator, American Diploma & Desmos Graphing Specialist',
    bio: isAr
      ? data?.teacherBioAr || bio?.bioAr || 'خبرة تزيد عن 14 عاماً في تدريس وتبسيط مناهج الرياضيات المصرية والخليجية والدولية (IGCSE) والدبلومة الأمريكية (SAT/EST/ACT). متخصصة في توظيف حاسبة ديسموس البيانية وحل المسائل الهندسية المعقدة بأسهل الطرق.'
      : data?.teacherBioEn || bio?.bioEn || 'Over 14 years of excellence in teaching Egyptian, Gulf, IGCSE, and American Diploma Mathematics with deep interactive mastery of the Desmos Graphing Calculator.',
    qualifications: isAr
      ? data?.teacherQualificationsAr && data.teacherQualificationsAr.length > 0
        ? data.teacherQualificationsAr
        : bio?.qualifications || [
            'بكالوريوس هندسة — جامعة القاهرة مع مرتبة الشرف',
            'خبير معتمد ومحاضر دولي في حاسبة Desmos البيانية المتقدمة',
            'مدرب معتمد لاختبارات الـ SAT I/II و EST I/II و ACT Math',
            'أعلى نسب تفوق في الثانوية العامة والشهادة الإعدادية لسنوات متتالية'
          ]
      : data?.teacherQualificationsEn && data.teacherQualificationsEn.length > 0
        ? data.teacherQualificationsEn
        : [
            'B.Sc. in Engineering — Cairo University with Honors',
            'Certified International Desmos Graphing Calculator Specialist',
            'Certified Instructor for SAT I/II, EST I/II and ACT Math',
            'Consistent top scores and highest student rankings year over year'
          ],
    whatsappCta: isAr
      ? data?.teacherWhatsappCtaAr || 'تواصل مباشرة مع فريق م/ هبة عبر واتساب'
      : data?.teacherWhatsappCtaEn || 'Direct WhatsApp Consultation'
  };
}

export function resolveCurriculumSectionCopy(data: IPublicLandingData | null, isAr: boolean): ILandingSectionHeaderCopy {
  return {
    badge: isAr
      ? data?.curriculumBadgeAr !== undefined ? data.curriculumBadgeAr.trim() : 'المسارات الأكاديمية والمناهج'
      : data?.curriculumBadgeEn !== undefined ? data.curriculumBadgeEn.trim() : 'Academic Tracks & Curriculums',
    title: isAr
      ? data?.curriculumTitleAr?.trim() || 'اختر منهجك الدراسي وابدأ رحلة التفوق'
      : data?.curriculumTitleEn?.trim() || 'Choose Your Curriculum & Begin Mastery',
    subtitle: isAr
      ? data?.curriculumSubtitleAr !== undefined ? data.curriculumSubtitleAr.trim() : 'مناهج تعليمية متكاملة مصممة بأعلى معايير الجودة لتناسب نظامك الدراسي'
      : data?.curriculumSubtitleEn !== undefined ? data.curriculumSubtitleEn.trim() : 'Comprehensive educational tracks designed with high engineering standards'
  };
}

export function resolvePlacementSectionCopy(data: IPublicLandingData | null, isAr: boolean): IPlacementSectionCopy {
  return {
    ribbon: isAr
      ? data?.placementRibbonAr !== undefined ? data.placementRibbonAr.trim() : 'مجاني'
      : data?.placementRibbonEn !== undefined ? data.placementRibbonEn.trim() : 'Free',
    badge: isAr
      ? data?.placementBadgeAr !== undefined ? data.placementBadgeAr.trim() : 'اختبار تحديد المستوى وتشخيص المهارات'
      : data?.placementBadgeEn !== undefined ? data.placementBadgeEn.trim() : 'Diagnostic Skill Assessment',
    headline: isAr
      ? data?.placementHeadlineAr?.trim() || 'اكتشف مستواك في 5 دقائق'
      : data?.placementHeadlineEn?.trim() || 'Discover Your Level in 5 Minutes',
    subtitle: isAr
      ? data?.placementSubtitleAr?.trim() || 'تقييم تشخيصي تفاعلي ذكي يقيس مهاراتك التأسيسية وحل المسائل التحليلية لتحديد خطتك الأكاديمية بدقة وبإشراف مباشر من المهندسة هبة عبدالوهاب.'
      : data?.placementSubtitleEn?.trim() || 'Interactive diagnostic assessment designed to evaluate core foundational concepts and analytical problem solving with instant insights.',
    feature1: isAr
      ? data?.placementFeature1Ar !== undefined ? data.placementFeature1Ar.trim() : 'تقييم ذكي ومباشر'
      : data?.placementFeature1En !== undefined ? data.placementFeature1En.trim() : 'Instant Diagnostic Feedback',
    feature2: isAr
      ? data?.placementFeature2Ar !== undefined ? data.placementFeature2Ar.trim() : 'تقرير مفصل بنقاط القوة والضعف'
      : data?.placementFeature2En !== undefined ? data.placementFeature2En.trim() : 'Strengths & Weaknesses Report',
    feature3: isAr
      ? data?.placementFeature3Ar !== undefined ? data.placementFeature3Ar.trim() : 'متابعة شخصية من م/ هبة عبدالوهاب'
      : data?.placementFeature3En !== undefined ? data.placementFeature3En.trim() : 'Eng. Heba Follow-up',
    cta: isAr
      ? data?.placementCtaAr?.trim() || 'ابدأ الآن'
      : data?.placementCtaEn?.trim() || 'Start now'
  };
}

export function resolveScheduleSectionCopy(data: IPublicLandingData | null, isAr: boolean): ILandingSectionHeaderCopy {
  return {
    badge: isAr
      ? data?.scheduleBadgeAr || 'جدول المواعيد والحصص'
      : data?.scheduleBadgeEn || 'Live Lecture Schedule',
    title: isAr
      ? data?.scheduleTitleAr || 'مواعيد المحاضرات والبث المباشر'
      : data?.scheduleTitleEn || 'Class Timetable & Streaming Schedule',
    subtitle: isAr
      ? data?.scheduleSubtitleAr || 'يتم تحديث المواعيد وفقاً للتوقيت المحلي لمدينة القاهرة (GMT+2)'
      : data?.scheduleSubtitleEn || 'Times shown in Cairo Local Time (GMT+2)'
  };
}

export function resolvePricingSectionCopy(data: IPublicLandingData | null, isAr: boolean): ILandingSectionHeaderCopy {
  return {
    badge: isAr
      ? data?.pricingBadgeAr || 'الباقات الدراسية والمراجعات'
      : data?.pricingBadgeEn || 'Packages & Tuition Plans',
    title: isAr
      ? data?.pricingTitleAr || 'استثمر في مستقبلك الأكاديمي بأعلى معايير الجودة'
      : data?.pricingTitleEn || 'Transparent Tuition & Revision Packages',
    subtitle: isAr
      ? data?.pricingSubtitleAr || 'خطط دراسية مرنة ومراجعات نهائية مكثفة تضمن لك التفوق بأفضل الأسعار'
      : data?.pricingSubtitleEn || 'Flexible study units and intensive final revisions engineered for mastery'
  };
}

export function resolveHallOfFameCopy(data: IPublicLandingData | null, isAr: boolean): IHallOfFameCopy {
  return {
    badge: isAr
      ? data?.hallOfFameBadgeAr !== undefined ? data.hallOfFameBadgeAr.trim() : 'لوحة الشرف • أبطال الرياضيات'
      : data?.hallOfFameBadgeEn !== undefined ? data.hallOfFameBadgeEn.trim() : 'Hall of Fame • Top Math Masters',
    title: isAr
      ? data?.hallOfFameTitleAr?.trim() || 'لوحة الشرف والتفوق الأكاديمي'
      : data?.hallOfFameTitleEn?.trim() || 'Academic Hall of Fame & Honor Roll',
    subtitle: isAr
      ? data?.hallOfFameSubtitleAr?.trim() || 'نخبة طلابنا الذين حققوا العلامات الكاملة وأعلى مراتب التميز والذكاء الرياضي.'
      : data?.hallOfFameSubtitleEn?.trim() || 'Elite students who achieved perfect scores and mathematical excellence across all academic curricula.',
    ctaTitle: isAr
      ? data?.honorCtaTitleAr?.trim() || 'انضم لقائمة الشرف'
      : data?.honorCtaTitleEn?.trim() || 'Join the Honor Roll',
    ctaSubtitle: isAr
      ? data?.honorCtaSubtitleAr?.trim() || 'ابدأ تحديد المستوى لتقييم مستواك.'
      : data?.honorCtaSubtitleEn?.trim() || 'Start placement test to evaluate your level.',
    ctaButton: isAr
      ? data?.honorCtaButtonAr?.trim() || 'تحديد المستوى'
      : data?.honorCtaButtonEn?.trim() || 'Start Placement'
  };
}

export function resolveTestimonialsSectionCopy(data: IPublicLandingData | null, isAr: boolean): ITestimonialsSectionCopy {
  return {
    badge: isAr
      ? data?.testimonialsBadgeAr !== undefined ? data.testimonialsBadgeAr.trim() : 'قصص النجاح'
      : data?.testimonialsBadgeEn !== undefined ? data.testimonialsBadgeEn.trim() : 'Success Stories',
    title: isAr
      ? data?.testimonialsTitleAr?.trim() || 'آراء الطلاب وأولياء الأمور'
      : data?.testimonialsTitleEn?.trim() || 'Student & Parent Reviews',
    subtitle: isAr
      ? data?.testimonialsSubtitleAr !== undefined ? data.testimonialsSubtitleAr.trim() : 'تجارب طلابنا وأولياء الأمور.'
      : data?.testimonialsSubtitleEn !== undefined ? data.testimonialsSubtitleEn.trim() : 'Real student reviews.'
  };
}
