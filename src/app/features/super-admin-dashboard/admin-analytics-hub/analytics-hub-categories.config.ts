import { AppIconName } from '../../../shared/components/app-icon/app-icon.component';
import { IAdminAnalyticsHubResponse } from '../../../core/services/analytics.models';
import { AnalyticsSnapshot } from '../super-admin-dashboard.models';

export type AnalyticsCategoryKey = 'ACADEMIC' | 'CONTENT' | 'GROWTH';

export type AnalyticsWidgetKey =
  | 'OPERATIONS_SUMMARY'
  | 'TOP_MISTAKES'
  | 'AT_RISK'
  | 'EXAM_INTEGRITY'
  | 'CONTENT_TRACKER'
  | 'RESOURCE_ENGAGEMENT'
  | 'CURRICULUM_BREAKDOWN'
  | 'CONVERSION_FUNNEL'
  | 'LANDING_BOUNCE';

export interface IAnalyticsCategoryDef {
  readonly key: AnalyticsCategoryKey;
  readonly labelAr: string;
  readonly labelEn: string;
  readonly icon: AppIconName;
}

export interface IAnalyticsWidgetDef {
  readonly key: AnalyticsWidgetKey;
  readonly category: AnalyticsCategoryKey;
  readonly labelAr: string;
  readonly labelEn: string;
  readonly icon: AppIconName;
}

export const ANALYTICS_SELECTION_STORAGE_KEY = 'spider_math_admin_analytics_widgets_v1';

export const ANALYTICS_CATEGORIES: readonly IAnalyticsCategoryDef[] = [
  {
    key: 'ACADEMIC',
    labelAr: 'التحليلات الأكاديمية',
    labelEn: 'Academic Performance',
    icon: 'alert-circle'
  },
  {
    key: 'CONTENT',
    labelAr: 'المحتوى والعمليات',
    labelEn: 'Content & Operations',
    icon: 'book-open'
  },
  {
    key: 'GROWTH',
    labelAr: 'الطلاب والنمو',
    labelEn: 'Students & Growth',
    icon: 'trending-up'
  }
] as const;

export const ANALYTICS_WIDGETS: readonly IAnalyticsWidgetDef[] = [
  {
    key: 'TOP_MISTAKES',
    category: 'ACADEMIC',
    labelAr: 'أكثر 5 أخطاء شيوعاً',
    labelEn: 'Top 5 Mistakes',
    icon: 'alert-circle'
  },
  {
    key: 'AT_RISK',
    category: 'ACADEMIC',
    labelAr: 'الطلاب المحتاجون للمتابعة',
    labelEn: 'At-Risk Students',
    icon: 'alert-triangle'
  },
  {
    key: 'EXAM_INTEGRITY',
    category: 'ACADEMIC',
    labelAr: 'نزاهة الاختبارات',
    labelEn: 'Exam Integrity',
    icon: 'shield'
  },
  {
    key: 'OPERATIONS_SUMMARY',
    category: 'CONTENT',
    labelAr: 'ملخص المهام والعمليات',
    labelEn: 'Operations Overview',
    icon: 'activity'
  },
  {
    key: 'CONTENT_TRACKER',
    category: 'CONTENT',
    labelAr: 'اكتمال المحتوى التعليمي',
    labelEn: 'Content Completeness',
    icon: 'book-open'
  },
  {
    key: 'RESOURCE_ENGAGEMENT',
    category: 'CONTENT',
    labelAr: 'تفاعل الملفات والاختبارات',
    labelEn: 'Handout & Quiz Engagement',
    icon: 'bar-chart-2'
  },
  {
    key: 'CURRICULUM_BREAKDOWN',
    category: 'GROWTH',
    labelAr: 'توزيع الطلاب بالمناهج',
    labelEn: 'Students by Curriculum',
    icon: 'users'
  },
  {
    key: 'CONVERSION_FUNNEL',
    category: 'GROWTH',
    labelAr: 'مسار تحويل الزوار',
    labelEn: 'Visitor Conversion Funnel',
    icon: 'trending-up'
  },
  {
    key: 'LANDING_BOUNCE',
    category: 'GROWTH',
    labelAr: 'مؤشر التفاعل والمغادرة',
    labelEn: 'Landing Drop-off',
    icon: 'eye'
  }
] as const;

export const ALL_ANALYTICS_WIDGET_KEYS: readonly AnalyticsWidgetKey[] =
  ANALYTICS_WIDGETS.map((w) => w.key);

const VALID_WIDGET_KEY_SET = new Set<string>(ALL_ANALYTICS_WIDGET_KEYS);

export function getWidgetsForCategory(category: AnalyticsCategoryKey): readonly IAnalyticsWidgetDef[] {
  return ANALYTICS_WIDGETS.filter((w) => w.category === category);
}

export function getCategorySelectionState(
  selected: ReadonlySet<AnalyticsWidgetKey>,
  category: AnalyticsCategoryKey
): 'ALL' | 'PARTIAL' | 'NONE' {
  const widgets = getWidgetsForCategory(category);
  const count = widgets.filter((w) => selected.has(w.key)).length;
  if (count === 0) return 'NONE';
  return count === widgets.length ? 'ALL' : 'PARTIAL';
}

export function toggleWidgetKey(
  selected: ReadonlySet<AnalyticsWidgetKey>,
  key: AnalyticsWidgetKey
): Set<AnalyticsWidgetKey> {
  const next = new Set(selected);
  if (next.has(key)) {
    next.delete(key);
  } else {
    next.add(key);
  }
  return next;
}

export function toggleCategoryKeys(
  selected: ReadonlySet<AnalyticsWidgetKey>,
  category: AnalyticsCategoryKey
): Set<AnalyticsWidgetKey> {
  const next = new Set(selected);
  const widgets = getWidgetsForCategory(category);
  const allSelected = widgets.every((w) => next.has(w.key));
  for (const w of widgets) {
    if (allSelected) {
      next.delete(w.key);
    } else {
      next.add(w.key);
    }
  }
  return next;
}

export function hasAnyWidgetVisible(
  selected: ReadonlySet<AnalyticsWidgetKey>,
  keys: ReadonlyArray<AnalyticsWidgetKey>
): boolean {
  return keys.some((k) => selected.has(k));
}

export function resolveTwoColumnSpan(
  selected: ReadonlySet<AnalyticsWidgetKey>,
  firstKey: AnalyticsWidgetKey,
  secondKey: AnalyticsWidgetKey
): string {
  const bothVisible = selected.has(firstKey) && selected.has(secondKey);
  return bothVisible ? 'lg:col-span-6' : 'lg:col-span-12';
}

export function getAnalyticsWidgetBadgeCount(
  key: AnalyticsWidgetKey,
  hub: IAdminAnalyticsHubResponse | null,
  snapshot: AnalyticsSnapshot | null = null
): number | null {
  if (key === 'OPERATIONS_SUMMARY') {
    if (!snapshot) return null;
    return (snapshot.pendingDevicesCount || 0) + (snapshot.pendingGradingCount || 0);
  }
  if (!hub) return null;
  switch (key) {
    case 'TOP_MISTAKES':
      return hub.topGroupMistakes.length;
    case 'AT_RISK':
      return hub.atRiskStudents.length;
    case 'EXAM_INTEGRITY':
      return hub.examIntegrity.length;
    case 'CONTENT_TRACKER':
      return (
        hub.contentTracker.summary.missingPdfCount +
        hub.contentTracker.summary.missingQuizCount +
        hub.contentTracker.summary.missingModelAnswersCount
      );
    case 'RESOURCE_ENGAGEMENT':
      return hub.usageAndFunnel.resourceEngagement.length;
    case 'CURRICULUM_BREAKDOWN':
      return hub.usageAndFunnel.curriculumBreakdown.totalActiveStudents;
    case 'CONVERSION_FUNNEL':
      return hub.usageAndFunnel.conversionFunnel.activeSubscriptionsCount;
    case 'LANDING_BOUNCE':
      return hub.usageAndFunnel.landingBounce.landingViews;
  }
}

export function loadSavedAnalyticsSelection(): Set<AnalyticsWidgetKey> {
  try {
    const raw = localStorage.getItem(ANALYTICS_SELECTION_STORAGE_KEY);
    if (!raw) return new Set(ALL_ANALYTICS_WIDGET_KEYS);
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return new Set(ALL_ANALYTICS_WIDGET_KEYS);
    const filtered = parsed.filter(
      (item): item is AnalyticsWidgetKey => typeof item === 'string' && VALID_WIDGET_KEY_SET.has(item)
    );
    return filtered.length > 0 ? new Set(filtered) : new Set(ALL_ANALYTICS_WIDGET_KEYS);
  } catch {
    return new Set(ALL_ANALYTICS_WIDGET_KEYS);
  }
}

export function saveAnalyticsSelection(selected: ReadonlySet<AnalyticsWidgetKey>): void {
  try {
    localStorage.setItem(ANALYTICS_SELECTION_STORAGE_KEY, JSON.stringify(Array.from(selected)));
  } catch {
    // Ignore storage quota errors in restricted browsing contexts
  }
}
