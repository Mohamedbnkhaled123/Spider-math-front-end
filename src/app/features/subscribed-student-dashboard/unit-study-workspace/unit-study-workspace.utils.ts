import { sanitizeEnglishText } from '../../../core/utils/bilingual-display.util';
import { curriculumHasTerms } from '../../../core/constants/curriculum-tree.constant';
import {
  LecturePdfAttachment,
  LessonLectureItem,
  UnitAssessmentItem
} from './unit-study-workspace.models';

/** Extracts normalized PDF attachments from a raw backend lecture document (opaque IDs preferred). */
export function extractLecturePdfAttachments(raw: any, fallbackTitle: string): LecturePdfAttachment[] {
  const defaultPrint = !!raw?.is_print_allowed;
  if (Array.isArray(raw?.pdf_materials) && raw.pdf_materials.length > 0) {
    return raw.pdf_materials
      .map((p: any, idx: number) => {
        const opaqueId = (p?.id?.toString() || p?._id?.toString() || '').trim();
        const fileId = (opaqueId || p?.storage_file_id || p?.google_drive_url || `pdf_${idx}`).trim();
        const isPrintAllowed =
          p?.isPrintAllowed !== undefined
            ? !!p.isPrintAllowed
            : p?.is_print_allowed !== undefined
              ? !!p.is_print_allowed
              : defaultPrint;
        return {
          id: (opaqueId || fileId || `pdf_${idx}`).trim(),
          title: (p?.title || '').trim() || `${fallbackTitle} (${idx + 1})`,
          fileId,
          isPrintAllowed
        };
      })
      .filter((item: LecturePdfAttachment) => Boolean(item.fileId));
  }
  const legacyId = (raw?.google_drive_pdf_id || '').trim();
  if (legacyId) {
    return [{ id: legacyId, title: fallbackTitle || 'PDF', fileId: legacyId, isPrintAllowed: defaultPrint }];
  }
  if (raw?.hasPdf === true && raw?.isAccessible !== false) {
    return [{ id: 'primary', title: fallbackTitle || 'PDF', fileId: 'primary', isPrintAllowed: defaultPrint }];
  }
  return [];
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
  if (lec.hasVideo !== undefined) return Boolean(lec.hasVideo);
  return Boolean(lec.encryptedVideoId || (lec.videoDurationSec && lec.videoDurationSec > 0));
}

/** Determines whether a lesson item contains PDF study materials. */
export function hasLessonPdfContent(lec: LessonLectureItem): boolean {
  if (lec.hasPdf !== undefined) return Boolean(lec.hasPdf);
  return Boolean(lec.googleDrivePdfFileId || (lec.pdfMaterials && lec.pdfMaterials.length > 0));
}

/** Maps a raw curriculum-contents lecture entry into a typed LessonLectureItem. */
export function mapRawLectureToLessonItem(
  l: any,
  idx: number,
  rawAssessments: ReadonlyArray<any>,
  isSubscribed: boolean
): LessonLectureItem {
  const linkedAsms = rawAssessments.filter(
    (a: any) =>
      (a.lecture_id && (a.lecture_id._id || a.lecture_id).toString() === l._id?.toString()) ||
      (a.lectureId && a.lectureId.toString() === l._id?.toString())
  );
  const linkedAsm = linkedAsms[0];
  const assessmentIds: string[] =
    Array.isArray(l.linked_assessment_ids) && l.linked_assessment_ids.length > 0
      ? l.linked_assessment_ids.map((id: any) => id.toString())
      : linkedAsms.map((a: any) => (a._id || a.id).toString());
  const assessmentId =
    l.linked_assessment_id ||
    l.assessmentId ||
    (linkedAsm ? linkedAsm._id || linkedAsm.id : undefined) ||
    assessmentIds[0];

  const hasVideo =
    l.hasVideo !== undefined
      ? Boolean(l.hasVideo)
      : !!(l.youtube_video_id || l.youtube_encrypted_id || l.youtube_url || l.encryptedVideoId || l.youtubeUrl);
  const pdfMaterials = extractLecturePdfAttachments(
    l,
    l.lecture_title_ar || l.title_ar || `Lecture ${idx + 1}`
  );
  const hasPdf =
    l.hasPdf !== undefined
      ? Boolean(l.hasPdf)
      : Boolean(pdfMaterials.length > 0 || l.google_drive_pdf_id);
  const durMinutes = hasVideo
    ? l.video_duration_sec
      ? Math.max(1, Math.round(l.video_duration_sec / 60))
      : l.duration_minutes || 0
    : 0;
  const durSec = hasVideo ? l.video_duration_sec || (durMinutes ? durMinutes * 60 : 0) : 0;
  const lockedByQuiz = Boolean(l.lockedByQuiz || l.lockReason === 'QUIZ_REQUIRED');
  const isAccessible = lockedByQuiz
    ? false
    : l.isAccessible !== undefined
      ? !!l.isAccessible
      : isSubscribed || !!l.is_free_trial || !!l.is_free || !!l.isFreeTrial || !!l.isFree;

  return {
    _id: l._id,
    order: l.order_index ?? idx + 1,
    titleAr: l.lecture_title_ar || l.title_ar,
    titleEn:
      (l.lecture_title_en || l.title_en || l.lecture_title_ar || l.title_ar || '').trim() ||
      `Lecture ${l.order_index ?? idx + 1}`,
    durationMinutes: durMinutes,
    videoDurationSec: durSec,
    hasVideo,
    hasPdf,
    encryptedVideoId: hasVideo
      ? l.youtube_video_id || l.youtube_encrypted_id || l.encryptedVideoId || ''
      : '',
    googleDrivePdfFileId: pdfMaterials[0]?.fileId || l.google_drive_pdf_id || '',
    pdfMaterials,
    isPrintAllowed:
      l.is_print_allowed !== undefined
        ? !!l.is_print_allowed
        : Boolean(pdfMaterials[0]?.isPrintAllowed ?? l.pdf_materials?.[0]?.is_print_allowed),
    watchPercentage: hasVideo ? l.watchPercentage || 0 : 0,
    isCompleted: !!l.isCompleted,
    hasAssessment: assessmentIds.length > 0 || !!assessmentId,
    assessmentId,
    assessmentIds,
    isAccessible,
    isFreeTrial: !!(l.is_free_trial || l.is_free || l.isFreeTrial || l.isFree),
    lockedByQuiz,
    lockReason:
      l.lockReason ?? (lockedByQuiz ? 'QUIZ_REQUIRED' : isAccessible ? null : 'SUBSCRIPTION_REQUIRED'),
    blockingAssessments: Array.isArray(l.blockingAssessments) ? l.blockingAssessments : []
  };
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

/** Maps a raw curriculum-contents assessment entry into a typed UnitAssessmentItem. */
export function mapRawAssessmentToUnitItem(
  a: any,
  rawLectures: ReadonlyArray<any>,
  isSubscribed: boolean
): UnitAssessmentItem {
  const matchedLec = rawLectures.find(
    (l: any) =>
      (a.lecture_id && (a.lecture_id._id || a.lecture_id).toString() === l._id?.toString()) ||
      (a.lectureId && a.lectureId.toString() === l._id?.toString())
  );
  const lectureIdStr = a.lecture_id
    ? (a.lecture_id._id || a.lecture_id).toString()
    : a.lectureId || null;
  const requiresPassToUnlockNext =
    a.requires_pass_to_unlock_next !== false && a.requiresPassToUnlockNext !== false;
  const hasUnlimitedAttempts =
    a.hasUnlimitedAttempts !== undefined
      ? !!a.hasUnlimitedAttempts
      : Boolean(lectureIdStr && requiresPassToUnlockNext);
  return {
    _id: a._id,
    lectureId: lectureIdStr,
    lectureTitle: matchedLec
      ? matchedLec.lecture_title_ar || matchedLec.title_ar || matchedLec.title
      : a.lecture_id?.lecture_title_ar || null,
    titleAr: a.title_ar,
    titleEn: sanitizeEnglishText(a.title_en, a.title_ar, 'Assessment'),
    assessmentType: a.assessment_type || 'QUIZ',
    totalPoints: a.total_points || 0,
    timeLimitMinutes: a.time_limit_minutes || 30,
    maxAttempts: a.max_attempts || 1,
    isFree: !!(a.is_free ?? a.isFree),
    isAccessible:
      a.isAccessible !== undefined
        ? !!a.isAccessible
        : isSubscribed || !!(a.is_free ?? a.isFree) || !!a.is_placement_test,
    requiresPassToUnlockNext,
    hasUnlimitedAttempts,
    availableFrom: a.available_from,
    availableUntil: a.available_until,
    studentAttemptStatus: a.studentAttemptStatus
  };
}

/** Normalizes opaque PDF attachment descriptors returned by /secure-playback. */
export function mapPlaybackPdfMaterials(rawList: ReadonlyArray<any>): LecturePdfAttachment[] {
  return rawList
    .map((p: any, idx: number) => {
      const opaqueId = (p?.id?.toString() || `pdf_${idx}`).trim();
      return {
        id: opaqueId,
        title: (p?.title || '').trim() || `PDF (${idx + 1})`,
        fileId: opaqueId,
        isPrintAllowed: !!p?.isPrintAllowed
      };
    })
    .filter((p) => Boolean(p.fileId));
}

/** Zero-pads numeric lesson order for compact badge display. */
export function formatLessonOrderBadge(order: number): string {
  return (order < 10 ? '0' : '') + order;
}

/**
 * Extracts a clean unit ID and optional fallback `lectureId` from a raw route parameter
 * that may contain an encoded query string (`unitId?lectureId=...`).
 */
export function parseUnitIdAndFallbackLecture(
  rawId: string | null
): { unitId: string; fallbackLectureId: string | null } {
  if (!rawId) return { unitId: '', fallbackLectureId: null };

  let unitId = rawId;
  let fallbackLectureId: string | null = null;

  if (rawId.includes('?') || /%3f/i.test(rawId)) {
    const matchIndex = rawId.includes('?') ? rawId.indexOf('?') : rawId.search(/%3f/i);
    unitId = rawId.substring(0, matchIndex);
    const rest = rawId.substring(matchIndex + (rawId[matchIndex] === '?' ? 1 : 3));

    try {
      const decoded = decodeURIComponent(rest);
      const match = decoded.match(/(?:^|[&?])lectureId=([^&]+)/);
      if (match?.[1]) fallbackLectureId = match[1];
    } catch {
      const match = rest.match(/lectureId(?:=|%3D)([^&%]+)/i);
      if (match?.[1]) fallbackLectureId = match[1];
    }
  }

  return { unitId, fallbackLectureId };
}

/**
 * Maps a raw `/units/:id/curriculum-contents` API payload into a normalized `UnitWorkspaceData`.
 */
export function mapUnitWorkspacePayload(
  res: { success?: boolean; data?: Record<string, unknown> },
  targetUnitId: string
): {
  unitId: string;
  serverNow: string | null;
  titleAr: string;
  titleEn: string;
  curriculum: string;
  gradeLevel: string;
  term: string;
  isSubscribed: boolean;
  accessScope?: 'FULL' | 'ASSESSMENTS_ONLY';
  lectures: LessonLectureItem[];
  assessments: UnitAssessmentItem[];
} {
  const data = (res?.data || {}) as Record<string, unknown>;
  const unit = (data['unit'] || {}) as Record<string, unknown>;
  const isSubscribed = Boolean(data['isSubscribed']);
  const accessScope = data['accessScope'] as 'FULL' | 'ASSESSMENTS_ONLY' | undefined;
  const rawLectures = Array.isArray(data['lectures']) ? data['lectures'] : [];
  const rawAssessments = Array.isArray(data['assessments']) ? data['assessments'] : [];

  const mappedLectures: LessonLectureItem[] = rawLectures
    .map((l, idx) => mapRawLectureToLessonItem(l, idx, rawAssessments, isSubscribed))
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));

  const mappedAssessments: UnitAssessmentItem[] = rawAssessments.map((a) =>
    mapRawAssessmentToUnitItem(a, rawLectures, isSubscribed)
  );

  const titleAr = String(unit['title_ar'] || '');
  const curriculum = String(unit['curriculum'] || 'EGYPTIAN');
  const gradeLevel = String(unit['grade_level'] || 'SEC_3');
  return {
    unitId: String(unit['_id'] || targetUnitId),
    serverNow: typeof data['serverNow'] === 'string' ? data['serverNow'] : null,
    titleAr,
    titleEn: sanitizeEnglishText(String(unit['title_en'] || ''), titleAr, 'Study Unit'),
    curriculum,
    gradeLevel,
    term: curriculumHasTerms(curriculum, gradeLevel) ? String(unit['academic_term'] || 'TERM_1') : '',
    isSubscribed,
    accessScope,
    lectures: mappedLectures,
    assessments: mappedAssessments
  };
}

/**
 * Filters out assessments already attached to a specific lecture so unit-level quizzes
 * never appear twice inside the workspace.
 */
export function filterGeneralUnitAssessments(
  lectures: ReadonlyArray<LessonLectureItem>,
  assessments: ReadonlyArray<UnitAssessmentItem>
): UnitAssessmentItem[] {
  const lectureIds = new Set(lectures.map((l) => l._id));
  const linkedIds = new Set<string>();
  for (const lec of lectures) {
    for (const id of lec.assessmentIds || []) linkedIds.add(id);
    if (lec.assessmentId) linkedIds.add(lec.assessmentId);
  }
  return assessments.filter((a) => {
    if (a.lectureId && lectureIds.has(a.lectureId)) return false;
    if (linkedIds.has(a._id)) return false;
    return true;
  });
}

/**
 * Applies quiz-lock metadata returned by a 403 `/secure-playback` error onto the target lecture.
 */
export function applyQuizLockToLectureList(
  lectures: ReadonlyArray<LessonLectureItem>,
  lectureId: string,
  blockingAssessments: unknown
): LessonLectureItem[] {
  return lectures.map((lec) =>
    lec._id === lectureId
      ? {
          ...lec,
          isAccessible: false,
          lockedByQuiz: true,
          lockReason: 'QUIZ_REQUIRED',
          blockingAssessments: Array.isArray(blockingAssessments)
            ? (blockingAssessments as LessonLectureItem['blockingAssessments'])
            : lec.blockingAssessments || []
        }
      : lec
  );
}
