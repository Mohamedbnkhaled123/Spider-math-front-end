import { AcademicTermCode, CurriculumCode } from '@core/models';
import { AssessmentItem } from '../../assessment-studio/assessment-studio.models';

export type GradePreviewTab = 'LECTURES' | 'QUIZZES';
export type LecturePlayerMode = 'video' | 'pdf';

export interface GradePreviewLectureItem {
  readonly id: string;
  readonly unitId: string;
  readonly unitTitleAr: string;
  readonly unitTitleEn: string;
  readonly order: number;
  readonly titleAr: string;
  readonly titleEn: string;
  readonly hasVideo: boolean;
  readonly videoSource: string;
  readonly videoDurationSec: number;
  readonly durationMinutes: number;
  readonly pdfFileId: string;
  readonly isPrintAllowed: boolean;
  readonly isFree: boolean;
  readonly isPublished: boolean;
  readonly linkedAssessmentId: string | null;
}

export interface GradePreviewUnitGroup {
  readonly id: string;
  readonly order: number;
  readonly titleAr: string;
  readonly titleEn: string;
  readonly isPublished: boolean;
  readonly lectures: GradePreviewLectureItem[];
}

export interface GradePreviewQuizItem {
  readonly id: string;
  readonly unitId: string | null;
  readonly unitTitleAr: string;
  readonly unitTitleEn: string;
  readonly lectureId: string | null;
  readonly lectureTitleAr: string;
  readonly lectureTitleEn: string;
  readonly titleAr: string;
  readonly titleEn: string;
  readonly assessmentType: 'QUIZ' | 'HOMEWORK' | 'COMPREHENSIVE_EXAM';
  readonly isPlacementTest: boolean;
  readonly questionsCount: number;
  readonly durationMinutes: number;
  readonly isPublished: boolean;
  readonly isFree: boolean;
  readonly assessmentItem: AssessmentItem;
}

export interface GradeStudentPreviewData {
  readonly curriculum: CurriculumCode;
  readonly gradeLevel: string;
  readonly term: AcademicTermCode;
  readonly units: GradePreviewUnitGroup[];
  readonly quizzes: GradePreviewQuizItem[];
}

export function hasLecturePdf(lecture: Pick<GradePreviewLectureItem, 'pdfFileId'>): boolean {
  return Boolean(lecture.pdfFileId && lecture.pdfFileId.trim().length > 0);
}

export function hasLectureVideo(
  lecture: Pick<GradePreviewLectureItem, 'hasVideo' | 'videoSource'>
): boolean {
  return Boolean(lecture.hasVideo || (lecture.videoSource && lecture.videoSource.trim().length > 0));
}

export function resolveDefaultPlayerMode(
  lecture: Pick<GradePreviewLectureItem, 'hasVideo' | 'videoSource' | 'pdfFileId'>
): LecturePlayerMode {
  if (hasLectureVideo(lecture)) return 'video';
  return 'pdf';
}

function scoreQuestionsRichness(asm: AssessmentItem): number {
  return (asm.questions || []).reduce((score, q) => {
    let next = score + 10;
    if (q.youtubeSolutionUrl) next += 2;
    if (q.explanationAr) next += 1;
    if (q.acceptedAnswers && q.acceptedAnswers.length > 0) next += 1;
    if (q.questionImageUrl) next += 1;
    return next;
  }, 0);
}

/**
 * Merges unit-level and grade-level assessments without duplicates, preserving the richest
 * item (non-empty questions, solution links, explanations, and unit/lecture metadata) for each ID.
 */
export function mergeGradePreviewQuizzes(
  primaryItems: readonly GradePreviewQuizItem[],
  secondaryItems: readonly GradePreviewQuizItem[]
): GradePreviewQuizItem[] {
  const byId = new Map<string, GradePreviewQuizItem>();

  const upsert = (item: GradePreviewQuizItem): void => {
    if (!item.id) return;
    const existing = byId.get(item.id);
    if (!existing) {
      byId.set(item.id, item);
      return;
    }

    const useIncomingQuestions =
      scoreQuestionsRichness(item.assessmentItem) > scoreQuestionsRichness(existing.assessmentItem);
    const baseItem = useIncomingQuestions ? item.assessmentItem : existing.assessmentItem;
    const supplementalItem = useIncomingQuestions ? existing.assessmentItem : item.assessmentItem;
    const supplementalById = new Map(
      (supplementalItem.questions || []).map((q) => [q.id, q])
    );

    const enrichedQuestions = (baseItem.questions || []).map((q, idx) => {
      const sup = supplementalById.get(q.id) || supplementalItem.questions?.[idx];
      if (!sup) return q;
      return {
        ...q,
        youtubeSolutionUrl: q.youtubeSolutionUrl || sup.youtubeSolutionUrl || null,
        explanationAr: q.explanationAr || sup.explanationAr || '',
        acceptedAnswers:
          q.acceptedAnswers && q.acceptedAnswers.length > 0
            ? q.acceptedAnswers
            : sup.acceptedAnswers
      };
    });

    byId.set(item.id, {
      ...existing,
      unitId: existing.unitId || item.unitId,
      unitTitleAr: existing.unitTitleAr || item.unitTitleAr,
      unitTitleEn: existing.unitTitleEn || item.unitTitleEn,
      lectureId: existing.lectureId || item.lectureId,
      lectureTitleAr: existing.lectureTitleAr || item.lectureTitleAr,
      lectureTitleEn: existing.lectureTitleEn || item.lectureTitleEn,
      titleAr: existing.titleAr || item.titleAr,
      titleEn: existing.titleEn || item.titleEn,
      isPlacementTest: existing.isPlacementTest || item.isPlacementTest,
      questionsCount: Math.max(existing.questionsCount, item.questionsCount),
      durationMinutes: existing.durationMinutes || item.durationMinutes,
      isPublished: existing.isPublished || item.isPublished,
      isFree: existing.isFree || item.isFree,
      assessmentItem: {
        ...baseItem,
        questions: enrichedQuestions,
        unitId: baseItem.unitId || existing.unitId || item.unitId,
        lectureId: baseItem.lectureId || existing.lectureId || item.lectureId,
        unitTitle: baseItem.unitTitle || existing.unitTitleAr || item.unitTitleAr || null,
        lectureTitle: baseItem.lectureTitle || existing.lectureTitleAr || item.lectureTitleAr || null
      }
    });
  };

  primaryItems.forEach(upsert);
  secondaryItems.forEach(upsert);

  return Array.from(byId.values());
}
