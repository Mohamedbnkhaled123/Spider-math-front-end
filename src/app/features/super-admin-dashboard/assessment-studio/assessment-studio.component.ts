import { Component, ChangeDetectionStrategy, computed, effect, signal, inject, OnInit, OnDestroy, output, HostListener } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Subscription } from 'rxjs';
import { AcademicTermCode, CurriculumCode, IAdminAssessmentQuestion, IAssessmentExtractionSource, ICachedFileSession } from '@core/models';
import { curriculumHasTerms } from '../../../core/constants/curriculum-tree.constant';
import { LangService } from '../../../core/seo-theme-i18n/lang.service';
import { AssessmentDraftService } from '../../../core/offline-db/assessment-draft.service';
import { AssessmentDraft } from '../../../core/offline-db/assessment-draft.models';
import { UiLayoutService } from '../../../core/services/ui-layout.service';
import { UiReloadStateService } from '../../../core/services/ui-reload-state.service';
import { ScrollRestorationService } from '../../../core/services/scroll-restoration.service';
import { AdminUiTriggerService } from '../../../core/services/admin-ui-trigger.service';
import { MathTopicsService } from '../../../core/services/math-topics.service';
import { AppIconComponent } from '../../../shared/components/app-icon/app-icon.component';
import { ISliceResult } from '../../../shared/components/manual-image-slicer-modal/manual-image-slicer-modal.models';
import { AdminCurriculumCatalogService, AdminGulfCountryCode, AdminIntlDivisionCode } from '../shared/admin-curriculum-catalog.service';
import { computeAssessmentModelAnswerStatus } from '../shared/assessment-model-answer-status.util';
import { AdminCurriculumFilterBarComponent } from '../shared/admin-curriculum-filter-bar/admin-curriculum-filter-bar.component';
import { AdminDraftBannerComponent } from '../shared/admin-draft-banner/admin-draft-banner.component';
import { AdminConfirmDialogComponent } from '../shared/admin-confirm-dialog/admin-confirm-dialog.component';
import { AssessmentItem, AssessmentSettingsFormValue } from './assessment-studio.models';
import { formatAssessmentScheduleIso, formatDraftTimestamp } from './assessment-studio-drafts.helper';
import { AssessmentStudioService, IQuestionIssueReportItem } from './services/assessment-studio.service';
import { AssessmentEditorStore } from './services/assessment-editor.store';
import { AssessmentStudioCatalogStore } from './services/assessment-studio-catalog.store';
import { AssessmentStudioFiltersStore } from './services/assessment-studio-filters.store';
import { AssessmentStudioFilterBarComponent } from './assessment-studio-filter-bar/assessment-studio-filter-bar.component';
import { AssessmentCreateModalComponent } from './assessment-create-modal/assessment-create-modal.component';
import { AssessmentEditorModalComponent } from './assessment-editor-modal/assessment-editor-modal.component';
import { MathTopicsManagerModalComponent } from './math-topics-manager-modal/math-topics-manager-modal.component';
import { AssessmentIssueReportsModalComponent } from './assessment-issue-reports-modal/assessment-issue-reports-modal.component';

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
    AssessmentEditorModalComponent,
    MathTopicsManagerModalComponent,
    AssessmentIssueReportsModalComponent,
    AssessmentStudioFilterBarComponent
  ],
  providers: [AssessmentEditorStore, AssessmentStudioCatalogStore, AssessmentStudioFiltersStore],
  templateUrl: './assessment-studio.component.html',
  styleUrl: './assessment-studio.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class AssessmentStudioComponent implements OnInit, OnDestroy {
  readonly langService = inject(LangService);
  readonly draftService = inject(AssessmentDraftService);
  private readonly uiLayoutService = inject(UiLayoutService);
  private readonly reloadState = inject(UiReloadStateService);
  private readonly scrollRestoration = inject(ScrollRestorationService);
  private readonly adminUiTrigger = inject(AdminUiTriggerService);
  readonly catalog = inject(AdminCurriculumCatalogService);
  private readonly studioService = inject(AssessmentStudioService);
  private readonly topicsService = inject(MathTopicsService);
  readonly editorStore = inject(AssessmentEditorStore);
  readonly catalogStore = inject(AssessmentStudioCatalogStore);
  readonly filtersStore = inject(AssessmentStudioFiltersStore);

  // Phase 1 Modals & Counters (Topics, Issue Reports Inbox, Reveal-Now)
  readonly isTopicsManagerOpen = signal<boolean>(false);
  readonly isIssueReportsOpen = signal<boolean>(false);
  readonly isLoadingIssueReports = signal<boolean>(false);
  readonly issueReportsList = signal<IQuestionIssueReportItem[]>([]);
  readonly openIssueReportsCount = signal<number>(0);
  readonly issueReportsFilter = signal<'OPEN' | 'RESOLVED' | 'DISMISSED' | 'ALL'>('OPEN');
  readonly revealingAssessmentId = signal<string | null>(null);

  private pendingReloadEditor: {
    assessmentId: string;
    tab: 'SETTINGS' | 'QUESTIONS';
    moduleFilterTab: 'ALL' | 1 | 2;
    editingQuestionId: string | null;
    isQuestionDrawerOpen: boolean;
  } | null = null;
  private pendingEditorPostOpen: {
    assessmentId: string;
    moduleFilterTab: 'ALL' | 1 | 2;
    editingQuestionId: string | null;
    isQuestionDrawerOpen: boolean;
  } | null = null;
  private hasAppliedInitialReloadState = false;

  readonly toastTriggered = output<{ text: string; type: 'success' | 'warning' | 'error' }>();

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

  // Direct Signal References to Catalog Store
  readonly pendingDraft = this.catalogStore.pendingDraft;
  readonly pendingDraftSummary = this.catalogStore.pendingDraftSummary;
  readonly selectedCurriculum = this.catalogStore.selectedCurriculum;
  readonly selectedGrade = this.catalogStore.selectedGrade;
  readonly selectedTerm = this.catalogStore.selectedTerm;
  readonly selectedGulfCountry = this.catalogStore.selectedGulfCountry;
  readonly selectedIntlDivision = this.catalogStore.selectedIntlDivision;
  readonly createGulfCountry = this.catalogStore.createGulfCountry;
  readonly createIntlDivision = this.catalogStore.createIntlDivision;
  readonly assessmentsList = this.catalogStore.assessmentsList;
  readonly isLoading = this.catalogStore.isLoading;
  readonly visibleStep = this.catalogStore.visibleStep;
  readonly visibleCount = this.catalogStore.visibleCount;
  readonly currentCurriculumHasTerms = this.catalogStore.currentCurriculumHasTerms;
  readonly gradeOptions = this.catalogStore.gradeOptions;
  readonly scopedAssessments = this.catalogStore.scopedAssessments;
  readonly totalItems = this.catalogStore.totalItems;
  readonly visibleAssessments = this.filtersStore.displayedAssessments;
  readonly getModelAnswerStatus = computeAssessmentModelAnswerStatus;
  readonly remainingAssessmentsCount = this.catalogStore.remainingAssessmentsCount;
  readonly nextAssessmentsBatchCount = this.catalogStore.nextAssessmentsBatchCount;
  readonly canShowMoreAssessments = this.catalogStore.canShowMoreAssessments;
  readonly canShowLessAssessments = this.catalogStore.canShowLessAssessments;
  readonly isCreateModalOpen = this.catalogStore.isCreateModalOpen;
  readonly createErrorMessage = this.catalogStore.createErrorMessage;
  readonly isRefSheetActiveInCreate = this.catalogStore.isRefSheetActiveInCreate;
  readonly createForm = this.catalogStore.createForm;

  // Duplicate placement test conflict detection per (curriculum, gradeLevel)
  readonly createPlacementConflictTitle = computed<string | null>(() => {
    const form = this.createForm();
    const conflict = this.assessmentsList().find(
      (a) => a.isPlacementTest && a.curriculum === form.curriculum && a.gradeLevel === form.gradeLevel
    );
    return conflict ? conflict.titleAr || conflict.titleEn || 'اختبار تحديد مستوى' : null;
  });

  readonly editorPlacementConflictTitle = computed<string | null>(() => {
    const active = this.activeAssessment();
    if (!active) return null;
    const conflict = this.assessmentsList().find(
      (a) =>
        a.id !== active.id &&
        a.isPlacementTest &&
        a.curriculum === active.curriculum &&
        a.gradeLevel === active.gradeLevel
    );
    return conflict ? conflict.titleAr || conflict.titleEn || 'اختبار تحديد مستوى' : null;
  });

  // Direct Signal References to Editor Store
  readonly isSaving = this.editorStore.isSaving;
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
    this.catalogStore.bindCallbacks({
      onToast: (t) => this.toastTriggered.emit(t),
      onConfirm: (title, msg, act, destructive, confirmLbl, cancelLbl) =>
        this.openConfirm(title, msg, act, destructive, confirmLbl, cancelLbl),
      onSetSaving: (saving) => this.isSaving.set(saving),
      onResetEditorOverlays: () => {
        this.editorStore.isQuestionDrawerOpen.set(false);
        this.editorStore.isExamOptionsOpen.set(false);
        this.editorStore.isMathKeyboardOpen.set(false);
        this.editorStore.mathKeyboardTarget.set(null);
      },
      onOpenRestoredDraft: (restoredAsm, draft) => {
        this.activeAssessment.set(restoredAsm);
        this.isRefSheetActiveInEditor.set(Boolean(restoredAsm.referenceSheetUrl));
        this.editorActiveTab.set('QUESTIONS');
        this.editorErrorMessage.set(null);
        this.autoRegradeWarning.set(false);
        this.editorStore.restoreComposerFromSnapshot(draft.composerSnapshot);
        this.isEditorOpen.set(true);
        this.editorStore.hydrateExtractionSessionForAssessment(restoredAsm);
      }
    });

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
      onConfirmDeleteQuestion: (order, confirmFn) =>
        this.openConfirm('حذف السؤال', `حذف السؤال #${order}؟`, confirmFn, true, 'نعم، احذف السؤال', 'إلغاء'),
      onConfirmDeleteQuestions: (count, confirmFn) =>
        this.openConfirm('حذف الأسئلة المحددة', `هل أنتِ متأكدة من حذف ${count} سؤال محدد نهائياً من الاختبار؟`, confirmFn, true, 'نعم، احذف المحدد', 'إلغاء'),
      onTriggerDraftAutoSave: (immediate) => this.triggerDraftAutoSave(immediate)
    });

    effect(() => {
      if (this.adminUiTrigger.pendingIssueReportsInbox() && this.adminUiTrigger.consumeIssueReportsInbox()) {
        this.openIssueReportsInbox();
      }
    });

    // Persist active modal, tab, editing question, and "See More" count for exact reload recovery
    effect(() => {
      const editorOpen = this.isEditorOpen();
      const active = this.activeAssessment();
      const createOpen = this.isCreateModalOpen();
      const visible = this.visibleCount();
      if (!this.hasAppliedInitialReloadState) return;
      const editorPayload =
        editorOpen && active?.id
          ? {
              assessmentId: active.id,
              tab: this.editorActiveTab(),
              moduleFilterTab: this.moduleFilterTab(),
              editingQuestionId: this.editingQuestionId(),
              isQuestionDrawerOpen: this.editorStore.isQuestionDrawerOpen()
            }
          : this.pendingReloadEditor;
      this.reloadState.saveViewState('admin_assessment_studio', {
        visibleCount: visible,
        createModalOpen: createOpen,
        editor: editorPayload
      });
    });

    effect(() => {
      const createOpen = this.isCreateModalOpen();
      const form = this.createForm();
      if (!this.hasAppliedInitialReloadState) return;
      if (createOpen) {
        this.reloadState.scheduleDraftSave('admin_assessment_create_draft', form);
      } else {
        this.reloadState.clearDraft('admin_assessment_create_draft');
      }
    });

    effect(() => {
      const target = this.pendingReloadEditor;
      const list = this.assessmentsList();
      if (!target || !list.length) return;
      const match = list.find((a) => a.id === target.assessmentId);
      if (!match) return;
      this.pendingReloadEditor = null;
      this.pendingEditorPostOpen = {
        assessmentId: match.id,
        moduleFilterTab: target.moduleFilterTab,
        editingQuestionId: target.editingQuestionId,
        isQuestionDrawerOpen: target.isQuestionDrawerOpen
      };
      this.openEditor(match, target.tab);
    });

    // Apply post-open editor state AFTER ViewTransition finishes updating activeAssessment/isEditorOpen
    effect(() => {
      const post = this.pendingEditorPostOpen;
      const open = this.isEditorOpen();
      const active = this.activeAssessment();
      if (!post || !open || !active || active.id !== post.assessmentId) return;
      this.pendingEditorPostOpen = null;
      this.editorStore.moduleFilterTab.set(post.moduleFilterTab);
      if (post.editingQuestionId && !this.editingQuestionId()) {
        const q = (active.questions || []).find((item) => item.id === post.editingQuestionId);
        if (q) this.editQuestion(q);
      }
      if (post.isQuestionDrawerOpen) {
        this.editorStore.isQuestionDrawerOpen.set(true);
      }
      this.scrollRestoration.notifyDynamicViewRestored();
    });
  }

  ngOnInit(): void {
    this.uiLayoutService.suppressFooter(true);
    type StudioSavedView = {
      visibleCount?: number;
      createModalOpen?: boolean;
      editor?: {
        assessmentId: string;
        tab: 'SETTINGS' | 'QUESTIONS';
        moduleFilterTab: 'ALL' | 1 | 2;
        editingQuestionId: string | null;
        isQuestionDrawerOpen: boolean;
      } | null;
    };
    const saved = this.reloadState.readReloadViewState<StudioSavedView>('admin_assessment_studio');
    const sessionSaved = this.reloadState.readSessionViewState<StudioSavedView>('admin_assessment_studio');

    this.catalogStore.initCatalog();
    this.topicsService.loadTopics();
    this.loadIssueReports('OPEN');

    if (saved) {
      if (typeof saved.visibleCount === 'number' && saved.visibleCount > this.visibleStep) {
        this.visibleCount.set(saved.visibleCount);
      }
      if (saved.createModalOpen) {
        this.openCreateModal();
        const draft = this.reloadState.readReloadDraft<Partial<AssessmentSettingsFormValue>>(
          'admin_assessment_create_draft'
        );
        if (draft) {
          this.createForm.update((curr) => ({ ...curr, ...draft }));
        }
        this.scrollRestoration.notifyDynamicViewRestored();
      } else if (saved.editor?.assessmentId) {
        this.pendingReloadEditor = saved.editor;
      }
    } else if (sessionSaved?.editor?.assessmentId) {
      this.pendingReloadEditor = sessionSaved.editor;
    }
    this.hasAppliedInitialReloadState = true;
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

  // Draft & Formatting Helpers
  triggerDraftAutoSave = (immediate = false) => this.editorStore.executeDraftAutoSave(immediate);
  checkForPendingDrafts = () => this.catalogStore.checkForPendingDrafts();
  formatDraftTime = (timestamp?: number) => formatDraftTimestamp(timestamp, this.langService.isArabic());
  formatScheduleDateTime = (iso?: string | null) =>
    formatAssessmentScheduleIso(iso, this.langService.isArabic());
  restoreDraft = (draft: AssessmentDraft) => this.catalogStore.restoreDraft(draft);
  discardDraft = (draftId: string) => this.catalogStore.discardDraft(draftId);

  // Catalog & Create Modal Facade
  hasCurriculumTerms = (curr: string | null | undefined) => curriculumHasTerms(curr);
  getSelectedGradeTitle = () => this.catalogStore.getSelectedGradeTitle();
  selectCurriculum = (curr: CurriculumCode | 'ALL') => { this.filtersStore.resetUnitAndSearchOnScopeChange(); this.catalogStore.selectCurriculum(curr); };
  selectGulfCountry = (code: AdminGulfCountryCode | 'ALL') => { this.filtersStore.resetUnitAndSearchOnScopeChange(); this.catalogStore.selectGulfCountry(code); };
  selectIntlDivision = (code: AdminIntlDivisionCode | 'ALL') => { this.filtersStore.resetUnitAndSearchOnScopeChange(); this.catalogStore.selectIntlDivision(code); };
  selectGrade = (grade: string) => { this.filtersStore.resetUnitAndSearchOnScopeChange(); this.catalogStore.selectGrade(grade); };
  selectTerm = (term: AcademicTermCode | 'ALL') => { this.filtersStore.resetUnitAndSearchOnScopeChange(); this.catalogStore.selectTerm(term); };
  showMoreAssessments = () => this.catalogStore.showMoreAssessments();
  showLessAssessments = () => this.catalogStore.showLessAssessments();
  moveAssessment = (list: readonly AssessmentItem[], idx: number, delta: -1 | 1) => this.filtersStore.moveAssessmentInList(list, idx, delta, (t) => this.toastTriggered.emit(t));
  loadAssessments = (forceRefresh = false) => this.catalogStore.loadAssessments(forceRefresh);
  syncAssessmentInMemoryList = (asm: AssessmentItem) => this.catalogStore.syncAssessmentInMemoryList(asm);
  openCreateModal = () => this.catalogStore.openCreateModal();
  closeCreateModal = () => this.catalogStore.closeCreateModal();
  setCreateAssessmentType = (type: 'QUIZ' | 'HOMEWORK' | 'COMPREHENSIVE_EXAM') =>
    this.catalogStore.setCreateAssessmentType(type);
  toggleCreateMultiModule = () => this.catalogStore.toggleCreateMultiModule();
  onCurriculumChangeInCreate = (curr: CurriculumCode) => this.catalogStore.onCurriculumChangeInCreate(curr);
  selectCreateGulfCountry = (code: AdminGulfCountryCode) => this.catalogStore.selectCreateGulfCountry(code);
  selectCreateIntlDivision = (code: AdminIntlDivisionCode) => this.catalogStore.selectCreateIntlDivision(code);
  onGradeChangeInCreate = (grade: string) => this.catalogStore.onGradeChangeInCreate(grade);
  onTermChangeInCreate = (term: AcademicTermCode) => this.catalogStore.onTermChangeInCreate(term);
  setReferenceSheetActiveInCreate = (active: boolean) =>
    this.catalogStore.setReferenceSheetActiveInCreate(active);
  onReferenceSheetUploadedInCreate = (url: string) =>
    this.catalogStore.onReferenceSheetUploadedInCreate(url);
  removeReferenceSheetInCreate = () => this.catalogStore.removeReferenceSheetInCreate();
  saveNewAssessment = () => this.catalogStore.saveNewAssessment();
  togglePublish = (item: AssessmentItem) => this.catalogStore.togglePublish(item);
  toggleFree = (item: AssessmentItem, event?: Event) => this.catalogStore.toggleFree(item, event);
  deleteAssessment = (item: AssessmentItem) => this.catalogStore.deleteAssessment(item);

  // Confirm Dialog
  openConfirm(
    title: string,
    message: string,
    action: () => void,
    isDestructive = false,
    confirmLabel = 'تأكيد',
    cancelLabel = 'إلغاء'
  ): void {
    this.confirmDialog.set({ isOpen: true, title, message, confirmLabel, cancelLabel, isDestructive, action });
  }
  closeConfirm = () => this.confirmDialog.update((s) => ({ ...s, isOpen: false }));
  proceedConfirm(): void {
    const act = this.confirmDialog().action;
    this.closeConfirm();
    if (act) act();
  }

  // Editor Facade Delegates
  openEditor(item: AssessmentItem, initialTab: 'SETTINGS' | 'QUESTIONS' = 'SETTINGS'): void {
    this.editorStore.openEditor(
      item,
      initialTab,
      this.selectedGulfCountry(),
      this.selectedIntlDivision()
    );
  }
  closeEditor = () => {
    this.pendingReloadEditor = null;
    this.pendingEditorPostOpen = null;
    this.editorStore.closeEditor();
  };
  saveAssessmentEditor = () => this.editorStore.saveAssessmentEditor();
  saveQuestion = (autoPersist = true) => this.editorStore.saveQuestion(autoPersist);
  addQuestion = (autoPersist = true) => this.editorStore.saveQuestion(autoPersist);
  editQuestion = (q: IAdminAssessmentQuestion) => this.editorStore.editQuestion(q);
  cancelQuestionEdit = () => this.editorStore.cancelQuestionEdit();
  deleteQuestion = (order: number) => this.editorStore.deleteQuestion(order);
  updateOption = (index: number, value: string) => this.editorStore.updateOption(index, value);
  toggleEditorMultiModule = () => this.editorStore.toggleEditorMultiModule();
  selectModuleFilterTab = (tab: 'ALL' | 1 | 2) => this.editorStore.selectModuleFilterTab(tab);
  selectComposerModule = (mod: 1 | 2) => this.editorStore.selectComposerModule(mod);
  onQuestionImageUploaded(url: string): void {
    this.newQuestionImageUrl.set(url);
    this.triggerDraftAutoSave(true);
    this.toastTriggered.emit({ text: 'تم رفع صورة المسألة', type: 'success' });
  }
  openAiExtractionModal = () => this.isAiExtractionModalOpen.set(true);
  onQuestionsExtracted = (extracted: IAdminAssessmentQuestion[]) =>
    this.editorStore.onQuestionsExtracted(extracted);
  onFileSessionCached = (session: ICachedFileSession) => this.editorStore.onFileSessionCached(session);
  onExtractionSourceUpdated = (source: IAssessmentExtractionSource | null) =>
    this.editorStore.onExtractionSourceUpdated(source);
  onManualSlicingRequestedFromExtraction = (session: ICachedFileSession) =>
    this.editorStore.onManualSlicingRequestedFromExtraction(session);
  openManualSlicerForExistingQuestion = (q: IAdminAssessmentQuestion) =>
    this.editorStore.openManualSlicerForExistingQuestion(q);
  openManualSlicerForComposer = () => this.editorStore.openManualSlicerForComposer();
  onManualSliceSaved = (result: ISliceResult) => this.editorStore.onManualSliceSaved(result);
  autoPersistAssessmentToBackend = (asm: AssessmentItem) =>
    this.editorStore.autoPersistAssessmentToBackend(asm);

  // Phase 1: Topics Manager, Issue Reports Inbox, and Delayed Reveal Unlock
  openTopicsManager(): void {
    this.topicsService.loadTopics(true);
    this.isTopicsManagerOpen.set(true);
  }

  openIssueReportsInbox(): void {
    this.isIssueReportsOpen.set(true);
    this.loadIssueReports(this.issueReportsFilter());
  }

  onIssueReportsFilterChange(status: 'OPEN' | 'RESOLVED' | 'DISMISSED' | 'ALL'): void {
    this.issueReportsFilter.set(status);
    this.loadIssueReports(status);
  }

  loadIssueReports(status: 'OPEN' | 'RESOLVED' | 'DISMISSED' | 'ALL' = this.issueReportsFilter()): void {
    this.isLoadingIssueReports.set(true);
    this.studioService.fetchIssueReports(status).subscribe({
      next: (res) => {
        this.issueReportsList.set(res?.data?.items || []);
        this.openIssueReportsCount.set(Number(res?.data?.openCount) || 0);
        this.isLoadingIssueReports.set(false);
      },
      error: () => {
        this.isLoadingIssueReports.set(false);
      }
    });
  }

  jumpToReportedQuestion(report: IQuestionIssueReportItem): void {
    this.isIssueReportsOpen.set(false);
    const localMatch = this.assessmentsList().find((a) => a.id === report.assessmentId);
    if (localMatch) {
      this.pendingEditorPostOpen = {
        assessmentId: localMatch.id,
        moduleFilterTab: 'ALL',
        editingQuestionId: report.questionId || null,
        isQuestionDrawerOpen: false
      };
      this.openEditor(localMatch, 'QUESTIONS');
      return;
    }

    if (report.curriculum && report.gradeLevel) {
      this.pendingReloadEditor = {
        assessmentId: report.assessmentId,
        tab: 'QUESTIONS',
        moduleFilterTab: 'ALL',
        editingQuestionId: report.questionId || null,
        isQuestionDrawerOpen: false
      };
      this.selectCurriculum(report.curriculum as CurriculumCode);
      this.selectGrade(report.gradeLevel);
      if (report.academicTerm) {
        this.selectTerm(report.academicTerm as AcademicTermCode);
      }
    }
  }

  isDelayedRevealLocked(item: AssessmentItem): boolean {
    if (!item.delayedAnswerReveal || item.answersRevealedManually) return false;
    if (!item.availableUntil) return true;
    const untilMs = new Date(item.availableUntil).getTime();
    return Number.isFinite(untilMs) ? Date.now() < untilMs : true;
  }

  revealAnswersNow(item: AssessmentItem): void {
    this.openConfirm(
      this.langService.isArabic() ? 'إظهار الدرجات والإجابات الآن' : 'Reveal Scores & Answers Now',
      this.langService.isArabic()
        ? `هل تريدين فتح الدرجات والحلول النموذجية فوراً لجميع الطلاب في "${item.titleAr}" قبل موعد الإغلاق؟`
        : `Unlock scores and step-by-step answers immediately for all students in "${item.titleEn || item.titleAr}"?`,
      () => {
        this.revealingAssessmentId.set(item.id);
        this.studioService.revealAnswersNow(item.id).subscribe({
          next: (res) => {
            this.revealingAssessmentId.set(null);
            const freshUpdatedAt = res?.data?.updatedAt
              ? new Date(res.data.updatedAt).toISOString()
              : item.updatedAt;
            const updated: AssessmentItem = {
              ...item,
              answersRevealedManually: true,
              updatedAt: freshUpdatedAt
            };
            this.syncAssessmentInMemoryList(updated);
            this.studioService.invalidateAllCaches();
            this.toastTriggered.emit({
              text: this.langService.isArabic()
                ? 'تم إظهار الدرجات والإجابات النموذجية للطلاب بنجاح'
                : 'Scores and answers revealed to students',
              type: 'success'
            });
          },
          error: () => {
            this.revealingAssessmentId.set(null);
            this.toastTriggered.emit({
              text: this.langService.isArabic()
                ? 'تعذر إظهار النتائج حالياً، حاولي مرة أخرى'
                : 'Failed to reveal results right now',
              type: 'error'
            });
          }
        });
      },
      false,
      this.langService.isArabic() ? 'نعم، إظهار الآن' : 'Yes, Reveal Now',
      this.langService.isArabic() ? 'إلغاء' : 'Cancel'
    );
  }
}
