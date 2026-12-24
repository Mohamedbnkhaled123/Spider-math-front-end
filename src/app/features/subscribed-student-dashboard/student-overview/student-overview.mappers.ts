import { sanitizeEnglishText as cleanEnglishText } from '../../../core/utils/bilingual-display.util';
import {
  AcademicTermCode,
  CurriculumTrackTermMeta,
  curriculumHasTerms
} from '../../../core/constants/curriculum-tree.constant';
import { formatLocalDateTimeWithZone } from '../../../shared/utils/format-date.util';
import {
  EnrolledUnitSummary,
  StudentCompletedGradeItem,
  StudentDueQuizItem,
  StudentLectureItem
} from './student-overview.models';

export function isInProgressSubmission(sub: StudentCompletedGradeItem | any): boolean {
  return Boolean(
    sub &&
      (sub.isInProgress === true ||
        sub.status === 'IN_PROGRESS' ||
        sub.syncQueueStatus === 'IN_PROGRESS' ||
        sub.sync_queue_status === 'IN_PROGRESS')
  );
}

export function resolveInitialStudentTerm(
  user: { curriculum?: string | null; grade_level?: string | null; academic_term?: string | null } | null | undefined,
  tracks?: readonly CurriculumTrackTermMeta[]
): AcademicTermCode | null {
  if (!curriculumHasTerms(user?.curriculum || 'EGYPTIAN', user?.grade_level || 'SEC_3', tracks)) {
    return null;
  }
  return (user?.academic_term as AcademicTermCode) || 'TERM_1';
}

export function mapApiUnitsToSummaries(
  rawApiUnits: ReadonlyArray<any>,
  tracks?: readonly CurriculumTrackTermMeta[]
): EnrolledUnitSummary[] {
  const hasExplicitSubFlags = rawApiUnits.some((u: any) => typeof u?.isSubscribed === 'boolean');
  const apiUnits = hasExplicitSubFlags
    ? rawApiUnits.filter((u: any) => u.isSubscribed === true)
    : rawApiUnits;

  return apiUnits
    .map((u: any, idx: number): EnrolledUnitSummary => ({
      _id: u._id,
      order: u.order_index ?? u.order ?? idx + 1,
      titleAr: u.title_ar,
      titleEn: u.title_en || '',
      descriptionAr: u.description_ar || '',
      descriptionEn: u.description_en || '',
      type: u.package_type || 'STUDY_UNIT',
      curriculum: u.curriculum,
      gradeLevel: u.grade_level,
      term: curriculumHasTerms(u.curriculum, u.grade_level, tracks)
        ? ((u.academic_term || 'TERM_1') as AcademicTermCode)
        : null,
      totalLectures: u.lectures_count || 0,
      completedLectures: 0,
      completionPercentage: 0,
      totalQuizzes: u.quizzes_count || 0,
      completedQuizzes: 0,
      accessScope: u.accessScope || (u.access_scope ?? 'FULL'),
      isActive: u.isSubscribed !== undefined ? !!u.isSubscribed : true
    }))
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
}

export function mapUnitLecturesFromContents(
  unit: EnrolledUnitSummary,
  rawLectures: ReadonlyArray<any>
): Array<StudentLectureItem & { order: number }> {
  return rawLectures
    .map((lec: any, idx: number) => {
      const hasVideo =
        lec.hasVideo !== undefined
          ? Boolean(lec.hasVideo)
          : !!(
              lec.youtube_video_id ||
              lec.youtube_encrypted_id ||
              lec.youtube_url ||
              lec.youtubeUrl ||
              lec.encryptedVideoId
            );
      const hasPdf =
        lec.hasPdf !== undefined
          ? Boolean(lec.hasPdf)
          : !!(
              lec.google_drive_pdf_id ||
              lec.googleDrivePdfFileId ||
              (Array.isArray(lec.pdf_materials) && lec.pdf_materials.length > 0)
            );
      const pdfPagesCount = Array.isArray(lec.pdf_materials)
        ? lec.pdf_materials.reduce((sum: number, item: any) => sum + (Number(item?.pages_count) || 0), 0)
        : 0;
      const durMinutes = hasVideo
        ? (lec.video_duration_sec ? Math.max(1, Math.round(lec.video_duration_sec / 60)) : 0)
        : 0;
      const lecId = (lec._id || lec.id)?.toString();
      return {
        id: lecId,
        order: lec.order_index ?? lec.order ?? idx + 1,
        unitId: unit._id,
        unitTitleAr: unit.titleAr,
        unitTitleEn: cleanEnglishText(unit.titleEn, unit.titleAr, 'Course Unit'),
        titleAr: lec.lecture_title_ar || lec.title_ar,
        titleEn:
          (lec.lecture_title_en || lec.title_en || lec.lecture_title_ar || lec.title_ar || '').trim() ||
          `Lecture ${lec.order_index ?? idx + 1}`,
        hasVideo,
        hasPdf,
        pdfPagesCount,
        durationMinutes: durMinutes,
        videoDurationSec: hasVideo ? (lec.video_duration_sec || durMinutes * 60) : 0,
        isWatched: !!lec.isCompleted,
        watchProgressPercentage: hasVideo ? (lec.watchPercentage || 0) : (lec.isCompleted ? 100 : 0),
        xpReward: lec.xp_reward_on_complete || 50,
        actionUrl: lecId ? `/student/units/${unit._id}?lectureId=${lecId}` : `/student/units/${unit._id}`
      };
    })
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
}

export function buildDueQuizzesList(
  rawList: ReadonlyArray<any>,
  allSubs: ReadonlyArray<StudentCompletedGradeItem>,
  now: Date = new Date()
): StudentDueQuizItem[] {
  if (!Array.isArray(rawList) || rawList.length === 0) {
    return [];
  }

  const completedMap = new Map<string, StudentCompletedGradeItem>();
  const completedAttemptsMap = new Map<string, number>();
  const inProgressMap = new Map<string, StudentCompletedGradeItem>();

  allSubs.forEach((c) => {
    if (isInProgressSubmission(c)) {
      if (c.assessmentId && !inProgressMap.has(c.assessmentId)) {
        inProgressMap.set(c.assessmentId, c);
      }
      return;
    }
    if (c.assessmentId) {
      if (!completedMap.has(c.assessmentId)) completedMap.set(c.assessmentId, c);
      completedAttemptsMap.set(c.assessmentId, (completedAttemptsMap.get(c.assessmentId) || 0) + 1);
    }
    if (c.id && !completedMap.has(c.id)) completedMap.set(c.id, c);
  });

  return rawList.map((asm: any) =>
    mapDueQuizItem(asm, inProgressMap, completedMap, completedAttemptsMap, now)
  );
}

function mapDueQuizItem(
  asm: any,
  inProgressMap: Map<string, StudentCompletedGradeItem>,
  completedMap: Map<string, StudentCompletedGradeItem>,
  completedAttemptsMap: Map<string, number>,
  now: Date
): StudentDueQuizItem {
  const inProgressMatch = inProgressMap.get(asm._id);
  const match = completedMap.get(asm._id);
  const completedAttemptsCount = completedAttemptsMap.get(asm._id) || (match ? 1 : 0);
  const maxAttempts = asm.max_attempts || asm.maxAttempts || 1;
  const canRetake = match ? completedAttemptsCount < maxAttempts : false;

  let dueDateAr = asm.time_limit_minutes ? `${asm.time_limit_minutes} دقيقة` : 'متاح للحل الآن';
  let dueDateEn = asm.time_limit_minutes ? `${asm.time_limit_minutes} min` : 'Available now';
  let isUrgent = false;
  let canStart = true;
  let statusNote: string | undefined;
  let statusNoteEn: string | undefined;

  if (inProgressMatch) {
    dueDateAr = 'قيد الحل — اضغط للاستكمال';
    dueDateEn = 'In Progress — Resume';
    statusNote = 'لديك محاولة مفتوحة لم تُسلّم بعد';
    statusNoteEn = 'You have an active attempt in progress';
  } else if (match) {
    canStart = canRetake;
    dueDateAr = canRetake
      ? `متاح إعادة المحاولة (${completedAttemptsCount} / ${maxAttempts})`
      : 'تم التسليم بنجاح';
    dueDateEn = canRetake
      ? `Retake available (${completedAttemptsCount} / ${maxAttempts})`
      : 'Submitted Successfully';
    const isLockedMatch = Boolean(match.isResultLocked || match.status === 'RESULT_LOCKED');
    const isPendingMatch =
      !isLockedMatch &&
      (match.status === 'PENDING_REVIEW' ||
        match.score === null ||
        match.score === undefined ||
        (match as any).isPending);
    statusNote = isLockedMatch
      ? 'تم التسليم — النتيجة محجوبة حتى موعد الإعلان'
      : isPendingMatch
        ? 'تم التسليم — في انتظار التصحيح اليدوي'
        : `تم التسليم — الدرجة: ${match.score} / ${match.maxScore}`;
    statusNoteEn = isLockedMatch
      ? 'Submitted — Result locked until reveal'
      : isPendingMatch
        ? 'Submitted — Pending manual grading'
        : `Submitted — Score: ${match.score} / ${match.maxScore}`;
  } else {
    if (asm.available_until) {
      const untilDate = new Date(asm.available_until);
      const diffMs = untilDate.getTime() - now.getTime();
      const diffHours = diffMs / (1000 * 60 * 60);
      if (diffMs < 0) {
        dueDateAr = 'انتهى موعد التسليم';
        dueDateEn = 'Deadline passed';
        canStart = false;
        statusNote = 'انتهى الوقت المحدد لهذا الكويز';
        statusNoteEn = 'Time window has closed for this quiz';
      } else if (diffHours <= 24) {
        isUrgent = true;
        const hoursLeft = Math.max(1, Math.round(diffHours));
        dueDateAr = `ينتهي خلال ${hoursLeft} ساعة`;
        dueDateEn = `Ends in ${hoursLeft}h`;
      } else {
        dueDateAr = `متاح حتى ${formatLocalDateTimeWithZone(asm.available_until, true, { includeZone: true })}`;
        dueDateEn = `Available until ${formatLocalDateTimeWithZone(asm.available_until, false, { includeZone: true })}`;
      }
    }
    if (asm.available_from) {
      const fromDate = new Date(asm.available_from);
      if (now < fromDate) {
        dueDateAr = `يبدأ: ${formatLocalDateTimeWithZone(asm.available_from, true, { includeZone: true })}`;
        dueDateEn = `Starts: ${formatLocalDateTimeWithZone(asm.available_from, false, { includeZone: true })}`;
        canStart = false;
        statusNote = 'لم يحن موعد الكويز';
        statusNoteEn = 'Not open yet';
      }
    }
  }

  let categoryType: 'LECTURE_QUIZ' | 'HOMEWORK' | 'COMPREHENSIVE_EXAM' | 'GENERAL_QUIZ' = 'LECTURE_QUIZ';
  let categoryLabelAr = 'كويز درس';
  let categoryLabelEn = 'Lesson Quiz';
  let unitTitleAr = asm.unit_package_id?.title_ar || asm.unit_package_id?.title_en || 'كويز درس الوحدة';
  let unitTitleEn = cleanEnglishText(asm.unit_package_id?.title_en, asm.unit_package_id?.title_ar, 'Lesson Quiz');

  if (asm.assessment_type === 'COMPREHENSIVE_EXAM' || asm.category === 'FULL_EXAM') {
    categoryType = 'COMPREHENSIVE_EXAM';
    categoryLabelAr = 'امتحان شامل';
    categoryLabelEn = 'Comprehensive Exam';
    unitTitleAr = 'امتحان شامل للمرحلة';
    unitTitleEn = 'Comprehensive Exam';
  } else if (asm.assessment_type === 'HOMEWORK' || asm.category === 'HOMEWORK') {
    categoryType = 'HOMEWORK';
    categoryLabelAr = 'واجب منزلي';
    categoryLabelEn = 'Homework';
    unitTitleAr = asm.unit_package_id?.title_ar || asm.unit_package_id?.title_en || 'واجب الوحدة';
    unitTitleEn = cleanEnglishText(asm.unit_package_id?.title_en, asm.unit_package_id?.title_ar, 'Unit Homework');
  } else if (!asm.unit_package_id && !asm.lecture_id) {
    categoryType = 'GENERAL_QUIZ';
    categoryLabelAr = 'كويز عام';
    categoryLabelEn = 'General Quiz';
    unitTitleAr = 'كويز عام للمرحلة';
    unitTitleEn = 'General Quiz';
  }

  const rawLectureId = asm.lecture_id?._id || asm.lecture_id || asm.lectureId;
  const lectureId = rawLectureId ? String(rawLectureId) : undefined;
  const rawUnitId = asm.unit_package_id?._id || asm.unit_package_id || asm.unitId;
  const unitId = rawUnitId ? String(rawUnitId) : undefined;

  return {
    id: asm._id,
    lectureId,
    unitId,
    titleAr: asm.title_ar,
    titleEn: cleanEnglishText(asm.title_en, asm.title_ar, categoryLabelEn),
    unitTitleAr,
    unitTitleEn,
    categoryType,
    categoryLabelAr,
    categoryLabelEn,
    questionsCount: asm.questionsCount ?? asm.questions_count ?? asm.questions?.length ?? 0,
    totalPoints:
      asm.total_points ||
      asm.totalPoints ||
      (asm.questions?.length
        ? asm.questions.reduce((sum: number, q: any) => sum + (Number(q.points) || 1), 0)
        : 20),
    xpReward: asm.xp_reward || 50,
    dueDateAr,
    dueDateEn,
    isUrgent,
    canStart,
    statusNote,
    statusNoteEn,
    assessmentUrl: `/student/assessments/${asm._id}`,
    isCompleted: !inProgressMatch && !!match,
    isInProgress: !!inProgressMatch,
    submissionId: inProgressMatch
      ? inProgressMatch.submissionId || inProgressMatch.id
      : match
        ? match.submissionId || match.id
        : undefined,
    score: !inProgressMatch && match && !match.isResultLocked && match.status !== 'RESULT_LOCKED' ? match.score : undefined,
    isPending:
      !inProgressMatch && match
        ? match.isPending || match.status === 'PENDING_REVIEW' || match.score === null
        : false,
    isResultLocked:
      !inProgressMatch && match
        ? Boolean(match.isResultLocked || match.status === 'RESULT_LOCKED')
        : false,
    resultLockedUntil:
      !inProgressMatch && match ? (match.resultLockedUntil || (match as any).result_locked_until || null) : null,
    maxScore: !inProgressMatch && match ? match.maxScore : undefined,
    feedbackUrl:
      !inProgressMatch && match
        ? match.feedbackUrl || `/student/submissions/${match.submissionId || match.id}/feedback`
        : undefined,
    maxAttempts,
    completedAttemptsCount,
    canRetake: !inProgressMatch && canRetake
  };
}
