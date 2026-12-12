import {
  Component,
  ChangeDetectionStrategy,
  signal,
  computed,
  inject,
  OnInit,
  OnDestroy,
  output,
  PLATFORM_ID,
  HostListener
} from '@angular/core';
import { CommonModule, isPlatformBrowser } from '@angular/common';
import { Subscription } from 'rxjs';
import {
  AcademicTermCode,
  CurriculumCode,
  IAdminAssessmentQuestion,
  IAssessmentExtractionSource,
  ICachedFileSession,
  IGradeOption
} from '@core/models';
import { curriculumHasTerms } from '../../../core/constants/curriculum-tree.constant';
import { LangService } from '../../../core/seo-theme-i18n/lang.service';
import { AssessmentDraftService } from '../../../core/offline-db/assessment-draft.service';
import { AssessmentDraft } from '../../../core/offline-db/assessment-draft.models';
import { AiExtractionSessionService } from '../../../core/offline-db/ai-extraction-session.service';
import { UiLayoutService } from '../../../core/services/ui-layout.service';
import { AppIconComponent } from '../../../shared/components/app-icon/app-icon.component';
import { ISliceResult } from '../../../shared/components/manual-image-slicer-modal/manual-image-slicer-modal.models';
import {
  AdminCurriculumCatalogService,
  AdminGulfCountryCode,
  AdminIntlDivisionCode
} from '../shared/admin-curriculum-catalog.service';
import { AdminCurriculumFilterBarComponent } from '../shared/admin-curriculum-filter-bar/admin-curriculum-filter-bar.component';
import {
  AdminDraftBannerComponent,
  AdminDraftBannerSummary
} from '../shared/admin-draft-banner/admin-draft-banner.component';
import { AdminConfirmDialogComponent } from '../shared/admin-confirm-dialog/admin-confirm-dialog.component';
import { AssessmentItem, AssessmentSettingsFormValue } from './assessment-studio.models';
import { AssessmentStudioService } from './services/assessment-studio.service';
import { AssessmentEditorStore } from './services/assessment-editor.store';
import { AssessmentCreateModalComponent } from './assessment-create-modal/assessment-create-modal.component';
import { AssessmentEditorModalComponent } from './assessment-editor-modal/assessment-editor-modal.component';

@Component({
  selector: 'app-assessment-studio',
  standalone: true,
  imports: [
    CommonModule,
    AppIconComponent,
    AdminCurriculumFilterBarComponent,
    AdminDraftBannerComponent,
    AdminConfirmDialogComponent,
    AssessmentCreateModalComponent,
    AssessmentEditorModalComponent
  ],
  providers: [AssessmentEditorStore],
  templateUrl: './assessment-studio.component.html',
  styleUrl: './assessment-studio.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class AssessmentStudioComponent implements OnInit, OnDestroy {
  readonly langService = inject(LangService);
  private readonly platformId = inject(PLATFORM_ID);
  readonly draftService = inject(AssessmentDraftService);
  private readonly aiExtractionSessionService = inject(AiExtractionSessionService);
  private readonly uiLayoutService = inject(UiLayoutService);
  readonly catalog = inject(AdminCurriculumCatalogService);
  private readonly studioService = inject(AssessmentStudioService);
  readonly editorStore = inject(AssessmentEditorStore);

  readonly toastTriggered = output<{ text: string; type: 'success' | 'warning' | 'error' }>();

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
  readonly isSaving = this.editorStore.isSaving;
  readonly visibleStep = 4;
  readonly visibleCount = signal<number>(4);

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

  readonly scopedAssessments = computed<AssessmentItem[]>(() =>
    this.assessmentsList().filter(
      (a) =>
        a.curriculum === this.selectedCurriculum() &&
        a.gradeLevel === this.selectedGrade() &&
        (!this.currentCurriculumHasTerms() || a.term === this.selectedTerm())
    )
  );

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

  // Create Modal State
  readonly isCreateModalOpen = signal<boolean>(false);
  readonly createErrorMessage = signal<string | null>(null);
  readonly isRefSheetActiveInCreate = signal<boolean>(false);
  readonly createForm = signal<AssessmentSettingsFormValue>(this.buildEmptyCreateForm());

  // Confirm Dialog State
  readonly confirmDialog = signal<{
    isOpen: boolean;
    title: string;
    message: string;
    confirmLabel: string;
    cancelLabel: string;
    isDestructive: boolean;
    action: () => void;
  }>({
    isOpen: false,
    title: '',
    message: '',
    confirmLabel: 'تأكيد',
    cancelLabel: 'إلغاء',
    isDestructive: false,
    action: () => {}
  });

  // Direct references to Editor Store signals
  readonly isEditorOpen = this.editorStore.isEditorOpen;
  readonly editorActiveTab = this.editorStore.editorActiveTab;
  readonly activeAssessment = this.editorStore.activeAssessment;
  readonly autoRegradeWarning = this.editorStore.autoRegradeWarning;
  readonly editorErrorMessage = this.editorStore.editorErrorMessage;
  readonly isRefSheetActiveInEditor = this.editorStore.isRefSheetActiveInEditor;
  readonly newQuestionType = this.editorStore.newQuestionType;
  readonly newQuestionTextAr = this.editorStore.newQuestionTextAr;
  readonly newQuestionImageUrl = this.editorStore.newQuestionImageUrl;
  readonly newQuestionOptions = this.editorStore.newQuestionOptions;
  readonly newQuestionAcceptedAnswers = this.editorStore.newQuestionAcceptedAnswers;
  readonly newQuestionCorrectIndex = this.editorStore.newQuestionCorrectIndex;
  readonly newQuestionPoints = this.editorStore.newQuestionPoints;
  readonly newQuestionModuleIndex = this.editorStore.newQuestionModuleIndex;
  readonly newQuestionYoutubeUrl = this.editorStore.newQuestionYoutubeUrl;
  readonly newQuestionSolutionType = this.editorStore.newQuestionSolutionType;
  readonly editingQuestionId = this.editorStore.editingQuestionId;
  readonly moduleFilterTab = this.editorStore.moduleFilterTab;
  readonly module1QuestionsCount = this.editorStore.module1QuestionsCount;
  readonly module2QuestionsCount = this.editorStore.module2QuestionsCount;
  readonly editorFilteredQuestions = this.editorStore.editorFilteredQuestions;
  readonly isAiExtractionModalOpen = this.editorStore.isAiExtractionModalOpen;
  readonly cachedFileSession = this.editorStore.cachedFileSession;
  readonly isManualSlicerOpen = this.editorStore.isManualSlicerOpen;
  readonly activeQuestionForSlicing = this.editorStore.activeQuestionForSlicing;
  private readonly assessmentFileSessions = this.editorStore.assessmentFileSessions;

  private get autoPersistSub(): Subscription | null {
    return this.editorStore.autoPersistSub;
  }

  private set autoPersistSub(sub: Subscription | null) {
    this.editorStore.autoPersistSub = sub;
  }

  constructor() {
    this.editorStore.bindCallbacks({
      modalNavId: 'assessment-studio-editor',
      onToast: (t) => this.toastTriggered.emit(t),
      onSyncItem: (asm) => this.syncAssessmentInMemoryList(asm),
      onSavedSuccess: (savedAsm, wasRegrade) => {
        this.studioService.invalidateAllCaches();
        this.pendingDraft.set(null);
        this.loadAssessments(true);
        this.toastTriggered.emit({
          text: wasRegrade ? 'تم الحفظ وإعادة التصحيح' : `تم حفظ الامتحان (${savedAsm.titleAr})`,
          type: 'success'
        });
      },
      onClosed: () => {},
      onConfirmDeleteQuestion: (order, confirmFn) => {
        this.openConfirm(
          'حذف السؤال',
          `حذف السؤال #${order}؟`,
          confirmFn,
          true,
          'نعم، احذف السؤال',
          'إلغاء'
        );
      },
      onTriggerDraftAutoSave: (immediate) => this.triggerDraftAutoSave(immediate)
    });
  }

  ngOnInit(): void {
    this.uiLayoutService.suppressFooter(true);
    this.checkForPendingDrafts();
    this.restoreSavedFilters();

    this.catalog.loadTracksMetadata().subscribe({
      next: () => {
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

  ngOnDestroy(): void {
    this.editorStore.isDestroyed = true;
    this.uiLayoutService.restoreFooter();
    this.editorStore.isQuestionDrawerOpen.set(false);
    this.editorStore.isExamOptionsOpen.set(false);
    this.editorStore.isMathKeyboardOpen.set(false);
    this.editorStore.mathKeyboardTarget.set(null);
  }

  @HostListener('window:beforeunload')
  onBeforeUnload(): void {
    if (this.isEditorOpen() && this.activeAssessment()) {
      this.triggerDraftAutoSave(true);
    }
  }

  // =========================================================================
  // Draft Helpers
  // =========================================================================

  triggerDraftAutoSave(immediate = false): void {
    this.editorStore.executeDraftAutoSave(immediate);
  }

  async checkForPendingDrafts(): Promise<void> {
    try {
      const latest = await this.draftService.getLatestDraft();
      if (latest) {
        this.pendingDraft.set(latest);
      }
    } catch (err) {
      console.warn('Failed to check for pending drafts:', err);
    }
  }

  formatDraftTime(timestamp?: number): string {
    if (!timestamp) return '';
    return new Date(timestamp).toLocaleTimeString(this.langService.isArabic() ? 'ar-EG' : 'en-US', {
      hour: '2-digit',
      minute: '2-digit',
      day: 'numeric',
      month: 'short'
    });
  }

  formatScheduleDateTime(iso?: string | null): string {
    if (!iso) return '';
    const parsed = new Date(iso);
    if (Number.isNaN(parsed.getTime())) return iso;
    return parsed.toLocaleString(this.langService.isArabic() ? 'ar-EG' : 'en-US', {
      dateStyle: 'short',
      timeStyle: 'short'
    });
  }

  restoreDraft(draft: AssessmentDraft): void {
    const existingItem = this.assessmentsList().find(
      (a) => a.id === (draft.assessmentId || draft.draftId)
    );
    const baseItem: AssessmentItem = existingItem || {
      id: draft.assessmentId || draft.draftId,
      titleAr: draft.titleAr || '',
      titleEn: draft.titleEn || '',
      curriculum: draft.curriculum,
      gradeLevel: draft.gradeLevel,
      term: draft.term,
      calculatorType: draft.calculatorType,
      referenceSheetUrl: draft.referenceSheetUrl || null,
      durationMinutes: draft.durationMinutes || 45,
      isMultiModule: !!draft.isMultiModule,
      module1TimeMinutes: draft.module1TimeMinutes || 35,
      module2TimeMinutes: draft.module2TimeMinutes || 35,
      passPercentage: draft.passPercentage || 60,
      maxAttempts: draft.maxAttempts || 1,
      isScheduled: !!draft.isScheduled,
      availableFrom: draft.availableFrom || null,
      availableUntil: draft.availableUntil || null,
      isPlacementTest: !!draft.isPlacementTest,
      requiresTeacherReview: !!draft.requiresTeacherReview,
      requiresPassToUnlockNext: draft.requiresPassToUnlockNext !== false,
      totalPoints:
        draft.totalPoints ||
        (draft.questions || []).reduce((sum, q) => sum + (q.points || 1), 0),
      isPublished: false,
      submissionsCount: 0,
      questions: draft.questions || []
    };

    const restoredAsm = this.studioService.applyDraftToAssessmentItem(baseItem, draft);
    this.activeAssessment.set(restoredAsm);
    this.syncAssessmentInMemoryList(restoredAsm);
    this.isRefSheetActiveInEditor.set(Boolean(restoredAsm.referenceSheetUrl));
    this.editorActiveTab.set('QUESTIONS');
    this.editorErrorMessage.set(null);
    this.autoRegradeWarning.set(false);
    this.editorStore.restoreComposerFromSnapshot(draft.composerSnapshot);
    this.isEditorOpen.set(true);
    this.pendingDraft.set(null);
    this.editorStore.hydrateExtractionSessionForAssessment(restoredAsm);

    this.toastTriggered.emit({
      text: this.langService.isArabic() ? 'تمت استعادة المسودة' : 'Draft restored',
      type: 'success'
    });
  }

  async discardDraft(draftId: string): Promise<void> {
    await this.draftService.deleteDraft(draftId);
    this.pendingDraft.set(null);
    this.toastTriggered.emit({
      text: this.langService.isArabic() ? 'تم حذف المسودة' : 'Draft discarded',
      type: 'warning'
    });
  }

  // =========================================================================
  // Scope Filtering & Catalog
  // =========================================================================

  hasCurriculumTerms(curr: string | null | undefined): boolean {
    return curriculumHasTerms(curr);
  }

  getSelectedGradeTitle(): string {
    const code = this.selectedGrade();
    const opt = this.gradeOptions().find((g) => g.code === code);
    return opt ? (this.langService.isArabic() ? opt.titleAr : opt.titleEn || opt.titleAr) : code;
  }

  selectCurriculum(curr: CurriculumCode | 'ALL'): void {
    if (curr === 'ALL') return;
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

  showMoreAssessments(): void {
    this.visibleCount.update((count) => count + this.visibleStep);
  }

  showLessAssessments(): void {
    this.visibleCount.set(this.visibleStep);
  }

  // =========================================================================
  // Assessment Loading & Caching (Unified SwrCacheService)
  // =========================================================================

  loadAssessments(forceRefresh = false): void {
    const curr = this.selectedCurriculum();
    const gr = this.selectedGrade();
    const tm = this.selectedTerm();
    if (!gr) return;

    if (!forceRefresh) {
      const freshCached = this.studioService.getCachedAssessments(curr, gr, tm, 60_000);
      if (freshCached) {
        this.assessmentsList.set(freshCached);
        this.isLoading.set(false);
        return;
      }
      const staleCached = this.studioService.getCachedAssessments(curr, gr, tm, 24 * 60 * 60 * 1000);
      if (staleCached && staleCached.length > 0) {
        this.assessmentsList.set(staleCached);
        this.isLoading.set(false);
      } else {
        this.isLoading.set(true);
      }
    } else {
      this.isLoading.set(true);
    }

    this.studioService.fetchAssessments(curr, gr, tm).subscribe({
      next: (res) => {
        this.isLoading.set(false);
        const raw = Array.isArray(res?.data) ? res.data : [];
        const items: AssessmentItem[] = raw
          .map((a: any) => this.studioService.mapDocToAssessmentItem(a))
          .map((item: AssessmentItem) => {
            const localDraft = this.draftService.getDraftSync(item.id);
            return localDraft?.questions?.length
              ? this.studioService.applyDraftToAssessmentItem(item, localDraft)
              : item;
          });
        this.assessmentsList.set(items);
        this.studioService.setCachedAssessments(curr, gr, tm, items);
        this.checkForPendingDrafts();
      },
      error: () => {
        this.isLoading.set(false);
        if (!this.studioService.getCachedAssessments(curr, gr, tm, 24 * 60 * 60 * 1000)) {
          this.assessmentsList.set([]);
        }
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

  // =========================================================================
  // Create Assessment Modal
  // =========================================================================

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
      ...this.buildEmptyCreateForm(),
      curriculum: this.selectedCurriculum(),
      gradeLevel: initialGrade,
      term: this.selectedTerm()
    });
    this.isCreateModalOpen.set(true);
  }

  closeCreateModal(): void {
    this.createErrorMessage.set(null);
    this.isCreateModalOpen.set(false);
    this.editorStore.isQuestionDrawerOpen.set(false);
    this.editorStore.isExamOptionsOpen.set(false);
    this.editorStore.isMathKeyboardOpen.set(false);
    this.editorStore.mathKeyboardTarget.set(null);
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
    const firstGrade = this.pickDefaultGrade(options);
    this.createForm.update((f) => ({
      ...f,
      curriculum: curr,
      gradeLevel: firstGrade,
      unitPackageId: null,
      lectureId: null
    }));
  }

  selectCreateGulfCountry(code: AdminGulfCountryCode): void {
    this.createGulfCountry.set(code);
    const options = this.catalog.resolveGradesForCurriculum(
      'GULF',
      code,
      this.createIntlDivision()
    );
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

  onGradeChangeInCreate(grade: string): void {
    this.createForm.update((f) => ({
      ...f,
      gradeLevel: grade,
      unitPackageId: null,
      lectureId: null
    }));
  }

  onTermChangeInCreate(term: AcademicTermCode): void {
    this.createForm.update((f) => ({
      ...f,
      term,
      unitPackageId: null,
      lectureId: null
    }));
  }

  setReferenceSheetActiveInCreate(active: boolean): void {
    this.isRefSheetActiveInCreate.set(active);
    if (!active) {
      this.createForm.update((f) => ({ ...f, referenceSheetUrl: null }));
    }
  }

  onReferenceSheetUploadedInCreate(url: string): void {
    if (url) {
      this.createForm.update((f) => ({ ...f, referenceSheetUrl: url }));
      this.isRefSheetActiveInCreate.set(true);
      this.toastTriggered.emit({ text: 'تم رفع ورقة القوانين', type: 'success' });
    }
  }

  removeReferenceSheetInCreate(): void {
    this.createForm.update((f) => ({ ...f, referenceSheetUrl: null }));
    this.isRefSheetActiveInCreate.set(false);
  }

  saveNewAssessment(): void {
    this.createErrorMessage.set(null);
    const form = this.createForm();
    const rawTitle = (form.titleAr || form.titleEn || '').trim();
    if (!rawTitle) {
      const msg = this.langService.isArabic() ? 'أدخل عنوان الامتحان' : 'Enter assessment title';
      this.createErrorMessage.set(msg);
      this.toastTriggered.emit({ text: msg, type: 'error' });
      return;
    }
    if (form.isScheduled) {
      if (!form.availableFrom && !form.availableUntil) {
        this.createErrorMessage.set('اضبط موعد الجدولة.');
        this.toastTriggered.emit({ text: 'اضبط موعد الجدولة.', type: 'error' });
        return;
      }
      if (form.availableFrom && form.availableUntil && new Date(form.availableUntil) <= new Date(form.availableFrom)) {
        this.createErrorMessage.set('يجب أن يلي الإغلاق البدء.');
        this.toastTriggered.emit({ text: 'يجب أن يلي الإغلاق البدء.', type: 'error' });
        return;
      }
    }

    this.isSaving.set(true);
    const isHw = form.assessmentType === 'HOMEWORK';
    const payload = this.studioService.buildCreatePayload(form);

    this.studioService.createAssessment(payload).subscribe({
      next: async (res) => {
        await this.draftService.deleteDraft('new_assessment_draft');
        if (res?.data?._id || res?.data?.id) {
          await this.draftService.deleteDraft(res.data._id || res.data.id);
        }
        this.pendingDraft.set(null);
        this.isSaving.set(false);
        this.studioService.invalidateAllCaches();
        this.closeCreateModal();
        this.loadAssessments(true);
        const successLabel = isHw
          ? this.langService.isArabic()
            ? 'تم إنشاء الواجب المنزلي'
            : 'Homework Created'
          : this.langService.isArabic()
            ? 'تم إنشاء الامتحان'
            : 'Assessment Created';
        this.toastTriggered.emit({
          text: `${successLabel} (${form.gradeLevel})`,
          type: 'success'
        });
      },
      error: (err) => {
        this.isSaving.set(false);
        const msg = this.studioService.extractHttpError(
          err,
          'تعذر الإنشاء. راجع البيانات.',
          this.langService.isArabic()
        );
        this.createErrorMessage.set(msg);
        this.toastTriggered.emit({ text: msg, type: 'error' });
      }
    });
  }

  // =========================================================================
  // Card Actions: Publish, Toggle Free, Delete
  // =========================================================================

  togglePublish(item: AssessmentItem): void {
    const nextState = !item.isPublished;
    const actionText = nextState ? 'نشر وتفعيل' : 'إلغاء نشر';
    if (nextState && (!item.questions || item.questions.length === 0)) {
      this.toastTriggered.emit({ text: 'لا يمكن نشر كويز فارغ.', type: 'error' });
      return;
    }

    this.openConfirm(
      `${actionText} الامتحان`,
      `${actionText} "${item.titleAr}"؟`,
      () => {
        this.studioService.patchAssessment(item.id, { is_published: nextState }).subscribe({
          next: () => {
            this.studioService.invalidateAllCaches();
            this.assessmentsList.update((list) =>
              list.map((a) => (a.id === item.id ? { ...a, isPublished: nextState } : a))
            );
            this.toastTriggered.emit({ text: `تم ${actionText} الامتحان`, type: 'success' });
          },
          error: (err) => {
            this.toastTriggered.emit({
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
      this.toastTriggered.emit({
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
        const text =
          res?.message ||
          (newStatus
            ? this.langService.isArabic()
              ? 'الكويز متاح مجاناً'
              : 'Quiz is now free'
            : this.langService.isArabic()
              ? 'الكويز للمشتركين فقط'
              : 'Quiz is private for subscribers');
        this.toastTriggered.emit({ text, type: 'success' });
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
        this.toastTriggered.emit({ text: errMsg, type: 'error' });
      }
    });
  }

  deleteAssessment(item: AssessmentItem): void {
    this.openConfirm(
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
            this.toastTriggered.emit({ text: 'تم حذف الامتحان', type: 'warning' });
          },
          error: (err) => {
            this.toastTriggered.emit({
              text: err?.error?.message || 'تعذر حذف الامتحان',
              type: 'error'
            });
          }
        });
      },
      true,
      'نعم، احذف',
      'إلغاء'
    );
  }

  // =========================================================================
  // Confirm Dialog
  // =========================================================================

  openConfirm(
    title: string,
    message: string,
    action: () => void,
    isDestructive = false,
    confirmLabel = 'تأكيد',
    cancelLabel = 'إلغاء'
  ): void {
    this.confirmDialog.set({
      isOpen: true,
      title,
      message,
      confirmLabel,
      cancelLabel,
      isDestructive,
      action
    });
  }

  closeConfirm(): void {
    this.confirmDialog.update((s) => ({ ...s, isOpen: false }));
  }

  proceedConfirm(): void {
    const act = this.confirmDialog().action;
    this.closeConfirm();
    if (act) act();
  }

  // =========================================================================
  // Editor Facade Delegates (Preserve external contract for specs & integrations)
  // =========================================================================

  openEditor(item: AssessmentItem, initialTab: 'SETTINGS' | 'QUESTIONS' = 'SETTINGS'): void {
    this.editorStore.openEditor(
      item,
      initialTab,
      this.selectedGulfCountry(),
      this.selectedIntlDivision()
    );
  }

  closeEditor(): void {
    this.editorStore.closeEditor();
  }

  saveAssessmentEditor(): void {
    this.editorStore.saveAssessmentEditor();
  }

  saveQuestion(autoPersist = true): boolean {
    return this.editorStore.saveQuestion(autoPersist);
  }

  addQuestion(autoPersist = true): boolean {
    return this.editorStore.saveQuestion(autoPersist);
  }

  editQuestion(q: IAdminAssessmentQuestion): void {
    this.editorStore.editQuestion(q);
  }

  cancelQuestionEdit(): void {
    this.editorStore.cancelQuestionEdit();
  }

  deleteQuestion(order: number): void {
    this.editorStore.deleteQuestion(order);
  }

  updateOption(index: number, value: string): void {
    this.editorStore.updateOption(index, value);
  }

  toggleEditorMultiModule(): void {
    this.editorStore.toggleEditorMultiModule();
  }

  selectModuleFilterTab(tab: 'ALL' | 1 | 2): void {
    this.editorStore.selectModuleFilterTab(tab);
  }

  selectComposerModule(mod: 1 | 2): void {
    this.editorStore.selectComposerModule(mod);
  }

  onQuestionImageUploaded(url: string): void {
    this.newQuestionImageUrl.set(url);
    this.triggerDraftAutoSave(true);
    this.toastTriggered.emit({ text: 'تم رفع صورة المسألة', type: 'success' });
  }

  openAiExtractionModal(): void {
    this.isAiExtractionModalOpen.set(true);
  }

  onQuestionsExtracted(extracted: IAdminAssessmentQuestion[]): void {
    this.editorStore.onQuestionsExtracted(extracted);
  }

  onFileSessionCached(session: ICachedFileSession): void {
    this.editorStore.onFileSessionCached(session);
  }

  onExtractionSourceUpdated(source: IAssessmentExtractionSource | null): void {
    this.editorStore.onExtractionSourceUpdated(source);
  }

  onManualSlicingRequestedFromExtraction(session: ICachedFileSession): void {
    this.editorStore.onManualSlicingRequestedFromExtraction(session);
  }

  openManualSlicerForExistingQuestion(q: IAdminAssessmentQuestion): void {
    this.editorStore.openManualSlicerForExistingQuestion(q);
  }

  openManualSlicerForComposer(): void {
    this.editorStore.openManualSlicerForComposer();
  }

  onManualSliceSaved(result: ISliceResult): void {
    this.editorStore.onManualSliceSaved(result);
  }

  autoPersistAssessmentToBackend(asm: AssessmentItem): void {
    this.editorStore.autoPersistAssessmentToBackend(asm);
  }

  // =========================================================================
  // Internal Helpers
  // =========================================================================

  private buildEmptyCreateForm(): AssessmentSettingsFormValue {
    return {
      assessmentType: 'QUIZ',
      titleAr: '',
      titleEn: '',
      curriculum: 'EGYPTIAN',
      gradeLevel: '',
      term: 'TERM_1',
      unitPackageId: null,
      lectureId: null,
      durationMinutes: 45,
      isMultiModule: false,
      module1TimeMinutes: 35,
      module2TimeMinutes: 35,
      passPercentage: 60,
      maxAttempts: 1,
      isScheduled: false,
      availableFrom: null,
      availableUntil: null,
      calculatorType: 'NONE',
      referenceSheetUrl: null,
      isPlacementTest: false,
      requiresTeacherReview: false,
      requiresPassToUnlockNext: true,
      xpReward: null
    };
  }

  private pickDefaultGrade(options: IGradeOption[]): string {
    const active = this.catalog.activeGrades();
    return options.find((g) => active.includes(g.code))?.code || options[0]?.code || '';
  }

  private saveLocalPref(key: string, val: string): void {
    if (isPlatformBrowser(this.platformId)) {
      try {
        localStorage.setItem(key, val);
      } catch {}
    }
  }

  private restoreSavedFilters(): void {
    if (!isPlatformBrowser(this.platformId)) return;
    try {
      const savedCurr = localStorage.getItem('spider_admin_selected_curriculum') as CurriculumCode | null;
      if (savedCurr) this.selectedCurriculum.set(savedCurr);

      const savedGulf = localStorage.getItem('spider_admin_selected_gulf_country') as AdminGulfCountryCode | null;
      if (savedGulf && ['SA', 'QA', 'AE', 'KW'].includes(savedGulf)) {
        this.selectedGulfCountry.set(savedGulf);
      }

      const savedIntl = localStorage.getItem('spider_admin_selected_intl_division') as AdminIntlDivisionCode | null;
      if (savedIntl === 'AMERICAN_CURRICULUM' || savedIntl === 'BRITISH_CURRICULUM') {
        this.selectedIntlDivision.set(savedIntl);
      }

      const savedGrade = localStorage.getItem('spider_admin_selected_grade');
      if (savedGrade) {
        this.selectedGrade.set(savedGrade);
        if (savedCurr === 'INTERNATIONAL') {
          this.selectedIntlDivision.set(
            this.catalog.detectIntlDivisionForGrade(savedGrade) || 'AMERICAN_CURRICULUM'
          );
        }
      }

      const savedTerm = localStorage.getItem('spider_admin_selected_term') as AcademicTermCode | null;
      if (savedTerm) this.selectedTerm.set(savedTerm);
    } catch {}
  }
}
