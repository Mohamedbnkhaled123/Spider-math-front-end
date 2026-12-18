import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, timeout } from 'rxjs';
import {
  AcademicTermCode,
  CurriculumCode,
  IAdminAssessmentQuestion,
  mapBackendExtractionSource,
  toBackendExtractionSourcePayload
} from '@core/models';
import { curriculumHasTerms } from '../../../../core/constants/curriculum-tree.constant';
import { AssessmentDraft } from '../../../../core/offline-db/assessment-draft.models';
import { SwrCacheService } from '../../../../core/services/swr-cache.service';
import { cleanOptionText } from '../../../../shared/utils/option-formatter.util';
import { sanitizeMcqOptionsForSave } from '../../shared/admin-math-answer.util';
import { AdminQuestionComposerDraft } from '../../shared/admin-question-composer/admin-question-composer.component';
import { AssessmentItem, AssessmentSettingsFormValue } from '../assessment-studio.models';

const ADMIN_ASM_CACHE_PREFIX = 'admin_asm_';
const ADMIN_ASM_CACHE_TTL_MS = 60_000;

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

  createAssessment(payload: Record<string, any>): Observable<{ success: boolean; data: any }> {
    return this.http.post<{ success: boolean; data: any }>('/api/v1/admin/assessments', payload);
  }

  patchAssessment(
    id: string,
    payload: Record<string, any>,
    withTimeout = false
  ): Observable<{ success: boolean; data: any }> {
    const req$ = this.http.patch<{ success: boolean; data: any }>(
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
      term: a.academic_term || a.term || 'TERM_1',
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
      submissionsCount: a.submissions_count || 0,
      questions: (a.questions || []).map((q: any, idx: number) => ({
        id: q._id ? q._id.toString() : q.id || `q_${idx}`,
        order: q.order || idx + 1,
        type: q.question_type || q.type || 'MCQ',
        textAr: q.question_text || q.text_ar || q.textAr || '',
        questionImageUrl: q.question_image_url || null,
        options: (q.options || []).map((o: any) => (o || '').toString()),
        correctOptionIndex: q.correct_option_index ?? 0,
        acceptedAnswers: (q.accepted_answers || q.acceptedAnswers || []).map((ans: any) =>
          (ans || '').toString()
        ),
        points: q.points || 5,
        moduleIndex: q.module_index === 2 || q.moduleIndex === 2 ? 2 : 1,
        explanationAr: q.model_answer_text || q.explanation_ar || '',
        youtubeSolutionUrl: q.youtube_solution_url || q.youtubeSolutionUrl || null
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
      is_published: true,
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
      calculator_mode: asm.calculatorType,
      graph_calculator: asm.calculatorType,
      reference_sheet_url: asm.referenceSheetUrl || null,
      ...(asm.extractionSource
        ? { extraction_source: toBackendExtractionSourcePayload(asm.extractionSource) }
        : {}),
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
      is_free:
        asm.assessmentType === 'HOMEWORK' || asm.type === 'HOMEWORK' ? false : !!asm.isFree,
      requires_teacher_review: asm.questions.some(
        (q) => q.type === 'ESSAY' || (q.type as string) === 'ESSAY_PHOTO'
      )
        ? true
        : !!asm.requiresTeacherReview,
      requires_pass_to_unlock_next: asm.requiresPassToUnlockNext !== false,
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
    let correctOptionIndex = 0;
    if (!isEssay && !isInputText) {
      if (sanitizeDuplicateMcq) {
        const cleaned = (q.options || []).map((o) => cleanOptionText(o));
        const sanitized = sanitizeMcqOptionsForSave(cleaned, q.correctOptionIndex, isArabic);
        options = sanitized.options;
        correctOptionIndex = sanitized.correctIndex;
      } else {
        options = (q.options || []).map((o) => (o || '').trim());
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
      correct_option_index: correctOptionIndex,
      accepted_answers: isInputText
        ? accepted && accepted.length > 0
          ? accepted
          : [(q.textAr || '').trim() || 'إجابة']
        : undefined,
      points: Math.max(1, Math.min(50, Number(q.points || 1))),
      module_index: isMultiMod ? (q.moduleIndex === 2 ? 2 : 1) : 1,
      model_answer_text: (q.explanationAr || '').trim(),
      youtube_solution_url: (q.youtubeSolutionUrl || '').trim() || null
    };
  }

  validateQuestionDraft(draft: AdminQuestionComposerDraft, isArabic: boolean): string | null {
    const text = (draft.textAr || '').trim();
    if (!text && !draft.imageUrl) {
      return isArabic ? 'أدخل نص السؤال أو صورته' : 'Enter question text or image';
    }
    if (draft.type === 'MCQ') {
      const trimmedOpts = (draft.options || []).map((o) => (o || '').trim());
      if (trimmedOpts.some((o) => !o)) {
        return isArabic ? 'املأ جميع الخيارات الأربعة' : 'Fill all 4 options';
      }
      if (new Set(trimmedOpts).size < trimmedOpts.length) {
        return isArabic ? 'الخيارات يجب أن تكون مختلفة' : 'Options must be unique';
      }
    } else if (draft.type === 'INPUT_TEXT') {
      const validAccepted = (draft.acceptedAnswers || []).map((a) => (a || '').trim()).filter(Boolean);
      if (validAccepted.length === 0) {
        return isArabic ? 'أضف إجابة مقبولة' : 'Add accepted answer';
      }
    }
    return null;
  }

  validateAssessmentBeforeSave(
    asm: AssessmentItem,
    isArabic: boolean
  ): { error: string; tab: 'SETTINGS' | 'QUESTIONS' } | null {
    const rawTitle = (asm.titleAr || asm.titleEn || '').trim();
    if (!rawTitle) {
      return {
        error: isArabic ? 'أدخل عنوان الامتحان' : 'Enter assessment title',
        tab: 'SETTINGS'
      };
    }

    if (asm.isScheduled) {
      if (!asm.availableFrom && !asm.availableUntil) {
        return { error: 'اضبط موعد الجدولة.', tab: 'SETTINGS' };
      }
      if (asm.availableFrom && asm.availableUntil) {
        const fromDate = new Date(asm.availableFrom);
        const untilDate = new Date(asm.availableUntil);
        if (isNaN(fromDate.getTime()) || isNaN(untilDate.getTime())) {
          return {
            error: isArabic ? 'تاريخ الجدولة غير صالح' : 'Invalid schedule date',
            tab: 'SETTINGS'
          };
        }
        if (untilDate <= fromDate) {
          return { error: 'يجب أن يلي الإغلاق البدء.', tab: 'SETTINGS' };
        }
      }
    }

    if (!asm.questions || asm.questions.length === 0) {
      return {
        error: isArabic ? 'أضف سؤالاً واحداً على الأقل' : 'Add at least one question',
        tab: 'QUESTIONS'
      };
    }

    for (const q of asm.questions) {
      if (q.type === 'MCQ') {
        const opts = (q.options || []).map((o) => (o || '').trim());
        if (opts.length < 2) {
          return { error: `س${q.order}: أضف خيارين على الأقل`, tab: 'QUESTIONS' };
        }
        if (opts.some((o) => !o)) {
          return { error: `س${q.order}: املأ جميع الخيارات`, tab: 'QUESTIONS' };
        }
        if (new Set(opts).size < opts.length) {
          return { error: `س${q.order}: الخيارات متطابقة`, tab: 'QUESTIONS' };
        }
        if (
          q.correctOptionIndex === undefined ||
          q.correctOptionIndex === null ||
          q.correctOptionIndex < 0 ||
          q.correctOptionIndex >= opts.length
        ) {
          return { error: `س${q.order}: حدد الإجابة الصحيحة`, tab: 'QUESTIONS' };
        }
      } else if (q.type === 'INPUT_TEXT') {
        const answers = (q.acceptedAnswers || []).map((a) => (a || '').trim()).filter(Boolean);
        if (answers.length === 0) {
          return { error: `س${q.order}: أضف إجابة مقبولة`, tab: 'QUESTIONS' };
        }
      }
    }

    return null;
  }

  extractHttpError(err: any, fallback: string, isArabic: boolean): string {
    let errorMsg = err?.error?.error?.message || err?.error?.message;
    if (err?.error?.error?.details && Array.isArray(err.error.error.details)) {
      const first = err.error.error.details[0];
      if (first?.message) errorMsg = first.message;
    }
    if (err?.name === 'TimeoutError') {
      return isArabic
        ? 'انتهت مهلة حفظ الامتحان، يرجى التحقق من الاتصال والمحاولة مرة أخرى.'
        : 'Save request timed out. Please check your connection and try again.';
    }
    return errorMsg || fallback;
  }
}
