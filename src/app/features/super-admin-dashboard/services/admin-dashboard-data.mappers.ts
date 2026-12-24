import { mapBackendExtractionSource } from '@core/models';
import { curriculumHasTerms } from '../../../core/constants/curriculum-tree.constant';
import {
  AssessmentAdminItem,
  LeadAdminItem,
  LectureAdminItem,
  PendingDeviceRequest,
  PendingEssayGrading,
  StudentAdminSummary,
  UnitPackageAdminItem
} from '../super-admin-dashboard.models';

export { DEFAULT_ADMIN_CMS_CONFIG, normalizeAdminCmsConfig } from './admin-cms-config.mapper';

export interface HydratedUnitContents {
  lectures: LectureAdminItem[];
  assessments: AssessmentAdminItem[];
}

export function normalizeLeadStatus(raw: unknown): 'NEW' | 'CONTACTED' | 'REGISTERED' {
  const val = String(raw || '').toUpperCase();
  if (val === 'CONTACTED_WHATSAPP' || val === 'CONTACTED') return 'CONTACTED';
  if (val === 'CONVERTED_SUBSCRIBER' || val === 'REGISTERED') return 'REGISTERED';
  return 'NEW';
}

export function mapDeviceRequestItem(d: any, activeLocale: string): PendingDeviceRequest {
  return {
    id: d._id,
    studentName: d.full_name,
    haCode: d.student_code,
    curriculum: d.curriculum || 'المنهج المصري',
    deviceInfo: d.pending_device_req?.device_type || 'Windows PC',
    ipAddress: d.pending_device_req?.ip_address || '127.0.0.1',
    requestedAt: new Date(d.pending_device_req?.requested_at || d.createdAt).toLocaleTimeString(
      activeLocale
    ),
    status: d.pending_device_req?.status || 'PENDING'
  };
}

export function mapUnitPackageItem(
  u: any,
  idx: number,
  existingUnits: UnitPackageAdminItem[],
  cachedUnits: UnitPackageAdminItem[] | null
): UnitPackageAdminItem {
  const existing =
    existingUnits.find((curr) => curr.id === u._id) ||
    cachedUnits?.find((c) => c.id === u._id);
  return {
    id: u._id,
    order: u.order_index ?? idx + 1,
    titleAr: u.title_ar,
    titleEn: u.title_en || '',
    curriculum: u.curriculum,
    gradeLevel: u.grade_level,
    term: curriculumHasTerms(u.curriculum, u.grade_level)
      ? u.academic_term || u.term || 'TERM_1'
      : null,
    type: u.package_type || 'STUDY_UNIT',
    isPublished: !!u.is_published,
    priceEgp: u.price_egp || 0,
    originalPriceEgp: u.original_price_egp || null,
    discountPercentage: u.discount_percentage || null,
    isDiscounted: !!(
      u.is_discounted ||
      (u.original_price_egp && u.original_price_egp > u.price_egp)
    ),
    lectures: existing?.lectures || [],
    assessments: existing?.assessments || []
  };
}

export function mapUnitCurriculumContents(data: any, unitId: string): HydratedUnitContents {
  const lectures: LectureAdminItem[] = (data.lectures || [])
    .map((l: any, idx: number) => {
      const hasVideo = Boolean(
        l.youtube_url || l.encrypted_video_id || l.youtube_video_id || l.youtube_encrypted_id
      );
      return {
        id: l._id || l.id,
        order: idx + 1,
        titleAr: l.lecture_title_ar || l.title_ar || l.title || 'محاضرة ' + (idx + 1),
        titleEn:
          l.lecture_title_en ||
          l.title_en ||
          l.lecture_title_ar ||
          l.title_ar ||
          l.title ||
          'Lecture ' + (idx + 1),
        youtubeUrl: l.youtube_url || '',
        encryptedVideoId: l.encrypted_video_id || l.youtube_video_id || '',
        googleDrivePdfFileId: l.google_drive_pdf_id || l.pdf_drive_file_id || l.pdf_materials?.[0]?.storage_file_id || '',
        pdfMaterials: Array.isArray(l.pdf_materials) && l.pdf_materials.length > 0
          ? l.pdf_materials.map((p: any) => ({
              id: p._id?.toString(),
              title: p.title || '',
              fileId: p.storage_file_id || p.google_drive_url || '',
              isPrintAllowed: p.is_print_allowed !== undefined ? !!p.is_print_allowed : !!l.is_print_allowed
            }))
          : (l.google_drive_pdf_id || l.pdf_drive_file_id)
            ? [{ title: '', fileId: l.google_drive_pdf_id || l.pdf_drive_file_id, isPrintAllowed: !!l.is_print_allowed }]
            : [],
        isPrintAllowed: !!l.is_print_allowed,
        durationMinutes: hasVideo
          ? (l.video_duration_sec ? Math.round(l.video_duration_sec / 60) : l.duration_minutes || 0)
          : 0,
        isFree: !!(l.is_free ?? l.isFree ?? l.is_free_trial),
        isFreeTrial: !!(l.is_free ?? l.isFree ?? l.is_free_trial),
        xpReward: l.xp_reward_on_complete ?? null,
        hasAssessment: !!(l.hasAssessment || l.linked_assessment_id),
        assessmentId: l.linked_assessment_id || l.assessmentId || null
      };
    })
    .sort((a: LectureAdminItem, b: LectureAdminItem) => (a.order ?? 0) - (b.order ?? 0));

  const assessments: AssessmentAdminItem[] = (data.assessments || []).map((a: any) => {
    let fromIso: string | null = null;
    let untilIso: string | null = null;
    try {
      if (a.available_from || a.availableFrom) {
        const d = new Date(a.available_from || a.availableFrom);
        fromIso = !isNaN(d.getTime()) ? d.toISOString() : null;
      }
      if (a.available_until || a.availableUntil) {
        const d = new Date(a.available_until || a.availableUntil);
        untilIso = !isNaN(d.getTime()) ? d.toISOString() : null;
      }
    } catch {}
    return {
      id: a._id || a.id,
      unitId,
      lectureId: a.lecture_id
        ? (a.lecture_id._id || a.lecture_id).toString()
        : a.lectureId || null,
      titleAr: a.title_ar || a.titleAr || '',
      titleEn: a.title_en || a.titleEn || a.title_ar || a.titleAr || '',
      type: a.assessment_type || a.type || 'QUIZ',
      calculatorType: a.graph_calculator || a.calculator_mode || a.calculatorType || 'NONE',
      durationMinutes: a.time_limit_minutes || a.duration_minutes || 20,
      isMultiModule: !!(a.is_multi_module ?? a.isMultiModule),
      module1TimeMinutes: a.module_1_time_minutes ?? a.module1TimeMinutes ?? 35,
      module2TimeMinutes: a.module_2_time_minutes ?? a.module2TimeMinutes ?? 35,
      passPercentage: a.pass_percentage ?? a.passPercentage ?? 60,
      maxAttempts:
        a.max_attempts ??
        a.maxAttempts ??
        ((a.assessment_type || a.type) === 'HOMEWORK' ? 5 : 3),
      availableFrom: fromIso,
      availableUntil: untilIso,
      isScheduled: !!(fromIso || untilIso),
      isPublished: a.is_published !== undefined ? !!a.is_published : true,
      isPlacementTest: !!(a.is_placement_test ?? a.isPlacementTest),
      isFree: !!(a.is_free ?? a.isFree),
      xpReward: a.xp_reward ?? a.xpReward ?? null,
      referenceSheetUrl: a.reference_sheet_url || a.referenceSheetUrl || null,
      extractionSource: mapBackendExtractionSource(a.extraction_source || a.extractionSource),
      requiresTeacherReview: !!(a.requires_teacher_review ?? a.requiresTeacherReview),
      requiresPassToUnlockNext:
        a.requires_pass_to_unlock_next !== false && a.requiresPassToUnlockNext !== false,
      submissionsCount: a.submissions_count || 0,
      questions: (a.questions || []).map((q: any, idx: number) => ({
        id: q._id || `q_${idx}`,
        order: q.order_index || q.order || idx + 1,
        type:
          q.question_type === 'ESSAY_PHOTO' || q.question_type === 'ESSAY'
            ? 'ESSAY'
            : q.question_type === 'INPUT_TEXT'
              ? 'INPUT_TEXT'
              : 'MCQ',
        textAr: q.question_text || q.text_ar || q.textAr || '',
        questionImageUrl: q.question_image_url || q.questionImageUrl || null,
        options: q.options || [],
        ...(Array.isArray(q.option_image_urls || q.optionImageUrls) &&
        (q.option_image_urls || q.optionImageUrls).some(Boolean)
          ? {
              optionImageUrls: (q.option_image_urls || q.optionImageUrls).map((u: unknown) =>
                typeof u === 'string' && u.trim() ? u.trim() : null
              )
            }
          : {}),
        correctOptionIndex: q.correct_option_index ?? 0,
        acceptedAnswers: q.accepted_answers || q.acceptedAnswers || [],
        points: q.points || 5,
        moduleIndex: (q.module_index as 1 | 2) || (q.moduleIndex as 1 | 2) || 1,
        explanationAr: q.model_answer_text || q.explanation_ar || q.explanationAr || '',
        youtubeSolutionUrl: q.youtube_solution_url || q.youtubeSolutionUrl || null
      }))
    };
  });

  return { lectures, assessments };
}

export function mapLeadItem(l: any, activeLocale: string): LeadAdminItem {
  return {
    id: l._id,
    fullName: l.full_name || 'طالب جديد',
    studentPhone: l.phone || l.student_phone || l.phone_number || '',
    parentPhone: l.parent_phone || '',
    curriculum: l.curriculum || 'EGYPTIAN',
    gradeLevel: l.grade_level || '—',
    governorate: l.governorate || 'القاهرة',
    placementScore:
      l.placement_score_pct ??
      l.placement_test_attempt_id?.score_percentage ??
      l.placement_score ??
      l.score ??
      0,
    status: normalizeLeadStatus(l.lead_status || l.status),
    createdAt: new Date(l.createdAt || Date.now()).toLocaleDateString(activeLocale)
  };
}

export function mapStudentSummaryItem(u: any): StudentAdminSummary {
  const role = (u.role || 'STUDENT') as 'STUDENT' | 'PARENT';
  let roleCurriculum = u.curriculum || 'المصري';
  let roleGrade = u.grade_level || '—';
  let defaultCode = u.student_code || (u.is_profile_completed === false ? 'قيد التسجيل' : '—');

  if (role === 'PARENT') {
    roleCurriculum = 'حساب ولي أمر';
    roleGrade = 'متابعة الأبناء';
    defaultCode = '—';
  }

  const studentAvatar = u.avatar_url || u.avatarUrl || u.avatar || undefined;
  return {
    id: u._id,
    name: u.full_name || (role === 'PARENT' ? 'ولي أمر' : 'طالب مسجل'),
    avatarUrl: studentAvatar,
    avatar_url: studentAvatar,
    role,
    haCode: defaultCode,
    email: u.email,
    phone: u.phone,
    parentPhone: u.parent_phone,
    curriculum: roleCurriculum,
    gradeLevel: roleGrade,
    academicTerm: curriculumHasTerms(roleCurriculum, roleGrade)
      ? ((u.academic_term || u.academicTerm || 'TERM_1') as 'TERM_1' | 'TERM_2')
      : null,
    country: u.country || 'EG',
    isArchived: !!(u.is_archived ?? u.isArchived),
    archivedAt: u.archived_at || u.archivedAt || null,
    graduationStatus: u.graduation_status || u.graduationStatus || 'ACTIVE',
    graduatedFromGrade: u.graduated_from_grade || u.graduatedFromGrade || null,
    graduatedAt: u.graduated_at || u.graduatedAt || null,
    hasActiveSubscription: !!u.has_active_subscription,
    subscriptionStatus: u.has_active_subscription ? 'ACTIVE' : 'CANCELLED',
    totalXp: u.total_xp || 0,
    approvedDevices: Array.isArray(u.approved_devices) ? u.approved_devices.length : 0,
    approvedDevicesList: Array.isArray(u.approved_devices)
      ? u.approved_devices.map((d: any) => ({
          deviceUuid: d.device_uuid || '',
          deviceType: d.device_type || 'WEB',
          browserInfo: d.browser_info || 'Unknown Browser',
          ipAddress: d.ip_address || '',
          approvedAt: d.approved_at || null
        }))
      : [],
    isLocked: u.account_lock_status === 'LOCKED',
    isLeaderboardHidden: !!u.is_leaderboard_hidden,
    isProfileCompleted: u.is_profile_completed ?? !!u.student_code,
    lastSeenAt: u.last_seen_at || u.lastSeenAt || null,
    isOnline: !!(u.is_online ?? u.isOnline),
    createdAt: u.createdAt
  };
}

export function mapPendingSubmissionItems(
  rawSubmissions: any[],
  activeLocale: string
): PendingEssayGrading[] {
  return rawSubmissions.map((s) => {
    const assessmentObj = typeof s.assessment_id === 'object' ? s.assessment_id : null;
    const questionsList: any[] = Array.isArray(assessmentObj?.questions)
      ? assessmentObj.questions
      : [];
    const essayQuestions = questionsList.filter((q: any) => {
      const qType = (q?.question_type || q?.type || '').toUpperCase();
      return qType === 'ESSAY_PHOTO' || qType === 'ESSAY';
    });
    const firstEssayIdx = questionsList.findIndex((q: any) => {
      const qType = (q?.question_type || q?.type || '').toUpperCase();
      return qType === 'ESSAY_PHOTO' || qType === 'ESSAY';
    });
    const targetQuestion = firstEssayIdx >= 0 ? questionsList[firstEssayIdx] : questionsList[0];
    const resolvedQuestionNum = firstEssayIdx >= 0 ? firstEssayIdx + 1 : 1;
    const resolvedQuestionText =
      (targetQuestion?.question_text || targetQuestion?.text_ar || targetQuestion?.textAr || '').trim() ||
      assessmentObj?.title_ar ||
      s.assessment_title ||
      'مسألة مقالية بانتظار التصحيح اليدوي';
    const resolvedEssayMaxScore =
      essayQuestions.length > 0
        ? essayQuestions.reduce((sum: number, q: any) => sum + (Number(q.points) || 1), 0)
        : assessmentObj
          ? assessmentObj.total_points ||
            (questionsList.length
              ? questionsList.reduce((sum: number, q: any) => sum + (Number(q.points) || 1), 0)
              : 10)
          : 10;

    const resolvedCurr =
      (assessmentObj ? assessmentObj.curriculum : '') ||
      (typeof s.student_id === 'object' ? s.student_id?.curriculum : '') ||
      '';
    const resolvedGrade =
      (assessmentObj ? assessmentObj.grade_level : '') ||
      (typeof s.student_id === 'object' ? s.student_id?.grade_level : '') ||
      '';
    const resolvedTerm =
      (assessmentObj ? assessmentObj.academic_term : '') ||
      (typeof s.student_id === 'object' ? s.student_id?.academic_term : '') ||
      '';

    return {
      id: s._id,
      studentId: typeof s.student_id === 'object' ? s.student_id?._id : s.student_id,
      studentName:
        typeof s.student_id === 'object'
          ? s.student_id?.full_name
          : s.student_name || 'طالب سبايدر ماث',
      haCode:
        typeof s.student_id === 'object'
          ? s.student_id?.student_code
          : s.student_ha_code || 'HA4920',
      assessmentId: assessmentObj ? assessmentObj._id : s.assessment_id,
      assessmentTitle: assessmentObj ? assessmentObj.title_ar : s.assessment_title || 'تقييم المحاضرة',
      assessmentType:
        (assessmentObj?.assessment_type || s.assessment_type || 'QUIZ') as
          | 'QUIZ'
          | 'EXAM'
          | 'HOMEWORK',
      curriculum: resolvedCurr,
      gradeLevel: resolvedGrade,
      academicTerm: curriculumHasTerms(resolvedCurr, resolvedGrade) ? resolvedTerm : '',
      country: typeof s.student_id === 'object' ? s.student_id?.country || '' : '',
      questionNumber: resolvedQuestionNum,
      questionText: resolvedQuestionText,
      questionImageUrl:
        targetQuestion?.question_image_url || targetQuestion?.questionImageUrl || null,
      studentAnswerImageWebp:
        s.homework_images?.[0]?.image_url || s.uploaded_solution_imgs?.[0]?.image_url || '',
      maxScore: resolvedEssayMaxScore,
      awardedScore: s.essay_manual_score ?? 0,
      generalTeacherNote: s.teacher_feedback_notes || '',
      mistakes: [],
      status:
        s.result_visibility === 'PUBLISHED_TO_STUDENT_AND_PARENT' ? 'PUBLISHED' : 'PENDING',
      submittedAt: new Date(s.createdAt).toLocaleTimeString(activeLocale),
      submittedAtIso: s.createdAt || undefined
    };
  });
}


