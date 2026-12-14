import { LessonLectureItem, UnitAssessmentItem } from './unit-study-workspace.models';

/** Determines whether a lesson item contains video media. */
export function hasLessonVideoContent(lec: LessonLectureItem): boolean {
  return Boolean(lec.encryptedVideoId || (lec.videoDurationSec && lec.videoDurationSec > 0));
}

/** Resolves all assessments linked directly to a specific lecture item. */
export function resolveAssessmentsForLecture(
  lec: LessonLectureItem,
  allAssessments: ReadonlyArray<UnitAssessmentItem>
): UnitAssessmentItem[] {
  const byLecture = allAssessments.filter((a) => a.lectureId === lec._id);
  if (byLecture.length > 0) return byLecture;

  if (lec.assessmentIds && lec.assessmentIds.length > 0) {
    const idSet = new Set(lec.assessmentIds);
    const matched = allAssessments.filter((a) => idSet.has(a._id));
    if (matched.length > 0) return matched;
  }

  if (lec.assessmentId) {
    const single = allAssessments.find((a) => a._id === lec.assessmentId);
    if (single) return [single];
  }

  return [];
}

/** Zero-pads numeric lesson order for compact badge display. */
export function formatLessonOrderBadge(order: number): string {
  return (order < 10 ? '0' : '') + order;
}
