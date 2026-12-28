import { Injectable, computed, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { LangService } from '../../../../core/seo-theme-i18n/lang.service';
import { AssessmentDraftService } from '../../../../core/offline-db/assessment-draft.service';
import { AssessmentDraft } from '../../../../core/offline-db/assessment-draft.models';
import { AiExtractionSessionService } from '../../../../core/offline-db/ai-extraction-session.service';
import { AdminDraftBannerSummary } from '../../shared/admin-draft-banner/admin-draft-banner.component';
import {
  AssessmentLectureOption,
  AssessmentSettingsFormValue
} from '../../assessment-studio/assessment-studio.models';
import { AssessmentStudioService } from '../../assessment-studio/services/assessment-studio.service';
import { AssessmentAdminItem, UnitPackageAdminItem } from '../curriculum-studio.models';
import {
  CurriculumScope,
  NewAssessmentFormState,
  buildRestoredDraftAssessmentItem,
  emptyNewAssessmentForm,
  mapNewAssessmentFormToSettings,
  mapSettingsToNewAssessmentForm
} from '../curriculum-studio.mappers';

export interface CurriculumAssessmentCreatorCallbacks {
  getScope: () => CurriculumScope;
  getUnits: () => UnitPackageAdminItem[];
  onUnitUpdated: (unit: UnitPackageAdminItem) => void;
  onAssessmentSaved: (asm: AssessmentAdminItem) => void;
  onOpenEditor: (asm: AssessmentAdminItem) => void;
  onRestoreComposerSnapshot: (snapshot: AssessmentDraft['composerSnapshot']) => void;
  onToast: (toast: { text: string; type: 'success' | 'warning' | 'error' }) => void;
  onConfirm: (
    title: string,
    message: string,
    action: () => void,
    isDestructive?: boolean,
    confirmLabel?: string,
    cancelLabel?: string
  ) => void;
}

@Injectable()
export class CurriculumAssessmentCreatorStore {
  private readonly http = inject(HttpClient);
  private readonly langService = inject(LangService);
  readonly draftService = inject(AssessmentDraftService);
  private readonly aiExtractionSessionService = inject(AiExtractionSessionService);
  private readonly assessmentStudioService = inject(AssessmentStudioService);
  private cb: CurriculumAssessmentCreatorCallbacks | null = null;

  // Draft Banner State
  readonly pendingDraft = signal<AssessmentDraft | null>(null);
  readonly isReorderingAssessment = signal<boolean>(false);
  readonly pendingDraftSummary = computed<AdminDraftBannerSummary | null>(() => {
    const d = this.pendingDraft();
    if (!d) return null;
    return {
      draftId: d.draftId,
      titleAr: d.titleAr,
      curriculum: d.curriculum,
      gradeLevel: d.gradeLevel,
      questionsCount: d.questions?.length ?? 0,
      updatedAt: d.updatedAt
    };
  });

  // Unified Create Assessment Modal State
  readonly isCreateAssessmentModalOpen = signal<boolean>(false);
  readonly activeUnitForAssessment = signal<UnitPackageAdminItem | null>(null);
  readonly createErrorMessage = signal<string | null>(null);
  readonly isSavingCreateAssessment = signal<boolean>(false);
  readonly isRefSheetActiveInCreateAssessment = signal<boolean>(false);
  readonly newAssessmentForm = signal<NewAssessmentFormState>(emptyNewAssessmentForm());

  readonly createModalFormValue = computed<AssessmentSettingsFormValue>(() => {
    const scope = this.cb?.getScope() ?? { curriculum: 'EGYPTIAN', gradeLevel: 'SEC_3', term: 'TERM_1' };
    return mapNewAssessmentFormToSettings(this.newAssessmentForm(), this.activeUnitForAssessment(), scope);
  });

  readonly activeUnitLectureOptions = computed<AssessmentLectureOption[]>(() =>
    (this.activeUnitForAssessment()?.lectures || []).map((l, idx) => ({
      id: l.id,
      order: idx + 1,
      titleAr: l.titleAr || l.titleEn || `محاضرة ${idx + 1}`
    }))
  );

  bindCallbacks(callbacks: CurriculumAssessmentCreatorCallbacks): void {
    this.cb = callbacks;
  }

  openCreateAssessmentModal(unit: UnitPackageAdminItem, targetLectureId?: string): void {
    this.activeUnitForAssessment.set(unit);
    this.createErrorMessage.set(null);
    this.isRefSheetActiveInCreateAssessment.set(false);
    this.newAssessmentForm.set(emptyNewAssessmentForm(targetLectureId));
    this.isCreateAssessmentModalOpen.set(true);
  }

  openCreateGeneralAssessmentModal(): void {
    this.activeUnitForAssessment.set(null);
    this.createErrorMessage.set(null);
    this.isRefSheetActiveInCreateAssessment.set(false);
    this.newAssessmentForm.set(emptyNewAssessmentForm(null));
    this.isCreateAssessmentModalOpen.set(true);
  }

  onCreateModalFormChange(next: AssessmentSettingsFormValue): void {
    this.newAssessmentForm.set(mapSettingsToNewAssessmentForm(next));
  }

  setAssessmentType(type: 'QUIZ' | 'HOMEWORK' | 'COMPREHENSIVE_EXAM'): void {
    this.newAssessmentForm.update((prev) => ({
      ...prev,
      type,
      durationMinutes: type === 'HOMEWORK' ? 60 : type === 'COMPREHENSIVE_EXAM' ? 45 : 20,
      maxAttempts: type === 'HOMEWORK' ? 5 : prev.type === 'HOMEWORK' ? 3 : (prev.maxAttempts ?? 3),
      requiresTeacherReview: type === 'HOMEWORK' ? true : prev.requiresTeacherReview,
      isMultiModule: type === 'HOMEWORK' ? false : prev.isMultiModule,
      isFree: type === 'HOMEWORK' ? false : prev.isFree
    }));
  }

  toggleCreateAssessmentMultiModule(): void {
    this.newAssessmentForm.update((f) => ({
      ...f,
      isMultiModule: !f.isMultiModule,
      module1TimeMinutes: f.module1TimeMinutes || 35,
      module2TimeMinutes: f.module2TimeMinutes || 35
    }));
  }

  setReferenceSheetActiveInCreateAssessment(active: boolean): void {
    this.isRefSheetActiveInCreateAssessment.set(active);
    if (!active) this.newAssessmentForm.update((f) => ({ ...f, referenceSheetUrl: null }));
  }

  onReferenceSheetUploadedInCreateAssessment(url: string): void {
    if (url) {
      this.newAssessmentForm.update((f) => ({ ...f, referenceSheetUrl: url }));
      this.isRefSheetActiveInCreateAssessment.set(true);
      this.cb?.onToast({ text: 'تم رفع ورقة القوانين', type: 'success' });
    }
  }

  removeReferenceSheetInCreateAssessment(): void {
    this.newAssessmentForm.update((f) => ({ ...f, referenceSheetUrl: null }));
    this.isRefSheetActiveInCreateAssessment.set(false);
  }

  saveNewAssessment(): void {
    this.createErrorMessage.set(null);
    const unit = this.activeUnitForAssessment();
    const form = this.newAssessmentForm();
    if (!form.titleAr.trim()) {
      const msg = this.langService.isArabic() ? 'أدخل عنوان التقييم' : 'Enter assessment title';
      this.createErrorMessage.set(msg);
      this.cb?.onToast({ text: msg, type: 'error' });
      return;
    }
    if (form.xpReward === null || form.xpReward === undefined || form.xpReward < 0) {
      this.createErrorMessage.set('أدخل نقاط XP للتقييم');
      this.cb?.onToast({ text: 'أدخل نقاط XP للتقييم', type: 'warning' });
      return;
    }
    if (unit && (!unit.id || unit.id.startsWith('unit_'))) {
      this.cb?.onToast({ text: 'أنشئ وحدة صالحة أولاً', type: 'error' });
      return;
    }

    let fromIso: string | null = null;
    let untilIso: string | null = null;
    if (form.isScheduled) {
      if (!form.availableFrom && !form.availableUntil) {
        this.createErrorMessage.set('اضبط موعد الجدولة.');
        this.cb?.onToast({ text: 'اضبط موعد الجدولة.', type: 'error' });
        return;
      }
      const fromDate = form.availableFrom ? new Date(form.availableFrom) : null;
      const untilDate = form.availableUntil ? new Date(form.availableUntil) : null;
      if ((fromDate && isNaN(fromDate.getTime())) || (untilDate && isNaN(untilDate.getTime()))) {
        const msg = this.langService.isArabic() ? 'تاريخ الجدولة غير صالح' : 'Invalid schedule date';
        this.createErrorMessage.set(msg);
        this.cb?.onToast({ text: msg, type: 'error' });
        return;
      }
      if (fromDate && untilDate && untilDate <= fromDate) {
        this.createErrorMessage.set('يجب أن يلي الإغلاق البدء.');
        this.cb?.onToast({ text: 'يجب أن يلي الإغلاق البدء.', type: 'error' });
        return;
      }
      fromIso = fromDate ? fromDate.toISOString() : null;
      untilIso = untilDate ? untilDate.toISOString() : null;
    }

    const scope = this.cb?.getScope() ?? { curriculum: 'EGYPTIAN', gradeLevel: 'SEC_3', term: 'TERM_1' };
    const isHw = form.type === 'HOMEWORK';
    const isMultiMod = !isHw && !!form.isMultiModule;
    const mod1Time = isMultiMod ? Number(form.module1TimeMinutes) || 35 : null;
    const mod2Time = isMultiMod ? Number(form.module2TimeMinutes) || 35 : null;
    const computedDuration = isMultiMod
      ? (Number(form.module1TimeMinutes) || 35) + (Number(form.module2TimeMinutes) || 35)
      : form.durationMinutes || (isHw ? 60 : 30);
    const passPercentage = form.passPercentage ?? 60;
    const maxAttempts = form.maxAttempts ?? (isHw ? 5 : 3);
    const requiresTeacherReview = isHw ? true : !!form.requiresTeacherReview;
    const requiresPassToUnlockNext = form.requiresPassToUnlockNext !== false;

    const payload = {
      unit_package_id: unit ? unit.id : null,
      ...(unit ? { lecture_id: form.lectureId || null } : {}),
      curriculum: unit ? unit.curriculum : scope.curriculum,
      grade_level: unit ? unit.gradeLevel : scope.gradeLevel,
      academic_term: unit ? unit.term : scope.term,
      title_ar: form.titleAr.trim(),
      title_en: form.titleAr.trim(),
      assessment_type: form.type,
      time_limit_minutes: computedDuration,
      duration_minutes: computedDuration,
      is_multi_module: isMultiMod,
      module_1_time_minutes: mod1Time,
      module_2_time_minutes: mod2Time,
      min_expected_solve_sec: 10,
      pass_percentage: passPercentage,
      max_attempts: maxAttempts,
      graph_calculator: form.calculatorType,
      reference_sheet_url: form.referenceSheetUrl || null,
      available_from: fromIso,
      available_until: untilIso,
      xp_reward: Number(form.xpReward),
      is_free: isHw ? false : !!form.isFree,
      is_published: false,
      requires_teacher_review: requiresTeacherReview,
      requires_pass_to_unlock_next: requiresPassToUnlockNext,
      questions: []
    };

    this.isSavingCreateAssessment.set(true);
    this.http.post<{ success: boolean; data: any }>('/api/v1/admin/assessments', payload).subscribe({
      next: (res) => {
        this.isSavingCreateAssessment.set(false);
        this.assessmentStudioService.invalidateAllCaches();
        const created = res?.data;
        const newAsmId = created?._id || created?.id;
        const newAsm: AssessmentAdminItem = {
          id: newAsmId,
          unitId: unit ? unit.id : '',
          lectureId: unit ? form.lectureId || null : null,
          titleAr: form.titleAr.trim(),
          titleEn: form.titleAr.trim(),
          type: form.type,
          calculatorType: form.calculatorType,
          durationMinutes: computedDuration,
          isMultiModule: isMultiMod,
          module1TimeMinutes: mod1Time ?? undefined,
          module2TimeMinutes: mod2Time ?? undefined,
          passPercentage,
          maxAttempts,
          isScheduled: !!(fromIso || untilIso),
          availableFrom: fromIso,
          availableUntil: untilIso,
          isPublished: Boolean(created?.is_published),
          isPlacementTest: false,
          isFree: isHw ? false : !!form.isFree,
          xpReward: form.xpReward,
          referenceSheetUrl: form.referenceSheetUrl || null,
          requiresTeacherReview,
          requiresPassToUnlockNext,
          submissionsCount: 0,
          questions: (created?.questions || []).map((q: any, idx: number) => ({
            id: q._id || `q_${idx}`,
            order: idx + 1,
            type:
              q.question_type === 'ESSAY_PHOTO' || q.question_type === 'ESSAY'
                ? 'ESSAY'
                : q.question_type === 'INPUT_TEXT'
                  ? 'INPUT_TEXT'
                  : isHw
                    ? 'ESSAY'
                    : 'MCQ',
            textAr: q.question_text || (isHw ? 'مسألة مقالية' : 'مسألة رياضية'),
            options: q.options || (isHw ? [] : ['أ', 'ب', 'ج', 'د']),
            correctOptionIndex: q.correct_option_index ?? 0,
            acceptedAnswers: q.accepted_answers || [],
            points: q.points || 5,
            moduleIndex: isMultiMod ? ((q.module_index as 1 | 2) || 1) : 1,
            explanationAr: q.model_answer_text || '',
            youtubeSolutionUrl: q.youtube_solution_url || null
          }))
        };

        this.isCreateAssessmentModalOpen.set(false);
        if (!unit) {
          this.cb?.onAssessmentSaved(newAsm);
          this.cb?.onToast({ text: 'تم إنشاء الكويز', type: 'success' });
          return;
        }
        const updatedLectures = form.lectureId
          ? unit.lectures.map((l) =>
              l.id === form.lectureId ? { ...l, hasAssessment: true, assessmentId: newAsmId } : l
            )
          : unit.lectures;
        this.cb?.onUnitUpdated({
          ...unit,
          lectures: updatedLectures,
          assessments: [...unit.assessments, newAsm]
        });
        this.cb?.onToast({ text: isHw ? 'تم إنشاء الواجب' : 'تم إنشاء التقييم', type: 'success' });
        this.cb?.onOpenEditor(newAsm);
      },
      error: (err) => {
        this.isSavingCreateAssessment.set(false);
        const msg = err?.error?.error?.message || err?.error?.message || 'تعذر إضافة التقييم.';
        this.createErrorMessage.set(msg);
        this.cb?.onToast({ text: msg, type: 'error' });
      }
    });
  }

  moveAssessmentUp(unit: UnitPackageAdminItem, index: number): void {
    if (index <= 0 || this.isReorderingAssessment()) return;
    this.reorderUnitAssessmentsByIndex(unit, index, index - 1);
  }

  moveAssessmentDown(unit: UnitPackageAdminItem, index: number): void {
    if (index >= (unit.assessments || []).length - 1 || this.isReorderingAssessment()) return;
    this.reorderUnitAssessmentsByIndex(unit, index, index + 1);
  }

  private reorderUnitAssessmentsByIndex(
    unit: UnitPackageAdminItem,
    fromIndex: number,
    toIndex: number
  ): void {
    const original = [...(unit.assessments || [])];
    const reordered = [...original];
    const moving = reordered[fromIndex];
    const target = reordered[toIndex];
    if (!moving || !target) return;
    reordered[fromIndex] = target;
    reordered[toIndex] = moving;
    this.cb?.onUnitUpdated({ ...unit, assessments: reordered });

    this.isReorderingAssessment.set(true);
    this.assessmentStudioService
      .reorderAssessments(
        reordered.map((a) => a.id),
        unit.id
      )
      .subscribe({
        next: () => {
          this.isReorderingAssessment.set(false);
          this.assessmentStudioService.invalidateAllCaches();
          this.cb?.onToast({
            text: this.langService.isArabic()
              ? 'تم حفظ ترتيب الكويزات بنجاح'
              : 'Quizzes order saved successfully',
            type: 'success'
          });
        },
        error: (err) => {
          this.isReorderingAssessment.set(false);
          this.cb?.onUnitUpdated({ ...unit, assessments: original });
          this.cb?.onToast({
            text:
              err?.error?.message ||
              (this.langService.isArabic() ? 'تعذر حفظ ترتيب الكويزات' : 'Failed to save quizzes order'),
            type: 'error'
          });
        }
      });
  }

  deleteAssessment(unit: UnitPackageAdminItem, assessmentId: string): void {
    const asmTitle = unit.assessments.find((a) => a.id === assessmentId)?.titleAr || '';
    this.cb?.onConfirm(
      this.langService.isArabic() ? 'حذف التقييم' : 'Delete Assessment',
      this.langService.isArabic()
        ? `هل أنتِ متأكدة من حذف "${asmTitle}" نهائياً؟ سيتم حذف جميع الأسئلة والتسليمات المرتبطة به.`
        : `Are you sure you want to permanently delete "${asmTitle}"?`,
      () => {
        this.http.delete(`/api/v1/admin/assessments/${assessmentId}`).subscribe({
          next: () => {
            this.assessmentStudioService.invalidateAllCaches();
            const updatedLectures = (unit.lectures || []).map((l) =>
              l.assessmentId === assessmentId
                ? { ...l, hasAssessment: false, assessmentId: undefined }
                : l
            );
            this.draftService.deleteDraft(assessmentId).catch(() => {});
            void this.aiExtractionSessionService.deleteSession(assessmentId);
            this.pendingDraft.set(null);
            this.cb?.onUnitUpdated({
              ...unit,
              lectures: updatedLectures,
              assessments: unit.assessments.filter((a) => a.id !== assessmentId)
            });
            this.cb?.onToast({
              text: this.langService.isArabic()
                ? 'تم حذف التقييم بنجاح'
                : 'Assessment deleted successfully',
              type: 'warning'
            });
          },
          error: (err) => {
            this.cb?.onToast({
              text: err?.error?.error?.message || err?.error?.message || 'تعذر حذف التقييم',
              type: 'error'
            });
          }
        });
      },
      true,
      this.langService.isArabic() ? 'نعم، احذف التقييم' : 'Yes, Delete',
      this.langService.isArabic() ? 'إلغاء' : 'Cancel'
    );
  }

  toggleAssessmentPublish(
    unit: UnitPackageAdminItem,
    asm: AssessmentAdminItem,
    event?: Event
  ): void {
    if (event) event.stopPropagation();
    const isAr = this.langService.isArabic();
    const nextState = !asm.isPublished;
    if (nextState && (!asm.questions || asm.questions.length === 0)) {
      this.cb?.onToast({
        text: isAr ? 'لا يمكن نشر كويز فارغ.' : 'Cannot publish an empty assessment.',
        type: 'error'
      });
      return;
    }

    const actionText = nextState
      ? isAr
        ? 'نشر وتفعيل'
        : 'Publish'
      : isAr
        ? 'إلغاء نشر'
        : 'Unpublish';
    this.cb?.onConfirm(
      isAr ? `${actionText} التقييم` : `${actionText} Assessment`,
      isAr ? `${actionText} "${asm.titleAr}"؟` : `${actionText} "${asm.titleEn || asm.titleAr}"?`,
      () => {
        this.assessmentStudioService.patchAssessment(asm.id, { is_published: nextState }).subscribe({
          next: (res) => {
            this.assessmentStudioService.invalidateAllCaches();
            const confirmed =
              res?.data?.is_published !== undefined ? Boolean(res.data.is_published) : nextState;
            this.cb?.onUnitUpdated({
              ...unit,
              assessments: (unit.assessments || []).map((a) =>
                a.id === asm.id ? { ...a, isPublished: confirmed } : a
              )
            });
            this.cb?.onToast({
              text: confirmed
                ? isAr
                  ? 'تم نشر التقييم للطلاب بنجاح'
                  : 'Assessment published to students'
                : isAr
                  ? 'تم تحويل التقييم إلى مسودة مخفية'
                  : 'Assessment moved to hidden draft',
              type: confirmed ? 'success' : 'warning'
            });
          },
          error: (err) => {
            this.cb?.onToast({
              text:
                err?.error?.error?.message ||
                err?.error?.message ||
                (isAr ? 'تعذر تحديث حالة النشر' : 'Failed to update publish status'),
              type: 'error'
            });
          }
        });
      },
      !nextState,
      isAr ? `نعم، ${actionText}` : `Yes, ${actionText}`,
      isAr ? 'إلغاء' : 'Cancel'
    );
  }

  toggleAssessmentFree(unit: UnitPackageAdminItem, asm: AssessmentAdminItem, event?: Event): void {
    if (event) event.stopPropagation();
    if (asm.type === 'HOMEWORK') {
      this.cb?.onToast({
        text: this.langService.isArabic()
          ? 'الواجبات المنزلية خاصة بالمشتركين دائماً'
          : 'Homework assessments are always private for subscribers',
        type: 'warning'
      });
      return;
    }
    const prev = !!asm.isFree;
    const next = !prev;
    const applyState = (val: boolean) => {
      this.cb?.onUnitUpdated({
        ...unit,
        assessments: (unit.assessments || []).map((a) =>
          a.id === asm.id ? { ...a, isFree: val } : a
        )
      });
    };
    applyState(next);
    this.assessmentStudioService.toggleFree(asm.id).subscribe({
      next: (res) => {
        this.assessmentStudioService.invalidateAllCaches();
        const confirmed = res?.data?.is_free !== undefined ? !!res.data.is_free : next;
        applyState(confirmed);
        this.cb?.onToast({
          text:
            res?.message ||
            (confirmed
              ? this.langService.isArabic()
                ? 'تم جعل الاختبار مجانياً لجميع الطلاب'
                : 'Assessment is now free for all students'
              : this.langService.isArabic()
                ? 'تم جعل الاختبار خاصاً بالمشتركين فقط'
                : 'Assessment is now private for subscribers'),
          type: 'success'
        });
      },
      error: (err) => {
        applyState(prev);
        this.cb?.onToast({
          text: err?.error?.error?.message || err?.error?.message || 'تعذر تحديث حالة الاختبار',
          type: 'error'
        });
      }
    });
  }

  async checkForPendingDrafts(): Promise<void> {
    try {
      const latest = await this.draftService.getLatestDraft();
      if (latest && (!latest.studioContext || latest.studioContext === 'CURRICULUM_STUDIO')) {
        this.pendingDraft.set(latest);
      }
    } catch (err) {
      console.warn('Failed to check for pending drafts:', err);
    }
  }

  restoreDraft(draft: AssessmentDraft): void {
    const baseItem = buildRestoredDraftAssessmentItem(draft, this.cb?.getUnits() || []);
    this.cb?.onOpenEditor(baseItem);
    this.cb?.onRestoreComposerSnapshot(draft.composerSnapshot);
    this.pendingDraft.set(null);
    this.cb?.onToast({
      text: this.langService.isArabic() ? 'تمت استعادة المسودة بنجاح' : 'Draft restored successfully',
      type: 'success'
    });
  }

  async discardDraft(draftId: string): Promise<void> {
    await this.draftService.deleteDraft(draftId);
    this.pendingDraft.set(null);
    this.cb?.onToast({
      text: this.langService.isArabic() ? 'تم حذف المسودة' : 'Draft discarded',
      type: 'warning'
    });
  }
}
