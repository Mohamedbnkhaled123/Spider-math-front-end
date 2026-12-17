import {
  LecturePdfAttachment,
  LessonLectureItem,
  UnitAssessmentItem
} from './unit-study-workspace.models';

/** Extracts normalized PDF attachments from a raw backend lecture document. */
export function extractLecturePdfAttachments(raw: any, fallbackTitle: string): LecturePdfAttachment[] {
  const defaultPrint = !!raw?.is_print_allowed;
  if (Array.isArray(raw?.pdf_materials) && raw.pdf_materials.length > 0) {
    return raw.pdf_materials
      .map((p: any, idx: number) => {
        const fileId = (p?.storage_file_id || p?.google_drive_url || p?._id?.toString() || '').trim();
        return {
          id: (p?._id?.toString() || fileId || `pdf_${idx}`).trim(),
          title: (p?.title || '').trim() || `${fallbackTitle} (${idx + 1})`,
          fileId,
          isPrintAllowed: p?.is_print_allowed !== undefined ? !!p.is_print_allowed : defaultPrint
        };
      })
      .filter((item: LecturePdfAttachment) => Boolean(item.fileId));
  }
  const legacyId = (raw?.google_drive_pdf_id || '').trim();
  return legacyId
    ? [{ id: legacyId, title: fallbackTitle || 'PDF', fileId: legacyId, isPrintAllowed: defaultPrint }]
    : [];
}

/** Resolves the currently active PDF attachment for a lecture. */
export function resolveActivePdfAttachment(
  lec: LessonLectureItem | null,
  selectedFileId: string
): LecturePdfAttachment | null {
  if (!lec) return null;
  const list = lec.pdfMaterials || [];
  if (list.length > 0) {
    return list.find((p) => p.fileId === selectedFileId || p.id === selectedFileId) ?? list[0];
  }
  if (lec.googleDrivePdfFileId) {
    return {
      id: lec.googleDrivePdfFileId,
      title: lec.titleAr || lec.titleEn || 'PDF',
      fileId: lec.googleDrivePdfFileId,
      isPrintAllowed: lec.isPrintAllowed
    };
  }
  return null;
}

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
