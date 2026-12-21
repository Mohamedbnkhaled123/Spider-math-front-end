import { AssessmentItem } from './assessment-studio.models';

export type AssessmentGroupMode = 'UNIT' | 'CATEGORY' | 'FLAT';

export type AssessmentCategoryKey =
  | 'QUIZ'
  | 'HOMEWORK'
  | 'COMPREHENSIVE_EXAM'
  | 'PLACEMENT';

export type AssessmentCategoryFilter = 'ALL' | AssessmentCategoryKey;

export const UNASSIGNED_UNIT_FILTER = '__UNASSIGNED__';
export const PLACEMENT_UNIT_FILTER = '__PLACEMENT__';

export interface IAssessmentFilterOption<T extends string = string> {
  value: T;
  labelAr: string;
  labelEn: string;
  count: number;
}

export interface IAssessmentGroup {
  key: string;
  labelAr: string;
  labelEn: string;
  kind: 'UNIT' | 'CATEGORY' | 'UNASSIGNED';
  items: AssessmentItem[];
}

const CATEGORY_ORDER: readonly AssessmentCategoryKey[] = [
  'QUIZ',
  'HOMEWORK',
  'COMPREHENSIVE_EXAM',
  'PLACEMENT'
];

const CATEGORY_LABELS: Record<AssessmentCategoryKey, { ar: string; en: string }> = {
  QUIZ: { ar: 'كويزات', en: 'Quizzes' },
  HOMEWORK: { ar: 'واجبات منزلية', en: 'Homework' },
  COMPREHENSIVE_EXAM: { ar: 'امتحانات شاملة', en: 'Comprehensive Exams' },
  PLACEMENT: { ar: 'اختبارات تحديد المستوى', en: 'Placement Tests' }
};

/**
 * Normalizes Arabic/English search input so diacritics and Alef/Ta-Marbuta/Ya variants match naturally.
 */
export function normalizeAssessmentSearchText(value: string | null | undefined): string {
  if (!value) return '';
  return value
    .toLowerCase()
    .trim()
    .replace(/[\u064B-\u065F\u0670]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/\s+/g, ' ');
}

export function resolveAssessmentCategory(item: AssessmentItem): AssessmentCategoryKey {
  if (item.isPlacementTest) return 'PLACEMENT';
  const rawType = (item.assessmentType || item.type || 'QUIZ').toUpperCase();
  if (rawType === 'HOMEWORK') return 'HOMEWORK';
  if (rawType === 'COMPREHENSIVE_EXAM') return 'COMPREHENSIVE_EXAM';
  return 'QUIZ';
}

export function getAssessmentCategoryLabel(
  category: AssessmentCategoryFilter,
  isArabic: boolean
): string {
  if (category === 'ALL') return isArabic ? 'كل الأنواع' : 'All Types';
  const labels = CATEGORY_LABELS[category];
  return isArabic ? labels.ar : labels.en;
}

export function resolveAssessmentUnitBucketKey(item: AssessmentItem): string {
  if (item.unitId && item.unitId.trim()) {
    return item.unitId.trim();
  }
  return item.isPlacementTest ? PLACEMENT_UNIT_FILTER : UNASSIGNED_UNIT_FILTER;
}

export function buildAssessmentUnitOptions(
  items: ReadonlyArray<AssessmentItem>
): IAssessmentFilterOption<string>[] {
  const unitMap = new Map<string, IAssessmentFilterOption<string>>();
  let placementCount = 0;
  let unassignedCount = 0;

  for (const item of items) {
    const key = resolveAssessmentUnitBucketKey(item);
    if (key === PLACEMENT_UNIT_FILTER) {
      placementCount += 1;
      continue;
    }
    if (key === UNASSIGNED_UNIT_FILTER) {
      unassignedCount += 1;
      continue;
    }

    const existing = unitMap.get(key);
    if (existing) {
      existing.count += 1;
    } else {
      const title = item.unitTitle?.trim() || 'وحدة بدون عنوان';
      unitMap.set(key, {
        value: key,
        labelAr: title,
        labelEn: title,
        count: 1
      });
    }
  }

  const unitOptions = Array.from(unitMap.values()).sort((a, b) =>
    a.labelAr.localeCompare(b.labelAr, 'ar')
  );

  const result: IAssessmentFilterOption<string>[] = [
    {
      value: 'ALL',
      labelAr: 'كل الوحدات',
      labelEn: 'All Units',
      count: items.length
    },
    ...unitOptions
  ];

  if (placementCount > 0) {
    result.push({
      value: PLACEMENT_UNIT_FILTER,
      labelAr: 'اختبارات تحديد المستوى',
      labelEn: 'Placement Tests',
      count: placementCount
    });
  }

  if (unassignedCount > 0) {
    result.push({
      value: UNASSIGNED_UNIT_FILTER,
      labelAr: 'بدون وحدة محددة',
      labelEn: 'General / No Unit',
      count: unassignedCount
    });
  }

  return result;
}

export function buildAssessmentCategoryOptions(
  items: ReadonlyArray<AssessmentItem>
): IAssessmentFilterOption<AssessmentCategoryFilter>[] {
  const counts: Record<AssessmentCategoryKey, number> = {
    QUIZ: 0,
    HOMEWORK: 0,
    COMPREHENSIVE_EXAM: 0,
    PLACEMENT: 0
  };

  for (const item of items) {
    counts[resolveAssessmentCategory(item)] += 1;
  }

  return [
    {
      value: 'ALL',
      labelAr: 'الكل',
      labelEn: 'All',
      count: items.length
    },
    ...CATEGORY_ORDER.map((key) => ({
      value: key,
      labelAr: CATEGORY_LABELS[key].ar,
      labelEn: CATEGORY_LABELS[key].en,
      count: counts[key]
    }))
  ];
}

export function filterAssessmentsBySearchAndFacets(
  items: ReadonlyArray<AssessmentItem>,
  searchQuery: string,
  unitFilter: string,
  categoryFilter: AssessmentCategoryFilter
): AssessmentItem[] {
  const normalizedQuery = normalizeAssessmentSearchText(searchQuery);

  return items.filter((item) => {
    if (unitFilter !== 'ALL' && resolveAssessmentUnitBucketKey(item) !== unitFilter) {
      return false;
    }

    if (categoryFilter !== 'ALL' && resolveAssessmentCategory(item) !== categoryFilter) {
      return false;
    }

    if (normalizedQuery) {
      const haystack = normalizeAssessmentSearchText(
        [item.titleAr, item.titleEn, item.unitTitle, item.lectureTitle].filter(Boolean).join(' ')
      );
      if (!haystack.includes(normalizedQuery)) {
        return false;
      }
    }

    return true;
  });
}

export function groupAssessments(
  items: ReadonlyArray<AssessmentItem>,
  mode: AssessmentGroupMode
): IAssessmentGroup[] {
  if (items.length === 0) return [];

  if (mode === 'FLAT') {
    return [
      {
        key: 'FLAT_ALL',
        labelAr: 'جميع الاختبارات',
        labelEn: 'All Assessments',
        kind: 'CATEGORY',
        items: [...items]
      }
    ];
  }

  if (mode === 'CATEGORY') {
    const groupsMap = new Map<AssessmentCategoryKey, AssessmentItem[]>();
    for (const item of items) {
      const cat = resolveAssessmentCategory(item);
      const list = groupsMap.get(cat) ?? [];
      list.push(item);
      groupsMap.set(cat, list);
    }

    return CATEGORY_ORDER.filter((key) => (groupsMap.get(key)?.length ?? 0) > 0).map((key) => ({
      key: `CAT_${key}`,
      labelAr: CATEGORY_LABELS[key].ar,
      labelEn: CATEGORY_LABELS[key].en,
      kind: 'CATEGORY',
      items: groupsMap.get(key)!
    }));
  }

  // Default: UNIT grouping
  const unitsMap = new Map<string, IAssessmentGroup>();
  const placementItems: AssessmentItem[] = [];
  const unassignedItems: AssessmentItem[] = [];

  for (const item of items) {
    const key = resolveAssessmentUnitBucketKey(item);
    if (key === PLACEMENT_UNIT_FILTER) {
      placementItems.push(item);
      continue;
    }
    if (key === UNASSIGNED_UNIT_FILTER) {
      unassignedItems.push(item);
      continue;
    }

    const existing = unitsMap.get(key);
    if (existing) {
      existing.items.push(item);
    } else {
      const title = item.unitTitle?.trim() || 'وحدة بدون عنوان';
      unitsMap.set(key, {
        key: `UNIT_${key}`,
        labelAr: title,
        labelEn: title,
        kind: 'UNIT',
        items: [item]
      });
    }
  }

  const groups = Array.from(unitsMap.values()).sort((a, b) =>
    a.labelAr.localeCompare(b.labelAr, 'ar')
  );

  if (placementItems.length > 0) {
    groups.push({
      key: `UNIT_${PLACEMENT_UNIT_FILTER}`,
      labelAr: 'اختبارات تحديد المستوى',
      labelEn: 'Placement Tests',
      kind: 'UNASSIGNED',
      items: placementItems
    });
  }

  if (unassignedItems.length > 0) {
    groups.push({
      key: `UNIT_${UNASSIGNED_UNIT_FILTER}`,
      labelAr: 'اختبارات عامة بدون وحدة',
      labelEn: 'General / No Unit',
      kind: 'UNASSIGNED',
      items: unassignedItems
    });
  }

  return groups;
}

export function countActiveAssessmentFilters(
  searchQuery: string,
  unitFilter: string,
  categoryFilter: AssessmentCategoryFilter
): number {
  let count = 0;
  if (searchQuery.trim().length > 0) count += 1;
  if (unitFilter !== 'ALL') count += 1;
  if (categoryFilter !== 'ALL') count += 1;
  return count;
}
