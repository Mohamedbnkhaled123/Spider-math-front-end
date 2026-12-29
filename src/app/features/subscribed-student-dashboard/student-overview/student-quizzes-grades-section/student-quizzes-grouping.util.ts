import { StudentDueQuizItem } from '../student-overview.models';

export type StudentQuizGroupAccent = 'unit' | 'general' | 'homework' | 'comprehensive';

export interface IStudentQuizGroup {
  readonly key: string;
  readonly titleAr: string;
  readonly titleEn: string;
  readonly accent: StudentQuizGroupAccent;
  readonly isUnitGroup: boolean;
  readonly unitOrder: number;
  readonly completedCount: number;
  readonly items: readonly StudentDueQuizItem[];
}

function compareQuizzesNewestFirst(a: StudentDueQuizItem, b: StudentDueQuizItem): number {
  const orderA = typeof a.orderIndex === 'number' && a.orderIndex > 0 ? a.orderIndex : 0;
  const orderB = typeof b.orderIndex === 'number' && b.orderIndex > 0 ? b.orderIndex : 0;
  if (orderA !== orderB) {
    if (orderA === 0) return -1;
    if (orderB === 0) return 1;
    return orderA - orderB;
  }
  const timeA = typeof a.createdAtMs === 'number' && Number.isFinite(a.createdAtMs) ? a.createdAtMs : 0;
  const timeB = typeof b.createdAtMs === 'number' && Number.isFinite(b.createdAtMs) ? b.createdAtMs : 0;
  return timeB - timeA;
}

/**
 * Groups student quizzes cleanly by Study Unit (in curriculum unit order)
 * and dedicated sections for standalone General Quizzes, Homework, and Comprehensive Exams.
 * Within each group, newly uploaded quizzes appear first unless explicitly ordered.
 */
export function groupStudentQuizzes(
  quizzes: ReadonlyArray<StudentDueQuizItem>
): IStudentQuizGroup[] {
  if (!Array.isArray(quizzes) || quizzes.length === 0) {
    return [];
  }

  const buckets = new Map<
    string,
    {
      titleAr: string;
      titleEn: string;
      accent: StudentQuizGroupAccent;
      isUnitGroup: boolean;
      unitOrder: number;
      sortRank: number;
      items: StudentDueQuizItem[];
    }
  >();

  for (const quiz of quizzes) {
    let key: string;
    let titleAr: string;
    let titleEn: string;
    let accent: StudentQuizGroupAccent;
    let isUnitGroup = false;
    let unitOrder = Number.MAX_SAFE_INTEGER;
    let sortRank = 0;

    if (quiz.unitId) {
      key = `UNIT_${quiz.unitId}`;
      titleAr = quiz.unitTitleAr || 'وحدة دراسية';
      titleEn = quiz.unitTitleEn || quiz.unitTitleAr || 'Study Unit';
      accent = 'unit';
      isUnitGroup = true;
      unitOrder = typeof quiz.unitOrder === 'number' ? quiz.unitOrder : Number.MAX_SAFE_INTEGER;
      sortRank = 1;
    } else if (quiz.categoryType === 'COMPREHENSIVE_EXAM') {
      key = 'STANDALONE_COMPREHENSIVE';
      titleAr = 'امتحانات شاملة';
      titleEn = 'Comprehensive Exams';
      accent = 'comprehensive';
      sortRank = 4;
    } else if (quiz.categoryType === 'HOMEWORK') {
      key = 'STANDALONE_HOMEWORK';
      titleAr = 'واجبات منزلية عامة';
      titleEn = 'General Homework';
      accent = 'homework';
      sortRank = 3;
    } else {
      key = 'STANDALONE_GENERAL';
      titleAr = 'كويزات عامة';
      titleEn = 'General Quizzes';
      accent = 'general';
      sortRank = 2;
    }

    const existing = buckets.get(key);
    if (existing) {
      existing.items.push(quiz);
    } else {
      buckets.set(key, {
        titleAr,
        titleEn,
        accent,
        isUnitGroup,
        unitOrder,
        sortRank,
        items: [quiz]
      });
    }
  }

  return Array.from(buckets.entries())
    .sort(([, a], [, b]) => {
      if (a.sortRank !== b.sortRank) return a.sortRank - b.sortRank;
      if (a.isUnitGroup && b.isUnitGroup && a.unitOrder !== b.unitOrder) {
        return a.unitOrder - b.unitOrder;
      }
      return a.titleAr.localeCompare(b.titleAr, 'ar');
    })
    .map(([key, bucket]) => {
      const sortedItems = [...bucket.items].sort(compareQuizzesNewestFirst);
      return {
        key,
        titleAr: bucket.titleAr,
        titleEn: bucket.titleEn,
        accent: bucket.accent,
        isUnitGroup: bucket.isUnitGroup,
        unitOrder: bucket.unitOrder,
        completedCount: sortedItems.filter((q) => q.isCompleted).length,
        items: sortedItems
      };
    });
}
