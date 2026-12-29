import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, map, timeout } from 'rxjs';
import {
  AcademicTermCode,
  CurriculumCode,
  IAdminAssessmentQuestion,
  mapBackendExtractionSource,
  normalizeSourceBox2d,
  normalizeSourcePageNumber,
  toBackendExtractionSourcePayload
} from '@core/models';
import { curriculumHasTerms } from '../../../../core/constants/curriculum-tree.constant';
import { AssessmentDraft } from '../../../../core/offline-db/assessment-draft.models';
import { SwrCacheService } from '../../../../core/services/swr-cache.service';
import { cleanOptionText } from '../../../../shared/utils/option-formatter.util';
import { sanitizeMcqOptionsForSave } from '../../shared/admin-math-answer.util';
import { AdminQuestionComposerDraft } from '../../shared/admin-question-composer/admin-question-composer.component';
import { AssessmentItem, AssessmentSettingsFormValue } from '../assessment-studio.models';
import {
  IAnswerKeyMatchQuestionInput,
  IAnswerKeyMatchResponse
} from '../assessment-editor-modal/assessment-answer-key-modal/assessment-answer-key-modal.models';
import {
  extractAssessmentHttpErrorHelper,
  validateAssessmentBeforeSaveHelper,
  validateQuestionDraftHelper
} from './assessment-studio-validators.helper';

const ADMIN_ASM_CACHE_PREFIX = 'admin_asm_';
const ADMIN_ASM_CACHE_TTL_MS = 60_000;

export interface IQuestionIssueReportItem {
  id: string;
  assessmentId: string;
  assessmentTitleAr: string;
  assessmentTitleEn: string;
  curriculum: string | null;
  gradeLevel: string | null;
  academicTerm: string | null;
  questionId: string;
  questionOrder: number | null;
  questionTextSnippet: string;
  questionType: string | null;
  submissionId: string;
  studentId: string;
  studentName: string;
  studentCode: string;
  note: string;
  status: 'OPEN' | 'RESOLVED' | 'DISMISSED';
  resolutionNote: string | null;
  resolvedAt: string | null;
  createdAt: string;
}

export interface ISkippedQuestionReport {
  index: number;
  order: number;
  clientId?: string | null;
  reason: string;
}

export interface IAssessmentSaveResponse {
  success: boolean;
  data: any;
  skipped_questions?: ISkippedQuestionReport[];
  saved_questions_count?: number;
}

@Injectable({ providedIn: 'root' })
export class AssessmentStudioService {
  private readonly http = inject(HttpClient);
  private readonly swrCache = inject(SwrCacheService);

  getCacheKey(curr: CurriculumCode, grade: string, term: AcademicTermCode): string {
    return `${ADMIN_ASM_CACHE_PREFIX}${curr}_${grade}_${term}`;
  }

  getCachedAssessments(
    curr: CurriculumCode,
    grade: string,
    term: AcademicTermCode,
    ttlMs = ADMIN_ASM_CACHE_TTL_MS
  ): AssessmentItem[] | null {
    return this.swrCache.get<AssessmentItem[]>(this.getCacheKey(curr, grade, term), ttlMs);
  }

  setCachedAssessments(
    curr: CurriculumCode,
    grade: string,
    term: AcademicTermCode,
    items: AssessmentItem[]
  ): void {
    this.swrCache.set(this.getCacheKey(curr, grade, term), items);
  }

  invalidateAllCaches(): void {
    this.swrCache.removeByPrefix(ADMIN_ASM_CACHE_PREFIX);
    this.swrCache.remove('admin_all_submissions');
    this.swrCache.remove('admin_submission_stats');
    this.swrCache.remove('admin_grading_submissions');
  }

  invalidateScopeCache(curr: CurriculumCode, grade: string, term: AcademicTermCode): void {
    this.swrCache.remove(this.getCacheKey(curr, grade, term));
  }

  updateCachedItem(updatedAsm: AssessmentItem): void {
    const key = this.getCacheKey(updatedAsm.curriculum, updatedAsm.gradeLevel, updatedAsm.term);
    const existing = this.swrCache.get<AssessmentItem[]>(key, 24 * 60 * 60 * 1000);
    if (existing) {
      this.swrCache.set(
        key,
        existing.map((a) => (a.id === updatedAsm.id ? updatedAsm : a))
      );
    }
  }

  fetchAssessments(
    curr: CurriculumCode,
    grade: string,
    term: AcademicTermCode
  ): Observable<{ success: boolean; data: any[] }> {
    const termQuery = curriculumHasTerms(curr) ? `&academicTerm=${term}` : '';
    return this.http.get<{ success: boolean; data: any[] }>(
      `/api/v1/admin/assessments?curriculum=${curr}&gradeLevel=${grade}${termQuery}`
    );
  }

  createAssessment(payload: Record<string, any>): Observable<IAssessmentSaveResponse> {
    return this.http.post<IAssessmentSaveResponse>('/api/v1/admin/assessments', payload);
  }

  patchAssessment(
    id: string,
    payload: Record<string, any>,
    withTimeout = false
  ): Observable<IAssessmentSaveResponse> {
    const req$ = this.http.patch<IAssessmentSaveResponse>(
      `/api/v1/admin/assessments/${id}`,
      payload
    );
    return withTimeout ? req$.pipe(timeout(25000)) : req$;
  }

  toggleFree(id: string): Observable<{ success: boolean; data: any; message?: string }> {
    return this.http.patch<{ success: boolean; data: any; message?: string }>(
      `/api/v1/admin/assessments/${id}/toggle-free`,
      {}
    );
  }

  deleteAssessment(id: string): Observable<any> {
    return this.http.delete(`/api/v1/admin/assessments/${id}`);
  }

  revealAnswersNow(
    id: string
  ): Observable<{ success: boolean; data: any; notifiedStudentsCount?: number; message?: string }> {
    return this.http.post<{
      success: boolean;
      data: any;
      notifiedStudentsCount?: number;
      message?: string;
    }>(`/api/v1/admin/assessments/${id}/reveal-now`, {});
  }

  generateAiStepByStepSolution(payload: {
    questionText: string;
    questionType: 'MCQ' | 'INPUT_TEXT' | 'ESSAY' | 'ESSAY_PHOTO';
    options?: string[];
    correctOptionIndex?: number;
    acceptedAnswers?: string[];
    questionImageUrl?: string;
    questionImageBase64?: string;
    questionImageMimeType?: 'image/webp' | 'image/jpeg' | 'image/png';
    optionImageUrls?: (string | null)[];
    curriculum?: string;
    gradeLevel?: string;
  }): Observable<{ success: boolean; data: { model_answer_text: string } }> {
    return this.http.post<{ success: boolean; data: { model_answer_text: string } }>(
      '/api/v1/admin/assessments/ai-generate-solution',
      payload
    );
  }

  fetchIssueReports(status?: string): Observable<{
    success: boolean;
    data: { items: IQuestionIssueReportItem[]; totalCount: number; openCount: number };
  }> {
    const query = status && status !== 'ALL' ? `?status=${encodeURIComponent(status)}` : '';
    return this.http.get<{
      success: boolean;
      data: { items: IQuestionIssueReportItem[]; totalCount: number; openCount: number };
    }>(`/api/v1/admin/assessments/issue-reports${query}`);
  }

  resolveIssueReport(
    reportId: string,
    status: 'OPEN' | 'RESOLVED' | 'DISMISSED',
    resolutionNote?: string
  ): Observable<{ success: boolean; data: any }> {
    return this.http.patch<{ success: boolean; data: any }>(
      `/api/v1/admin/assessments/issue-reports/${reportId}`,
      { status, ...(resolutionNote ? { resolution_note: resolutionNote } : {}) }
    );
  }

  mapDocToAssessmentItem(a: any): AssessmentItem {
    let fromIso: string | null = null;
    let untilIso: string | null = null;
    try {
      if (a.available_from) {
        const d = new Date(a.available_from);
        fromIso = !isNaN(d.getTime()) ? d.toISOString() : null;
      }
      if (a.available_until) {
        const d = new Date(a.available_until);
        untilIso = !isNaN(d.getTime()) ? d.toISOString() : null;
      }
    } catch {}

    const rawTerm = a.academic_term ?? a.term;

    return {
      id: a._id ? a._id.toString() : a.id || '',
      unitId: a.unit_package_id ? (a.unit_package_id._id || a.unit_package_id).toString() : null,
      lectureId: a.lecture_id ? (a.lecture_id._id || a.lecture_id).toString() : null,
      unitTitle:
        typeof a.unit_package_id === 'object' && a.unit_package_id
          ? a.unit_package_id.title_ar || a.unit_package_id.title_en || null
          : null,
      lectureTitle:
        typeof a.lecture_id === 'object' && a.lecture_id
          ? a.lecture_id.lecture_title_ar || a.lecture_id.lecture_title_en || null
          : null,
      titleAr: a.title_ar || a.titleAr || a.title_en || a.titleEn || a.title || '',
      titleEn: a.title_en || a.titleEn || a.title_ar || a.titleAr || a.title || '',
      curriculum: a.curriculum,
      gradeLevel: a.grade_level || a.gradeLevel,
      term: rawTerm || 'TERM_1',
      matchesAllTerms: !rawTerm || rawTerm === 'ALL_TERMS',
      calculatorType:
        a.graph_calculator === 'DESMOS' ||
        a.calculator_mode === 'DESMOS' ||
        a.calculatorType === 'DESMOS'
          ? 'DESMOS'
          : 'NONE',
      referenceSheetUrl: a.reference_sheet_url || a.referenceSheetUrl || null,
      extractionSource: mapBackendExtractionSource(a.extraction_source || a.extractionSource),
      durationMinutes: a.time_limit_minutes || a.duration_minutes || a.durationMinutes || 45,
      isMultiModule: !!(a.is_multi_module ?? a.isMultiModule),
      module1TimeMinutes: a.module_1_time_minutes ?? a.module1TimeMinutes ?? 35,
      module2TimeMinutes: a.module_2_time_minutes ?? a.module2TimeMinutes ?? 35,
      passPercentage: a.pass_percentage ?? a.passPercentage ?? 60,
      maxAttempts: a.max_attempts ?? a.maxAttempts ?? 1,
      availableFrom: fromIso,
      availableUntil: untilIso,
      isScheduled: !!(fromIso || untilIso),
      totalPoints:
        a.total_points ||
        (a.questions?.length
          ? a.questions.reduce((sum: number, q: any) => sum + (Number(q.points) || 1), 0)
          : 0),
      isPublished: !!a.is_published,
      isPlacementTest: !!a.is_placement_test,
      assessmentType: a.assessment_type || a.assessmentType || 'QUIZ',
      isFree: !!(a.is_free ?? a.isFree),
      xpReward: a.xp_reward ?? a.xpReward ?? null,
      requiresTeacherReview: !!(a.requires_teacher_review ?? a.requiresTeacherReview),
      requiresPassToUnlockNext:
        a.requires_pass_to_unlock_next !== false && a.requiresPassToUnlockNext !== false,
      delayedAnswerReveal: !!(a.delayed_answer_reveal ?? a.delayedAnswerReveal),
      answersRevealedManually: !!(a.answers_revealed_manually ?? a.answersRevealedManually),
      hideYoutubeSolutionInput: !!(a.hide_youtube_solution_input ?? a.hideYoutubeSolutionInput),
      hideQuestionImageInput: !!(a.hide_question_image_input ?? a.hideQuestionImageInput),
      submissionsCount: a.submissions_count || 0,
      updatedAt: a.updatedAt ? new Date(a.updatedAt).toISOString() : (a.updated_at || null),
      questions: (a.questions || []).map((q: any, idx: number) => ({
        id: q._id ? q._id.toString() : q.id || `q_${idx}`,
        order: q.order || idx + 1,
        type: q.question_type || q.type || 'MCQ',
        textAr: q.question_text || q.text_ar || q.textAr || '',
        questionImageUrl: q.question_image_url || null,
        options: (q.options || []).map((o: any) => (o || '').toString()),
        ...(Array.isArray(q.option_image_urls || q.optionImageUrls) &&
        (q.option_image_urls || q.optionImageUrls).some(Boolean)
          ? {
              optionImageUrls: (q.option_image_urls || q.optionImageUrls).map((u: unknown) =>
                typeof u === 'string' && u.trim() ? u.trim() : null
              )
            }
          : {}),
        correctOptionIndex: q.correct_option_index ?? 0,
        acceptedAnswers: (q.accepted_answers || q.acceptedAnswers || []).map((ans: any) =>
          (ans || '').toString()
        ),
        points: q.points || 5,
        moduleIndex: q.module_index === 2 || q.moduleIndex === 2 ? 2 : 1,
        topicId: q.topic_id ? q.topic_id.toString() : q.topicId || null,
        topicKey: q.topic_key || q.topicKey || null,
        explanationAr: q.model_answer_text || q.explanation_ar || '',
        youtubeSolutionUrl: q.youtube_solution_url || q.youtubeSolutionUrl || null,
        sourcePageNumber: normalizeSourcePageNumber(q.source_page_number ?? q.sourcePageNumber),
        sourceBox2d: normalizeSourceBox2d(q.source_box_2d ?? q.sourceBox2d)
      }))
    };
  }

  applyDraftToAssessmentItem(baseItem: AssessmentItem, draft: AssessmentDraft): AssessmentItem {
    const draftQuestions = Array.isArray(draft.questions) ? draft.questions : baseItem.questions;
    return {
      ...baseItem,
      unitId: draft.unitId !== undefined ? draft.unitId || null : baseItem.unitId,
      lectureId: draft.lectureId !== undefined ? draft.lectureId ?? null : baseItem.lectureId,
      titleAr: draft.titleAr || baseItem.titleAr,
      titleEn: draft.titleEn ?? baseItem.titleEn,
      curriculum: draft.curriculum || baseItem.curriculum,
      gradeLevel: draft.gradeLevel || baseItem.gradeLevel,
      term: draft.term || baseItem.term,
      calculatorType: draft.calculatorType || baseItem.calculatorType,
      referenceSheetUrl:
        draft.referenceSheetUrl !== undefined
          ? draft.referenceSheetUrl || null
          : baseItem.referenceSheetUrl,
      durationMinutes: draft.durationMinutes || baseItem.durationMinutes || 45,
      isMultiModule: draft.isMultiModule ?? baseItem.isMultiModule ?? false,
      module1TimeMinutes: draft.module1TimeMinutes ?? baseItem.module1TimeMinutes ?? 35,
      module2TimeMinutes: draft.module2TimeMinutes ?? baseItem.module2TimeMinutes ?? 35,
      passPercentage: draft.passPercentage ?? baseItem.passPercentage ?? 60,
      maxAttempts: draft.maxAttempts || baseItem.maxAttempts || 1,
      isScheduled: draft.isScheduled ?? baseItem.isScheduled,
      availableFrom:
        draft.availableFrom !== undefined ? draft.availableFrom || null : baseItem.availableFrom,
      availableUntil:
        draft.availableUntil !== undefined ? draft.availableUntil || null : baseItem.availableUntil,
      isPlacementTest: draft.isPlacementTest ?? baseItem.isPlacementTest,
      isFree: draft.isFree ?? baseItem.isFree,
      requiresTeacherReview: draft.requiresTeacherReview ?? baseItem.requiresTeacherReview,
      requiresPassToUnlockNext:
        draft.requiresPassToUnlockNext ?? baseItem.requiresPassToUnlockNext ?? true,
      delayedAnswerReveal: draft.delayedAnswerReveal ?? baseItem.delayedAnswerReveal ?? false,
      answersRevealedManually:
        draft.answersRevealedManually ?? baseItem.answersRevealedManually ?? false,
      hideYoutubeSolutionInput:
        draft.hideYoutubeSolutionInput ?? baseItem.hideYoutubeSolutionInput ?? false,
      hideQuestionImageInput:
        draft.hideQuestionImageInput ?? baseItem.hideQuestionImageInput ?? false,
      questions: draftQuestions,
      totalPoints:
        draft.totalPoints || draftQuestions.reduce((sum, q) => sum + (q.points || 1), 0)
    };
  }

  buildCreatePayload(form: AssessmentSettingsFormValue): Record<string, any> {
    const rawTitle = (form.titleAr || form.titleEn || '').trim();
    const isHw = form.assessmentType === 'HOMEWORK';
    const isMultiMod = !isHw && !!form.isMultiModule;
    const durMins = isMultiMod
      ? (Number(form.module1TimeMinutes) || 35) + (Number(form.module2TimeMinutes) || 35)
      : form.durationMinutes;
    const computedType = isHw
      ? 'HOMEWORK'
      : form.isPlacementTest
        ? 'COMPREHENSIVE_EXAM'
        : form.assessmentType || 'QUIZ';

    const payload: Record<string, any> = {
      title_ar: rawTitle,
      title_en: (form.titleEn || rawTitle).trim(),
      curriculum: form.curriculum,
      grade_level: form.gradeLevel,
      academic_term: form.term,
      unit_package_id: form.unitPackageId || null,
      lecture_id: form.lectureId || null,
      assessment_type: computedType,
      calculator_mode: form.calculatorType,
      graph_calculator: form.calculatorType,
      reference_sheet_url: form.referenceSheetUrl || null,
      duration_minutes: durMins,
      time_limit_minutes: durMins,
      is_multi_module: isMultiMod,
      module_1_time_minutes: isMultiMod ? Number(form.module1TimeMinutes) || 35 : null,
      module_2_time_minutes: isMultiMod ? Number(form.module2TimeMinutes) || 35 : null,
      pass_percentage: form.passPercentage,
      max_attempts: form.maxAttempts || (isHw ? 5 : 1),
      available_from:
        form.isScheduled && form.availableFrom ? new Date(form.availableFrom).toISOString() : null,
      available_until:
        form.isScheduled && form.availableUntil
          ? new Date(form.availableUntil).toISOString()
          : null,
      is_placement_test: !!form.isPlacementTest,
      is_free: isHw ? false : !!form.isFree,
      requires_teacher_review: isHw ? true : (form.requiresTeacherReview ?? false),
      requires_pass_to_unlock_next: form.requiresPassToUnlockNext !== false,
      delayed_answer_reveal: !!form.delayedAnswerReveal,
      hide_youtube_solution_input: !!form.hideYoutubeSolutionInput,
      hide_question_image_input: !!form.hideQuestionImageInput,
      is_published: false,
      questions: []
    };

    if (form.xpReward !== null && form.xpReward !== undefined) {
      payload['xp_reward'] = Number(form.xpReward);
    }

    return payload;
  }

  /**
   * Unified backend PATCH payload builder shared by auto-persist, explicit save, and curriculum-studio.
   */
  buildUpdatePayload(
    asm: AssessmentItem,
    isArabic: boolean,
    sanitizeDuplicateMcq: boolean
  ): Record<string, any> {
    const rawTitle = (asm.titleAr || asm.titleEn || '').trim();
    let fromIso: string | null = null;
    let untilIso: string | null = null;
    try {
      if (asm.isScheduled && asm.availableFrom) {
        const d = new Date(asm.availableFrom);
        fromIso = !isNaN(d.getTime()) ? d.toISOString() : null;
      }
      if (asm.isScheduled && asm.availableUntil) {
        const d = new Date(asm.availableUntil);
        untilIso = !isNaN(d.getTime()) ? d.toISOString() : null;
      }
    } catch {}

    const isMultiMod = !!asm.isMultiModule;
    const duration = isMultiMod
      ? (Number(asm.module1TimeMinutes) || 35) + (Number(asm.module2TimeMinutes) || 35)
      : asm.durationMinutes;

    const payload: Record<string, any> = {
      title_ar: rawTitle,
      title_en: (asm.titleEn || rawTitle).trim(),
      curriculum: asm.curriculum,
      grade_level: asm.gradeLevel,
      academic_term: asm.term,
      unit_package_id: asm.unitId && /^[0-9a-fA-F]{24}$/.test(asm.unitId) ? asm.unitId : null,
      lecture_id: asm.lectureId && /^[0-9a-fA-F]{24}$/.test(asm.lectureId) ? asm.lectureId : null,
      assessment_type: asm.assessmentType || 'QUIZ',
      calculator_mode: asm.calculatorType,
      graph_calculator: asm.calculatorType,
      reference_sheet_url: asm.referenceSheetUrl || null,
      ...(asm.extractionSource ? { extraction_source: toBackendExtractionSourcePayload(asm.extractionSource) } : {}),
      duration_minutes: duration,
      time_limit_minutes: duration,
      is_multi_module: isMultiMod,
      module_1_time_minutes: isMultiMod ? Number(asm.module1TimeMinutes) || 35 : null,
      module_2_time_minutes: isMultiMod ? Number(asm.module2TimeMinutes) || 35 : null,
      pass_percentage: asm.passPercentage,
      max_attempts: asm.maxAttempts || 1,
      available_from: fromIso,
      available_until: untilIso,
      is_placement_test: !!asm.isPlacementTest,
      is_free: asm.assessmentType === 'HOMEWORK' || asm.type === 'HOMEWORK' ? false : !!asm.isFree,
      requires_teacher_review: asm.assessmentType === 'HOMEWORK' || asm.questions.some((q) => q.type === 'ESSAY' || (q.type as string) === 'ESSAY_PHOTO') ? true : !!asm.requiresTeacherReview,
      requires_pass_to_unlock_next: asm.requiresPassToUnlockNext !== false,
      delayed_answer_reveal: !!asm.delayedAnswerReveal,
      answers_revealed_manually: !!asm.answersRevealedManually,
      hide_youtube_solution_input: !!asm.hideYoutubeSolutionInput,
      hide_question_image_input: !!asm.hideQuestionImageInput,
      ...(asm.updatedAt ? { expected_updated_at: asm.updatedAt } : {}),
      questions: asm.questions.map((q, idx) =>
        this.mapQuestionToBackend(q, idx, isMultiMod, isArabic, sanitizeDuplicateMcq)
      )
    };

    if (asm.xpReward !== null && asm.xpReward !== undefined) {
      payload['xp_reward'] = Number(asm.xpReward);
    }

    return payload;
  }

  private mapQuestionToBackend(
    q: IAdminAssessmentQuestion,
    idx: number,
    isMultiMod: boolean,
    isArabic: boolean,
    sanitizeDuplicateMcq: boolean
  ): Record<string, any> {
    const isEssay = q.type === 'ESSAY' || (q.type as string) === 'ESSAY_PHOTO';
    const isInputText = q.type === 'INPUT_TEXT';
    const qType = isEssay ? 'ESSAY_PHOTO' : isInputText ? 'INPUT_TEXT' : 'MCQ';
    const validId = q.id && /^[0-9a-fA-F]{24}$/.test(q.id) ? q.id : undefined;

    let options: string[] = [];
    let optionImageUrls: (string | null)[] | undefined;
    let correctOptionIndex = 0;
    if (!isEssay && !isInputText) {
      if (sanitizeDuplicateMcq) {
        const cleaned = (q.options || []).map((o) => cleanOptionText(o));
        const sanitized = sanitizeMcqOptionsForSave(
          cleaned,
          q.correctOptionIndex,
          isArabic,
          q.optionImageUrls
        );
        options = sanitized.options;
        optionImageUrls = sanitized.optionImageUrls;
        correctOptionIndex = sanitized.correctIndex;
      } else {
        options = (q.options || []).map((o) => (o || '').trim());
        optionImageUrls =
          Array.isArray(q.optionImageUrls) && q.optionImageUrls.some(Boolean)
            ? q.optionImageUrls.map((u) => (typeof u === 'string' && u.trim() ? u.trim() : null))
            : undefined;
        correctOptionIndex = Math.max(0, Number(q.correctOptionIndex ?? 0));
      }
    }

    const accepted = isInputText
      ? (q.acceptedAnswers || []).map((a) => (a || '').trim()).filter(Boolean)
      : undefined;

    return {
      _id: validId,
      order: q.order || idx + 1,
      question_type: qType,
      question_text:
        (q.textAr || '').trim() || (isArabic ? 'مسألة رياضية مصورة' : 'Visual Math Problem'),
      question_image_url: q.questionImageUrl || null,
      options,
      ...(optionImageUrls ? { option_image_urls: optionImageUrls } : {}),
      correct_option_index: correctOptionIndex,
      accepted_answers: isInputText ? (accepted ?? []) : undefined,
      points: Math.max(1, Math.min(50, Number(q.points || 1))),
      module_index: isMultiMod ? (q.moduleIndex === 2 ? 2 : 1) : 1,
      topic_id: q.topicId && /^[0-9a-fA-F]{24}$/.test(q.topicId) ? q.topicId : null,
      topic_key: (q.topicKey || '').trim().toLowerCase() || null,
      model_answer_text: (q.explanationAr || '').trim(),
      youtube_solution_url: (q.youtubeSolutionUrl || '').trim() || null,
      ...(normalizeSourcePageNumber(q.sourcePageNumber) !== null
        ? { source_page_number: normalizeSourcePageNumber(q.sourcePageNumber) }
        : {}),
      ...(normalizeSourceBox2d(q.sourceBox2d)
        ? { source_box_2d: normalizeSourceBox2d(q.sourceBox2d) }
        : {})
    };
  }

  validateQuestionDraft(draft: AdminQuestionComposerDraft, isArabic: boolean): string | null {
    return validateQuestionDraftHelper(draft, isArabic);
  }

  validateAssessmentBeforeSave(
    asm: AssessmentItem,
    isArabic: boolean
  ): { error: string; tab: 'SETTINGS' | 'QUESTIONS' } | null {
    return validateAssessmentBeforeSaveHelper(asm, isArabic);
  }

  extractHttpError(err: any, fallback: string, isArabic: boolean): string {
    return extractAssessmentHttpErrorHelper(err, fallback, isArabic);
  }

  reorderAssessments(
    assessmentIds: readonly string[],
    unitId?: string
  ): Observable<{ success: boolean }> {
    const payload = {
      ...(unitId ? { unitId } : {}),
      assessmentIds: [...assessmentIds],
      items: assessmentIds.map((id, idx) => ({ id, order_index: idx + 1, order: idx + 1 }))
    };
    return this.http.put<{ success: boolean }>('/api/v1/admin/assessments/reorder', payload);
  }

  matchAnswerKeyToExistingQuestions(payload: {
    answerKeyImageBase64: string;
    answerKeyMimeType: 'image/webp' | 'image/jpeg' | 'image/png' | 'application/pdf';
    curriculum?: string;
    gradeLevel?: string;
    questions: IAnswerKeyMatchQuestionInput[];
  }): Observable<IAnswerKeyMatchResponse> {
    return this.http
      .post<{ success: boolean; data: IAnswerKeyMatchResponse }>(
        '/api/v1/admin/assessments/ai-match-answer-key',
        payload
      )
      .pipe(map((res) => res.data));
  }
}
