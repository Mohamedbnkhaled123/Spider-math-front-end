import { Injectable, PLATFORM_ID, computed, inject, signal } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { Subscription } from 'rxjs';
import { AcademicTermCode, CurriculumCode, IGradeOption } from '@core/models';
import { curriculumHasTerms } from '../../../../core/constants/curriculum-tree.constant';
import { LangService } from '../../../../core/seo-theme-i18n/lang.service';
import { AssessmentDraftService } from '../../../../core/offline-db/assessment-draft.service';
import { AssessmentDraft } from '../../../../core/offline-db/assessment-draft.models';
import { AiExtractionSessionService } from '../../../../core/offline-db/ai-extraction-session.service';
import {
  AdminCurriculumCatalogService,
  AdminGulfCountryCode,
  AdminIntlDivisionCode
} from '../../shared/admin-curriculum-catalog.service';
import { AdminDraftBannerSummary } from '../../shared/admin-draft-banner/admin-draft-banner.component';
import { AssessmentItem, AssessmentSettingsFormValue } from '../assessment-studio.models';
import {
  buildBaseAssessmentItemFromDraft,
  buildEmptyAssessmentCreateForm,
  readSavedAdminScopeFilters,
  validateCreateAssessmentSettings
} from '../assessment-studio-drafts.helper';
import { AssessmentStudioService } from './assessment-studio.service';
import { isLocalDraftNewerThanServer } from './assessment-editor-questions.util';

export interface AssessmentCatalogCallbacks {
  onToast: (toast: { text: string; type: 'success' | 'warning' | 'error' }) => void;
  onConfirm: (
    title: string,
    message: string,
    action: () => void,
    isDestructive?: boolean,
    confirmLabel?: string,
    cancelLabel?: string
  ) => void;
  onSetSaving: (saving: boolean) => void;
  onResetEditorOverlays: () => void;
  onOpenRestoredDraft: (restoredAsm: AssessmentItem, draft: AssessmentDraft) => void;
}

@Injectable()
export class AssessmentStudioCatalogStore {
  private readonly platformId = inject(PLATFORM_ID);
  readonly langService = inject(LangService);
  readonly draftService = inject(AssessmentDraftService);
  private readonly aiExtractionSessionService = inject(AiExtractionSessionService);
  readonly catalog = inject(AdminCurriculumCatalogService);
  private readonly studioService = inject(AssessmentStudioService);
  private cb: AssessmentCatalogCallbacks | null = null;
  private assessmentsFetchSub: Subscription | null = null;
  private assessmentsLoadGeneration = 0;
  private hasUserSelectedGrade = false;

  // Draft State
  readonly pendingDraft = signal<AssessmentDraft | null>(null);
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

  // Scope Filter State
  readonly selectedCurriculum = signal<CurriculumCode>('EGYPTIAN');
  readonly selectedGrade = signal<string>('');
  readonly selectedTerm = signal<AcademicTermCode>('TERM_1');
  readonly selectedGulfCountry = signal<AdminGulfCountryCode>('SA');
  readonly selectedIntlDivision = signal<AdminIntlDivisionCode>('AMERICAN_CURRICULUM');
  readonly createGulfCountry = signal<AdminGulfCountryCode>('SA');
  readonly createIntlDivision = signal<AdminIntlDivisionCode>('AMERICAN_CURRICULUM');

  // List & Incremental "See More" State
  readonly assessmentsList = signal<AssessmentItem[]>([]);
  readonly isLoading = signal<boolean>(false);
  readonly visibleStep = 4;
  readonly visibleCount = signal<number>(4);

  // Create Modal State
  readonly isCreateModalOpen = signal<boolean>(false);
  readonly createErrorMessage = signal<string | null>(null);
  readonly isRefSheetActiveInCreate = signal<boolean>(false);
  readonly createForm = signal<AssessmentSettingsFormValue>(buildEmptyAssessmentCreateForm());

  readonly currentCurriculumHasTerms = computed<boolean>(() =>
    curriculumHasTerms(this.selectedCurriculum())
  );

  readonly gradeOptions = computed<IGradeOption[]>(() =>
    this.catalog.resolveGradesForCurriculum(
      this.selectedCurriculum(),
      this.selectedGulfCountry(),
      this.selectedIntlDivision()
    )
  );

  readonly scopedAssessments = computed<AssessmentItem[]>(() => {
    const selectedCurr = this.selectedCurriculum();
    const selectedGr = this.selectedGrade();
    const selectedTm = this.selectedTerm();
    const hasTerms = this.currentCurriculumHasTerms();

    return this.assessmentsList().filter((a) => {
      const currMatches =
        a.curriculum === selectedCurr ||
        (selectedCurr === 'INTERNATIONAL' &&
          (a.curriculum as string) === 'AMERICAN' &&
          /^US_GRADE_\d+$/.test(a.gradeLevel || ''));
      const termMatches =
        !hasTerms ||
        a.matchesAllTerms === true ||
        (a.term as string) === 'ALL_TERMS' ||
        a.term === selectedTm;
      return currMatches && a.gradeLevel === selectedGr && termMatches;
    });
  });

  readonly totalItems = computed(() => this.scopedAssessments().length);
  readonly visibleAssessments = computed(() =>
    this.scopedAssessments().slice(0, this.visibleCount())
  );
  readonly remainingAssessmentsCount = computed(() =>
    Math.max(0, this.totalItems() - this.visibleAssessments().length)
  );
  readonly nextAssessmentsBatchCount = computed(() =>
    Math.min(this.visibleStep, this.remainingAssessmentsCount())
  );
  readonly canShowMoreAssessments = computed(() => this.remainingAssessmentsCount() > 0);
  readonly canShowLessAssessments = computed(
    () => this.totalItems() > this.visibleStep && this.visibleCount() > this.visibleStep
  );

  bindCallbacks(callbacks: AssessmentCatalogCallbacks): void {
    this.cb = callbacks;
  }

  initCatalog(): void {
    this.checkForPendingDrafts();
    this.restoreSavedFilters();

    this.catalog.loadTracksMetadata().subscribe({
      next: () => {
        if (this.hasUserSelectedGrade) return;
        const currentOptions = this.gradeOptions();
        const currentSelected = this.selectedGrade();
        if (!currentSelected || !currentOptions.some((g) => g.code === currentSelected)) {
          const nextGrade = this.pickDefaultGrade(currentOptions);
          if (nextGrade && this.selectedGrade() !== nextGrade) {
            this.selectedGrade.set(nextGrade);
            this.loadAssessments();
          }
        }
      }
    });

    if (this.selectedGrade()) {
      this.loadAssessments();
    }
  }

  async checkForPendingDrafts(): Promise<void> {
    try {
      const latest = await this.draftService.getLatestDraft();
      if (latest) this.pendingDraft.set(latest);
    } catch (err) {
      console.warn('Failed to check for pending drafts:', err);
    }
  }

  restoreDraft(draft: AssessmentDraft): void {
    const baseItem = buildBaseAssessmentItemFromDraft(draft, this.assessmentsList());
    const restoredAsm = this.studioService.applyDraftToAssessmentItem(baseItem, draft);
    this.syncAssessmentInMemoryList(restoredAsm);
    this.pendingDraft.set(null);
    this.cb?.onOpenRestoredDraft(restoredAsm, draft);
    this.cb?.onToast({
      text: this.langService.isArabic() ? 'تمت استعادة المسودة' : 'Draft restored',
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

  getSelectedGradeTitle(): string {
    const code = this.selectedGrade();
    const opt = this.gradeOptions().find((g) => g.code === code);
    return opt ? (this.langService.isArabic() ? opt.titleAr : opt.titleEn || opt.titleAr) : code;
  }

  selectCurriculum(curr: CurriculumCode | 'ALL'): void {
    if (curr === 'ALL') return;
    this.hasUserSelectedGrade = true;
    this.selectedCurriculum.set(curr);
    this.saveLocalPref('spider_admin_selected_curriculum', curr);
    const firstGrade = this.pickDefaultGrade(this.gradeOptions());
    this.selectedGrade.set(firstGrade);
    this.saveLocalPref('spider_admin_selected_grade', firstGrade);
    this.visibleCount.set(this.visibleStep);
    this.loadAssessments();
  }

  selectGulfCountry(code: AdminGulfCountryCode | 'ALL'): void {
    if (code === 'ALL') return;
    this.selectedGulfCountry.set(code);
    this.saveLocalPref('spider_admin_selected_gulf_country', code);
    const options = this.gradeOptions();
    if (!options.some((g) => g.code === this.selectedGrade())) {
      const nextGrade = this.pickDefaultGrade(options);
      this.selectedGrade.set(nextGrade);
      this.saveLocalPref('spider_admin_selected_grade', nextGrade);
    }
    this.visibleCount.set(this.visibleStep);
    this.loadAssessments();
  }

  selectIntlDivision(code: AdminIntlDivisionCode | 'ALL'): void {
    if (code === 'ALL') return;
    this.selectedIntlDivision.set(code);
    this.saveLocalPref('spider_admin_selected_intl_division', code);
    const nextGrade = this.pickDefaultGrade(this.gradeOptions());
    this.selectedGrade.set(nextGrade);
    this.saveLocalPref('spider_admin_selected_grade', nextGrade);
    this.visibleCount.set(this.visibleStep);
    this.loadAssessments();
  }

  selectGrade(grade: string): void {
    this.hasUserSelectedGrade = true;
    this.selectedGrade.set(grade);
    this.saveLocalPref('spider_admin_selected_grade', grade);
    this.visibleCount.set(this.visibleStep);
    this.loadAssessments();
  }

  selectTerm(term: AcademicTermCode | 'ALL'): void {
    if (term === 'ALL') return;
    this.selectedTerm.set(term);
    this.saveLocalPref('spider_admin_selected_term', term);
    this.visibleCount.set(this.visibleStep);
    this.loadAssessments();
  }

  showMoreAssessments = () => this.visibleCount.update((count) => count + this.visibleStep);
  showLessAssessments = () => this.visibleCount.set(this.visibleStep);

  loadAssessments(forceRefresh = false): void {
    const curr = this.selectedCurriculum();
    const gr = this.selectedGrade();
    const tm = this.selectedTerm();
    if (!gr) return;

    this.assessmentsFetchSub?.unsubscribe();
    const generation = ++this.assessmentsLoadGeneration;

    this.isLoading.set(true);

    this.assessmentsFetchSub = this.studioService.fetchAssessments(curr, gr, tm).subscribe({
      next: (res) => {
        if (generation !== this.assessmentsLoadGeneration) return;
        this.isLoading.set(false);
        const raw = Array.isArray(res?.data) ? res.data : [];
        const items: AssessmentItem[] = raw
          .map((a: any) => this.studioService.mapDocToAssessmentItem(a))
          .map((item: AssessmentItem) => {
            const localDraft = this.draftService.getDraftSync(item.id);
            if (localDraft?.questions?.length) {
              if (isLocalDraftNewerThanServer(localDraft, item.updatedAt)) {
                return this.studioService.applyDraftToAssessmentItem(item, localDraft);
              }
              this.draftService.deleteDraft(item.id).catch(() => {});
            }
            return item;
          });
        this.assessmentsList.set(items);
        this.studioService.setCachedAssessments(curr, gr, tm, items);
        this.checkForPendingDrafts();
      },
      error: () => {
        if (generation !== this.assessmentsLoadGeneration) return;
        this.isLoading.set(false);
        const fallback = this.studioService.getCachedAssessments(curr, gr, tm, 24 * 60 * 60 * 1000);
        this.assessmentsList.set(fallback || []);
      }
    });
  }

  syncAssessmentInMemoryList(updatedAsm: AssessmentItem): void {
    const cloned: AssessmentItem = JSON.parse(JSON.stringify(updatedAsm));
    this.assessmentsList.update((list) => list.map((a) => (a.id === cloned.id ? cloned : a)));
    this.studioService.setCachedAssessments(
      cloned.curriculum,
      cloned.gradeLevel,
      cloned.term,
      this.assessmentsList()
    );
  }

  // Create Assessment Modal
  openCreateModal(): void {
    this.createGulfCountry.set(this.selectedGulfCountry());
    this.createIntlDivision.set(this.selectedIntlDivision());
    const options = this.catalog.resolveGradesForCurriculum(
      this.selectedCurriculum(),
      this.createGulfCountry(),
      this.createIntlDivision()
    );
    const initialGrade = options.some((g) => g.code === this.selectedGrade())
      ? this.selectedGrade()
      : this.pickDefaultGrade(options);

    this.createErrorMessage.set(null);
    this.isRefSheetActiveInCreate.set(false);
    this.createForm.set({
      ...buildEmptyAssessmentCreateForm(),
      curriculum: this.selectedCurriculum(),
      gradeLevel: initialGrade,
      term: this.selectedTerm()
    });
    this.isCreateModalOpen.set(true);
  }

  closeCreateModal(): void {
    this.createErrorMessage.set(null);
    this.isCreateModalOpen.set(false);
    this.cb?.onResetEditorOverlays();
  }

  setCreateAssessmentType(type: 'QUIZ' | 'HOMEWORK' | 'COMPREHENSIVE_EXAM'): void {
    this.createForm.update((prev) => ({
      ...prev,
      assessmentType: type,
      durationMinutes: type === 'HOMEWORK' ? 60 : type === 'COMPREHENSIVE_EXAM' ? 45 : 20,
      maxAttempts: type === 'HOMEWORK' ? 5 : 1,
      requiresTeacherReview: type === 'HOMEWORK' ? true : prev.requiresTeacherReview
    }));
  }

  toggleCreateMultiModule(): void {
    this.createForm.update((f) => ({
      ...f,
      isMultiModule: !f.isMultiModule,
      module1TimeMinutes: f.module1TimeMinutes || 35,
      module2TimeMinutes: f.module2TimeMinutes || 35
    }));
  }

  onCurriculumChangeInCreate(curr: CurriculumCode): void {
    const options = this.catalog.resolveGradesForCurriculum(
      curr,
      this.createGulfCountry(),
      this.createIntlDivision()
    );
    this.createForm.update((f) => ({
      ...f,
      curriculum: curr,
      gradeLevel: this.pickDefaultGrade(options),
      unitPackageId: null,
      lectureId: null
    }));
  }

  selectCreateGulfCountry(code: AdminGulfCountryCode): void {
    this.createGulfCountry.set(code);
    const options = this.catalog.resolveGradesForCurriculum('GULF', code, this.createIntlDivision());
    if (!options.some((g) => g.code === this.createForm().gradeLevel)) {
      this.onGradeChangeInCreate(this.pickDefaultGrade(options));
    }
  }

  selectCreateIntlDivision(code: AdminIntlDivisionCode): void {
    this.createIntlDivision.set(code);
    const options = this.catalog.resolveGradesForCurriculum(
      'INTERNATIONAL',
      this.createGulfCountry(),
      code
    );
    this.onGradeChangeInCreate(this.pickDefaultGrade(options));
  }

  onGradeChangeInCreate = (grade: string) =>
    this.createForm.update((f) => ({ ...f, gradeLevel: grade, unitPackageId: null, lectureId: null }));
  onTermChangeInCreate = (term: AcademicTermCode) =>
    this.createForm.update((f) => ({ ...f, term, unitPackageId: null, lectureId: null }));

  setReferenceSheetActiveInCreate(active: boolean): void {
    this.isRefSheetActiveInCreate.set(active);
    if (!active) this.createForm.update((f) => ({ ...f, referenceSheetUrl: null }));
  }

  onReferenceSheetUploadedInCreate(url: string): void {
    if (url) {
      this.createForm.update((f) => ({ ...f, referenceSheetUrl: url }));
      this.isRefSheetActiveInCreate.set(true);
      this.cb?.onToast({ text: 'تم رفع ورقة القوانين', type: 'success' });
    }
  }

  removeReferenceSheetInCreate(): void {
    this.createForm.update((f) => ({ ...f, referenceSheetUrl: null }));
    this.isRefSheetActiveInCreate.set(false);
  }

  saveNewAssessment(): void {
    this.createErrorMessage.set(null);
    const form = this.createForm();
    const validationErr = validateCreateAssessmentSettings(form, this.langService.isArabic());
    if (validationErr) {
      this.createErrorMessage.set(validationErr);
      this.cb?.onToast({ text: validationErr, type: 'error' });
      return;
    }

    this.cb?.onSetSaving(true);
    const isHw = form.assessmentType === 'HOMEWORK';
    const payload = this.studioService.buildCreatePayload(form);

    this.studioService.createAssessment(payload).subscribe({
      next: async (res) => {
        await this.draftService.deleteDraft('new_assessment_draft');
        if (res?.data?._id || res?.data?.id) {
          await this.draftService.deleteDraft(res.data._id || res.data.id);
        }
        this.pendingDraft.set(null);
        this.cb?.onSetSaving(false);
        this.studioService.invalidateAllCaches();
        this.closeCreateModal();
        this.loadAssessments(true);
        const successLabel = isHw
          ? this.langService.isArabic() ? 'تم إنشاء الواجب المنزلي' : 'Homework Created'
          : this.langService.isArabic() ? 'تم إنشاء الامتحان' : 'Assessment Created';
        this.cb?.onToast({ text: `${successLabel} (${form.gradeLevel})`, type: 'success' });
      },
      error: (err) => {
        this.cb?.onSetSaving(false);
        const msg = this.studioService.extractHttpError(
          err,
          'تعذر الإنشاء. راجع البيانات.',
          this.langService.isArabic()
        );
        this.createErrorMessage.set(msg);
        this.cb?.onToast({ text: msg, type: 'error' });
      }
    });
  }

  // Card Actions
  togglePublish(item: AssessmentItem): void {
    const nextState = !item.isPublished;
    const actionText = nextState ? 'نشر وتفعيل' : 'إلغاء نشر';
    if (nextState && (!item.questions || item.questions.length === 0)) {
      this.cb?.onToast({ text: 'لا يمكن نشر كويز فارغ.', type: 'error' });
      return;
    }
    this.cb?.onConfirm(
      `${actionText} الامتحان`,
      `${actionText} "${item.titleAr}"؟`,
      () => {
        this.studioService.patchAssessment(item.id, { is_published: nextState }).subscribe({
          next: (res) => {
            this.studioService.invalidateAllCaches();
            const freshUpdatedAt = res?.data?.updatedAt
              ? new Date(res.data.updatedAt).toISOString()
              : item.updatedAt;
            this.assessmentsList.update((list) =>
              list.map((a) =>
                a.id === item.id ? { ...a, isPublished: nextState, updatedAt: freshUpdatedAt } : a
              )
            );
            this.cb?.onToast({ text: `تم ${actionText} الامتحان`, type: 'success' });
          },
          error: (err) => {
            this.cb?.onToast({
              text: err?.error?.message || `تعذر ${actionText} الامتحان.`,
              type: 'error'
            });
          }
        });
      },
      !nextState,
      nextState ? 'نعم، انشر الامتحان' : 'نعم، ألغِ النشر',
      'تراجع'
    );
  }

  toggleFree(item: AssessmentItem, event?: Event): void {
    event?.stopPropagation();
    if (item.assessmentType === 'HOMEWORK') {
      this.cb?.onToast({
        text: this.langService.isArabic()
          ? 'الواجب للمشتركين فقط'
          : 'Homework is private for subscribed students',
        type: 'warning'
      });
      return;
    }
    const previousStatus = !!item.isFree;
    const newStatus = !previousStatus;
    this.assessmentsList.update((list) =>
      list.map((a) => (a.id === item.id ? { ...a, isFree: newStatus } : a))
    );
    this.studioService.toggleFree(item.id).subscribe({
      next: (res) => {
        const freshUpdatedAt = res?.data?.updatedAt
          ? new Date(res.data.updatedAt).toISOString()
          : item.updatedAt;
        this.assessmentsList.update((list) =>
          list.map((a) => (a.id === item.id ? { ...a, updatedAt: freshUpdatedAt } : a))
        );
        const text =
          res?.message ||
          (newStatus
            ? this.langService.isArabic() ? 'الكويز متاح مجاناً' : 'Quiz is now free'
            : this.langService.isArabic() ? 'الكويز للمشتركين فقط' : 'Quiz is private for subscribers');
        this.cb?.onToast({ text, type: 'success' });
        this.studioService.invalidateScopeCache(
          this.selectedCurriculum(),
          this.selectedGrade(),
          this.selectedTerm()
        );
      },
      error: (err) => {
        this.assessmentsList.update((list) =>
          list.map((a) => (a.id === item.id ? { ...a, isFree: previousStatus } : a))
        );
        const errMsg = this.studioService.extractHttpError(
          err,
          this.langService.isArabic()
            ? 'تعذر تعديل حالة إتاحة الامتحان'
            : 'Failed to update assessment free status',
          this.langService.isArabic()
        );
        this.cb?.onToast({ text: errMsg, type: 'error' });
      }
    });
  }

  deleteAssessment(item: AssessmentItem): void {
    this.cb?.onConfirm(
      'حذف الامتحان',
      `حذف امتحان "${item.titleAr}" نهائياً؟`,
      () => {
        this.studioService.deleteAssessment(item.id).subscribe({
          next: async () => {
            await this.draftService.deleteDraft(item.id);
            void this.aiExtractionSessionService.deleteSession(item.id);
            if (
              this.pendingDraft()?.draftId === item.id ||
              this.pendingDraft()?.assessmentId === item.id
            ) {
              this.pendingDraft.set(null);
            }
            this.studioService.invalidateAllCaches();
            this.assessmentsList.update((list) => list.filter((a) => a.id !== item.id));
            this.cb?.onToast({ text: 'تم حذف الامتحان', type: 'warning' });
          },
          error: (err) => {
            this.cb?.onToast({ text: err?.error?.message || 'تعذر حذف الامتحان', type: 'error' });
          }
        });
      },
      true,
      'نعم، احذف',
      'إلغاء'
    );
  }

  private pickDefaultGrade(options: IGradeOption[]): string {
    const active = this.catalog.activeGrades();
    return options.find((g) => active.includes(g.code))?.code || options[0]?.code || '';
  }

  private saveLocalPref(key: string, val: string): void {
    if (isPlatformBrowser(this.platformId)) {
      try { localStorage.setItem(key, val); } catch {}
    }
  }

  private restoreSavedFilters(): void {
    if (!isPlatformBrowser(this.platformId)) return;
    const saved = readSavedAdminScopeFilters();
    if (saved.curriculum) this.selectedCurriculum.set(saved.curriculum);
    if (saved.gulfCountry) this.selectedGulfCountry.set(saved.gulfCountry);
    if (saved.intlDivision) this.selectedIntlDivision.set(saved.intlDivision);
    if (saved.grade) {
      this.selectedGrade.set(saved.grade);
      if (saved.curriculum === 'INTERNATIONAL') {
        this.selectedIntlDivision.set(
          this.catalog.detectIntlDivisionForGrade(saved.grade) || 'AMERICAN_CURRICULUM'
        );
      }
    }
    if (saved.term) this.selectedTerm.set(saved.term);
  }
}
