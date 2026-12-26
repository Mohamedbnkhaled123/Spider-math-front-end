import {
  Component,
  ChangeDetectionStrategy,
  ElementRef,
  input,
  output,
  signal,
  computed,
  effect,
  inject,
  OnInit,
  viewChild
} from '@angular/core';
import { registerEscapeKeyHandler } from '../../../shared/utils/escape-key.util';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { AppIconComponent } from '../../../shared/components/app-icon/app-icon.component';
import { LangService } from '../../../core/seo-theme-i18n/lang.service';
import { AcademicTermCode, CurriculumCode } from '@core/models';
import {
  PendingEssayGrading,
  AllQuizSubmissionItem,
  QuestionAnswerDetail,
  StudentQuizGroup
} from './interactive-grading-studio.models';
import {
  AdminCurriculumCatalogService,
  AdminGulfCountryCode,
  AdminIntlDivisionCode
} from '../shared/admin-curriculum-catalog.service';
import { AdminCurriculumFilterBarComponent } from '../shared/admin-curriculum-filter-bar/admin-curriculum-filter-bar.component';
import { AdminPaginationComponent } from '../shared/admin-pagination/admin-pagination.component';
import { AdminConfirmDialogComponent } from '../shared/admin-confirm-dialog/admin-confirm-dialog.component';
import { SubmissionFilterableItem } from './services/grading-submissions-aggregator.util';
import { SubmissionsFeedViewsComponent } from './submissions-feed-views/submissions-feed-views.component';
import {
  EssayGradeRequest,
  QuestionNoteChangeRequest,
  QuestionNoteSaveRequest,
  SubmissionAnswersInspectorModalComponent
} from './submission-answers-inspector-modal/submission-answers-inspector-modal.component';
import { CanvasEssayGradingModalComponent } from './canvas-essay-grading-modal/canvas-essay-grading-modal.component';
import { SubmissionsDeleteModalComponent } from './submissions-delete-modal/submissions-delete-modal.component';
import { GradingSubmissionsStore } from './services/grading-submissions.store';
import { GradingCanvasInspectorStore } from './services/grading-canvas-inspector.store';
import { readSessionUiState, writeSessionUiState } from '../../../core/utils/session-ui-state.util';
import { UiReloadStateService } from '../../../core/services/ui-reload-state.service';
import { ScrollRestorationService } from '../../../core/services/scroll-restoration.service';
import { AdminUiTriggerService } from '../../../core/services/admin-ui-trigger.service';

// Re-export shared pure utilities for backwards compatibility with existing imports and specs
export {
  normalizeCurriculumCode,
  normalizeCountryCode,
  normalizeAcademicTermCode
} from '../shared/admin-curriculum-catalog.service';
export {
  normalizeTextAnswer as normalizeForMatch,
  isTextAnswerMatch as isTextAnswerEquivalent
} from '../shared/admin-math-answer.util';

/**
 * Spider Math Educational Platform (v2.2)
 * Phase 14: Interactive Grading & Quiz Submissions Studio
 *
 * Thin orchestrator delegating state & mutations to:
 * - GradingSubmissionsStore (filtering, pagination, grouping, SWR/memory cache, bulk hide/delete/restore)
 * - GradingCanvasInspectorStore (answers inspector, essay grading, approval, final score override, canvas modal)
 */
@Component({
  selector: 'app-interactive-grading-studio',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    AppIconComponent,
    AdminCurriculumFilterBarComponent,
    AdminPaginationComponent,
    AdminConfirmDialogComponent,
    SubmissionsFeedViewsComponent,
    SubmissionAnswersInspectorModalComponent,
    CanvasEssayGradingModalComponent,
    SubmissionsDeleteModalComponent
  ],
  providers: [GradingSubmissionsStore, GradingCanvasInspectorStore],
  templateUrl: './interactive-grading-studio.component.html',
  styleUrl: './interactive-grading-studio.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class InteractiveGradingStudioComponent implements OnInit {
  readonly langService = inject(LangService);
  readonly catalog = inject(AdminCurriculumCatalogService);
  readonly submissionsStore = inject(GradingSubmissionsStore);
  readonly inspectorStore = inject(GradingCanvasInspectorStore);
  private readonly reloadState = inject(UiReloadStateService);
  private readonly scrollRestoration = inject(ScrollRestorationService);
  private readonly adminUiTrigger = inject(AdminUiTriggerService);

  private pendingReloadAnswersId: string | null = null;
  private pendingReloadCanvasId: string | null = null;
  private hasAppliedReloadState = false;
  private readonly submissionsFeedAnchor = viewChild<ElementRef<HTMLElement>>('submissionsFeedAnchor');

  // Inputs & Outputs
  readonly pendingSubmissions = input.required<PendingEssayGrading[]>();
  readonly isLoading = input<boolean>(false);
  readonly gradingSubmitted = output<PendingEssayGrading>();
  readonly pendingQueueRefreshRequested = output<void>();
  readonly toastTriggered = output<{ text: string; type: 'success' | 'warning' | 'error' }>();

  private readonly GRADING_TAB_STORAGE_KEY = 'spider_admin_grading_tab_v1';
  readonly activeStudioTab = signal<'SUBMISSIONS' | 'CANVAS'>(
    readSessionUiState<'SUBMISSIONS' | 'CANVAS'>('spider_admin_grading_tab_v1') === 'CANVAS'
      ? 'CANVAS'
      : 'SUBMISSIONS'
  );

  // Direct signal references from GradingSubmissionsStore
  readonly allCurriculaTracks = this.submissionsStore.allCurriculaTracks;
  readonly allSubmissions = this.submissionsStore.allSubmissions;
  readonly submissionStats = this.submissionsStore.submissionStats;
  readonly isLoadingSubmissions = this.submissionsStore.isLoadingSubmissions;
  readonly activeStatusFilter = this.submissionsStore.activeStatusFilter;
  readonly searchQuery = this.submissionsStore.searchQuery;
  readonly showHiddenSubmissions = this.submissionsStore.showHiddenSubmissions;
  readonly selectedSubmissionIds = this.submissionsStore.selectedSubmissionIds;
  readonly isDeleteSubmissionsModalOpen = this.submissionsStore.isDeleteSubmissionsModalOpen;
  readonly deleteTargetSubmissionIds = this.submissionsStore.deleteTargetSubmissionIds;
  readonly deleteSubmissionMode = this.submissionsStore.deleteSubmissionMode;
  readonly isDeletingSubmissions = this.submissionsStore.isDeletingSubmissions;
  readonly isRestoringSubmissions = this.submissionsStore.isRestoringSubmissions;
  readonly pageSize = this.submissionsStore.pageSize;
  readonly currentPage = this.submissionsStore.currentPage;
  readonly viewGroupingMode = this.submissionsStore.viewGroupingMode;
  readonly expandedStudentKeys = this.submissionsStore.expandedStudentKeys;
  readonly selectedCurriculum = this.submissionsStore.selectedCurriculum;
  readonly selectedGulfCountry = this.submissionsStore.selectedGulfCountry;
  readonly selectedIntlDivision = this.submissionsStore.selectedIntlDivision;
  readonly selectedGrade = this.submissionsStore.selectedGrade;
  readonly selectedTerm = this.submissionsStore.selectedTerm;
  readonly currentCurriculumHasTerms = this.submissionsStore.currentCurriculumHasTerms;
  readonly hasActiveCategoryFilter = this.submissionsStore.hasActiveCategoryFilter;
  readonly gradeOptions = this.submissionsStore.gradeOptions;
  readonly categoryFilteredSubmissions = this.submissionsStore.categoryFilteredSubmissions;
  readonly displayedStats = this.submissionsStore.displayedStats;
  readonly filteredSubmissions = this.submissionsStore.filteredSubmissions;
  readonly visibleSubmissionIds = this.submissionsStore.visibleSubmissionIds;
  readonly isAllVisibleSubmissionsSelected = this.submissionsStore.isAllVisibleSubmissionsSelected;
  readonly selectedVisibleSubmissionsCount = this.submissionsStore.selectedVisibleSubmissionsCount;
  readonly selectedHiddenSubmissionsIds = this.submissionsStore.selectedHiddenSubmissionsIds;
  readonly hiddenSubmissionsCount = this.submissionsStore.hiddenSubmissionsCount;
  readonly studentQuizSummaryMap = this.submissionsStore.studentQuizSummaryMap;
  readonly activeStudentSummary = this.submissionsStore.activeStudentSummary;
  readonly studentGroups = this.submissionsStore.studentGroups;
  readonly totalItems = this.submissionsStore.totalItems;
  readonly totalPages = this.submissionsStore.totalPages;
  readonly paginatedSubmissions = this.submissionsStore.paginatedSubmissions;

  // Direct signal references from GradingCanvasInspectorStore
  readonly isSubmittingCanvasGrade = this.inspectorStore.isSubmittingCanvasGrade;
  readonly isAnswersModalOpen = this.inspectorStore.isAnswersModalOpen;
  readonly selectedSubmissionForReview = this.inspectorStore.selectedSubmissionForReview;
  readonly isApprovingId = this.inspectorStore.isApprovingId;
  readonly isSavingTeacherNote = this.inspectorStore.isSavingTeacherNote;
  readonly savingQuestionNoteId = this.inspectorStore.savingQuestionNoteId;
  readonly pendingApprovalSubmission = this.inspectorStore.pendingApprovalSubmission;
  readonly editingFinalScoreSubmission = this.inspectorStore.editingFinalScoreSubmission;
  readonly editedFinalScoreInput = this.inspectorStore.editedFinalScoreInput;
  readonly isSavingFinalScore = this.inspectorStore.isSavingFinalScore;
  readonly previewImageUrl = this.inspectorStore.previewImageUrl;
  readonly previewImageZoom = this.inspectorStore.previewImageZoom;
  readonly previewImageRotation = this.inspectorStore.previewImageRotation;
  readonly isGradingModalOpen = this.inspectorStore.isGradingModalOpen;
  readonly currentGradingItem = this.inspectorStore.currentGradingItem;
  readonly canvasZoom = this.inspectorStore.canvasZoom;
  readonly canvasRotation = this.inspectorStore.canvasRotation;
  readonly panX = this.inspectorStore.panX;
  readonly panY = this.inspectorStore.panY;

  readonly filteredPendingSubmissions = computed(() =>
    this.pendingSubmissions().filter((p) => this.matchesCategoryFilters(p))
  );

  constructor() {
    registerEscapeKeyHandler(() => this.onEscapePressed());
    this.submissionsStore.registerToastEmitter((toast) => this.toastTriggered.emit(toast));
    this.inspectorStore.registerCallbacks({
      onToast: (toast) => this.toastTriggered.emit(toast),
      onPendingQueueRefresh: () => this.pendingQueueRefreshRequested.emit(),
      onGradingSubmitted: (item) => this.gradingSubmitted.emit(item),
      onAnswersInspectorAutoClosed: () => {
        this.pendingReloadAnswersId = null;
        this.reloadState.clearDraft('admin_grading_note_draft');
      }
    });
    effect(() => {
      const tab = this.activeStudioTab();
      writeSessionUiState(this.GRADING_TAB_STORAGE_KEY, tab);
      if (!this.hasAppliedReloadState) return;
      this.reloadState.saveViewState('admin_grading_studio', {
        tab,
        statusFilter: this.activeStatusFilter(),
        searchQuery: this.searchQuery(),
        viewGroupingMode: this.viewGroupingMode(),
        currentPage: this.currentPage(),
        showHidden: this.showHiddenSubmissions(),
        expandedStudentKeys: Array.from(this.expandedStudentKeys()),
        curriculum: this.selectedCurriculum(),
        gulfCountry: this.selectedGulfCountry(),
        intlDivision: this.selectedIntlDivision(),
        grade: this.selectedGrade(),
        term: this.selectedTerm(),
        answersModalSubmissionId: this.isAnswersModalOpen()
          ? this.selectedSubmissionForReview()?.id || null
          : this.pendingReloadAnswersId,
        canvasGradingItemId: this.isGradingModalOpen()
          ? this.currentGradingItem()?.id || null
          : this.pendingReloadCanvasId
      });
    });

    effect(() => {
      const targetId = this.pendingReloadAnswersId;
      const list = this.allSubmissions();
      if (!targetId || !list.length) return;
      const match = list.find((s) => s.id === targetId);
      if (!match) return;
      this.pendingReloadAnswersId = null;
      this.openAnswersInspector(match);
      const noteDraft = this.reloadState.readReloadDraft<{ submissionId?: string; note?: string }>(
        'admin_grading_note_draft'
      );
      if (noteDraft?.submissionId === match.id && typeof noteDraft.note === 'string') {
        this.inspectorStore.updateSelectedTeacherNote(noteDraft.note);
        this.selectedSubmissionForReview.set({ ...match, teacherFeedbackNotes: noteDraft.note });
      }
      this.scrollRestoration.notifyDynamicViewRestored();
    });

    effect(() => {
      const targetId = this.pendingReloadCanvasId;
      const pending = this.pendingSubmissions();
      if (!targetId || !pending.length) return;
      const match = pending.find((p) => p.id === targetId);
      if (!match) return;
      this.pendingReloadCanvasId = null;
      this.openGrading(match);
      const canvasDraft = this.reloadState.readReloadDraft<{
        itemId?: string;
        awardedScore?: number;
        generalTeacherNote?: string;
        mistakes?: PendingEssayGrading['mistakes'];
      }>('admin_grading_canvas_draft');
      const current = this.currentGradingItem();
      if (current && canvasDraft?.itemId === match.id) {
        this.currentGradingItem.set({
          ...current,
          awardedScore:
            typeof canvasDraft.awardedScore === 'number'
              ? canvasDraft.awardedScore
              : current.awardedScore,
          generalTeacherNote:
            typeof canvasDraft.generalTeacherNote === 'string'
              ? canvasDraft.generalTeacherNote
              : current.generalTeacherNote,
          mistakes: Array.isArray(canvasDraft.mistakes) ? canvasDraft.mistakes : current.mistakes
        });
      }
      this.scrollRestoration.notifyDynamicViewRestored();
    });

    effect(() => {
      const code = this.adminUiTrigger.pendingGradingStudentCode();
      const scrollNonce = this.adminUiTrigger.pendingGradingScrollNonce();
      const shouldReset = this.adminUiTrigger.pendingGradingResetFilters();
      if (!code && !shouldReset && scrollNonce === 0) return;
      if (code) {
        this.adminUiTrigger.consumeGradingStudentFocus();
        this.activeStudioTab.set('SUBMISSIONS');
        this.submissionsStore.resetCategoryFilters();
        this.submissionsStore.setStatusFilter('ALL');
        this.submissionsStore.setSearchQuery(code);
      } else if (this.adminUiTrigger.consumeGradingResetFilters()) {
        this.activeStudioTab.set('SUBMISSIONS');
        this.submissionsStore.resetCategoryFilters();
        this.submissionsStore.setStatusFilter('ALL');
        this.submissionsStore.setSearchQuery('');
      } else {
        this.activeStudioTab.set('SUBMISSIONS');
      }
      this.scrollToSubmissionsFeed();
    });
  }

  ngOnInit(): void {
    const saved = this.reloadState.readReloadViewState<{
      tab?: 'SUBMISSIONS' | 'CANVAS';
      statusFilter?: 'ALL' | 'PENDING' | 'PUBLISHED' | 'IN_PROGRESS';
      searchQuery?: string;
      viewGroupingMode?: 'BY_STUDENT' | 'BY_SUBMISSION';
      currentPage?: number;
      showHidden?: boolean;
      expandedStudentKeys?: string[];
      curriculum?: 'ALL' | CurriculumCode;
      gulfCountry?: 'ALL' | AdminGulfCountryCode;
      intlDivision?: 'ALL' | AdminIntlDivisionCode;
      grade?: string;
      term?: 'ALL' | AcademicTermCode;
      answersModalSubmissionId?: string | null;
      canvasGradingItemId?: string | null;
    }>('admin_grading_studio');

    this.submissionsStore.init();

    const hasPendingNotifFocus = Boolean(
      this.adminUiTrigger.pendingGradingStudentCode() ||
        this.adminUiTrigger.pendingGradingResetFilters()
    );
    if (saved && !hasPendingNotifFocus) {
      if (saved.tab === 'SUBMISSIONS' || saved.tab === 'CANVAS') this.activeStudioTab.set(saved.tab);
      if (saved.statusFilter) this.submissionsStore.activeStatusFilter.set(saved.statusFilter);
      if (typeof saved.searchQuery === 'string') this.submissionsStore.searchQuery.set(saved.searchQuery);
      if (saved.viewGroupingMode) this.submissionsStore.viewGroupingMode.set(saved.viewGroupingMode);
      if (typeof saved.showHidden === 'boolean') this.submissionsStore.showHiddenSubmissions.set(saved.showHidden);
      if (Array.isArray(saved.expandedStudentKeys)) {
        this.submissionsStore.expandedStudentKeys.set(new Set(saved.expandedStudentKeys));
      }
      if (saved.curriculum) this.submissionsStore.selectedCurriculum.set(saved.curriculum);
      if (saved.gulfCountry) this.submissionsStore.selectedGulfCountry.set(saved.gulfCountry);
      if (saved.intlDivision) this.submissionsStore.selectedIntlDivision.set(saved.intlDivision);
      if (saved.grade) this.submissionsStore.selectedGrade.set(saved.grade);
      if (saved.term) this.submissionsStore.selectedTerm.set(saved.term);
      if (typeof saved.currentPage === 'number' && saved.currentPage >= 1) {
        this.submissionsStore.currentPage.set(saved.currentPage);
      }
      if (saved.answersModalSubmissionId) this.pendingReloadAnswersId = saved.answersModalSubmissionId;
      if (saved.canvasGradingItemId) this.pendingReloadCanvasId = saved.canvasGradingItemId;
    }
    this.hasAppliedReloadState = true;
  }
  onEscapePressed(): void {
    if (this.previewImageUrl()) {
      this.closeImagePreview();
    }
  }

  // Submissions & Filtering Delegates
  selectCurriculum(curr: 'ALL' | CurriculumCode): void {
    this.submissionsStore.selectCurriculum(curr);
  }
  selectGulfCountry(country: 'ALL' | AdminGulfCountryCode): void {
    this.submissionsStore.selectGulfCountry(country);
  }
  selectIntlDivision(div: 'ALL' | AdminIntlDivisionCode): void {
    this.submissionsStore.selectIntlDivision(div);
  }
  selectGrade(gradeCode: string): void {
    this.submissionsStore.selectGrade(gradeCode);
  }
  selectTerm(term: 'ALL' | AcademicTermCode): void {
    this.submissionsStore.selectTerm(term);
  }
  resetCategoryFilters(): void {
    this.submissionsStore.resetCategoryFilters();
  }
  matchesCategoryFilters(item: SubmissionFilterableItem): boolean {
    return this.submissionsStore.matchesCategoryFilters(item);
  }
  getStudentPendingQuizCount(studentId?: string, haCode?: string, studentName?: string): number {
    return this.submissionsStore.getStudentPendingQuizCount(studentId, haCode, studentName);
  }
  getStudentInProgressQuizCount(studentId?: string, haCode?: string, studentName?: string): number {
    return this.submissionsStore.getStudentInProgressQuizCount(studentId, haCode, studentName);
  }
  getStudentPublishedQuizCount(studentId?: string, haCode?: string, studentName?: string): number {
    return this.submissionsStore.getStudentPublishedQuizCount(studentId, haCode, studentName);
  }
  getStudentTotalQuizCount(studentId?: string, haCode?: string, studentName?: string): number {
    return this.submissionsStore.getStudentTotalQuizCount(studentId, haCode, studentName);
  }
  getStudentSummary(studentId?: string, haCode?: string, studentName?: string) {
    return this.submissionsStore.getStudentSummary(studentId, haCode, studentName);
  }
  isStudentExpanded(key: string): boolean {
    return this.submissionsStore.isStudentExpanded(key);
  }
  toggleStudentExpanded(key: string): void {
    this.submissionsStore.toggleStudentExpanded(key);
  }
  viewStudentGroup(studentName: string): void {
    this.submissionsStore.viewStudentGroup(studentName);
  }
  filterByStudent(studentName: string): void {
    this.submissionsStore.filterByStudent(studentName);
  }
  clearStudentFilter(): void {
    this.submissionsStore.clearStudentFilter();
  }
  goToPage(page: number): void {
    this.submissionsStore.goToPage(page);
  }
  setStatusFilter(status: 'ALL' | 'PENDING' | 'PUBLISHED' | 'IN_PROGRESS'): void {
    this.submissionsStore.setStatusFilter(status);
  }
  selectKpiStatusFilter(status: 'ALL' | 'PENDING' | 'PUBLISHED' | 'IN_PROGRESS'): void {
    this.activeStudioTab.set('SUBMISSIONS');
    this.submissionsStore.setStatusFilter(status);
    this.scrollToSubmissionsFeed();
  }

  private scrollToSubmissionsFeed(): void {
    setTimeout(() => {
      const el = this.submissionsFeedAnchor()?.nativeElement;
      if (el && typeof el.scrollIntoView === 'function') {
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }, 60);
  }
  setSearchQuery(q: string): void {
    this.submissionsStore.setSearchQuery(q);
  }
  fetchAllSubmissions(forceRefresh = false, useActiveCategoryParams = false): void {
    this.submissionsStore.fetchAllSubmissions(forceRefresh, useActiveCategoryParams);
  }
  toggleShowHiddenSubmissions(): void {
    this.submissionsStore.toggleShowHiddenSubmissions();
  }
  toggleSelectAllSubmissions(): void {
    this.submissionsStore.toggleSelectAllSubmissions();
  }
  toggleSubmissionSelection(submissionId: string): void {
    this.submissionsStore.toggleSubmissionSelection(submissionId);
  }
  isStudentGroupSelected(group: StudentQuizGroup): boolean {
    return this.submissionsStore.isStudentGroupSelected(group);
  }
  toggleStudentGroupSelection(group: StudentQuizGroup): void {
    this.submissionsStore.toggleStudentGroupSelection(group);
  }
  openDeleteSubmissionsModal(submissionIds: string[]): void {
    this.submissionsStore.openDeleteSubmissionsModal(submissionIds);
  }
  openBulkDeleteSelected(): void {
    this.submissionsStore.openBulkDeleteSelected();
  }
  closeDeleteSubmissionsModal(): void {
    this.submissionsStore.closeDeleteSubmissionsModal();
  }
  confirmDeleteOrHideSubmissions(): void {
    this.submissionsStore.confirmDeleteOrHideSubmissions();
  }
  restoreHiddenSubmissions(submissionIds: string[]): void {
    this.submissionsStore.restoreHiddenSubmissions(submissionIds);
  }

  // Answers Inspector, Approval, Final Score & Canvas Delegates
  openAnswersInspector(sub: AllQuizSubmissionItem): void {
    this.inspectorStore.openAnswersInspector(sub);
  }
  closeAnswersInspector(): void {
    this.pendingReloadAnswersId = null;
    this.reloadState.clearDraft('admin_grading_note_draft');
    this.inspectorStore.closeAnswersInspector();
  }
  onEssayGradeRequested(req: EssayGradeRequest): void {
    this.inspectorStore.onEssayGradeRequested(req);
  }
  onQuestionNoteChanged(req: QuestionNoteChangeRequest): void {
    this.inspectorStore.updateQuestionTeacherNote(req.submission, req.questionId, req.note);
  }
  onSaveQuestionNoteRequested(req: QuestionNoteSaveRequest): void {
    this.inspectorStore.saveQuestionTeacherNote(req.submission, req.question);
  }
  gradeEssayQuestionInModal(
    sub: AllQuizSubmissionItem,
    q: QuestionAnswerDetail,
    decision: 'FULL' | 'HALF' | 'ZERO' | 'CUSTOM',
    customScore?: number
  ): void {
    this.inspectorStore.gradeEssayQuestionInModal(sub, q, decision, customScore);
  }
  openImagePreview(url: string): void {
    this.inspectorStore.openImagePreview(url);
  }
  closeImagePreview(): void {
    this.inspectorStore.closeImagePreview();
  }
  zoomInPreview(): void {
    this.inspectorStore.zoomInPreview();
  }
  zoomOutPreview(): void {
    this.inspectorStore.zoomOutPreview();
  }
  rotatePreview(): void {
    this.inspectorStore.rotatePreview();
  }
  confirmAndApproveSubmission(sub: AllQuizSubmissionItem): void {
    this.inspectorStore.confirmAndApproveSubmission(sub);
  }
  cancelApprovalConfirmation(): void {
    this.inspectorStore.cancelApprovalConfirmation();
  }
  proceedWithApproval(): void {
    this.inspectorStore.proceedWithApproval();
  }
  approveSubmissionDirectly(sub: AllQuizSubmissionItem): void {
    this.inspectorStore.approveSubmissionDirectly(sub);
  }
  openEditFinalScoreModal(sub: AllQuizSubmissionItem): void {
    this.inspectorStore.openEditFinalScoreModal(sub);
  }
  closeEditFinalScoreModal(): void {
    this.inspectorStore.closeEditFinalScoreModal();
  }
  updateEditedFinalScoreInput(rawValue: string | number): void {
    this.inspectorStore.updateEditedFinalScoreInput(rawValue);
  }
  getEditedFinalScorePercentage(sub: AllQuizSubmissionItem): number {
    return this.inspectorStore.getEditedFinalScorePercentage(sub);
  }
  saveEditedFinalScore(): void {
    this.inspectorStore.saveEditedFinalScore();
  }
  updateSelectedTeacherNote(note: string): void {
    this.inspectorStore.updateSelectedTeacherNote(note);
    const sub = this.selectedSubmissionForReview();
    if (sub?.id) {
      this.reloadState.scheduleDraftSave('admin_grading_note_draft', {
        submissionId: sub.id,
        note
      });
    }
  }
  saveTeacherNoteInModal(sub: AllQuizSubmissionItem): void {
    this.reloadState.clearDraft('admin_grading_note_draft');
    this.inspectorStore.saveTeacherNoteInModal(sub);
  }
  openGrading(item: PendingEssayGrading): void {
    const matchedSubmission = this.allSubmissions().find((s) => s.id === item.id);
    if (matchedSubmission) {
      this.openAnswersInspector(matchedSubmission);
      return;
    }
    this.inspectorStore.openGrading(item);
  }
  closeGradingModal(): void {
    this.pendingReloadCanvasId = null;
    this.reloadState.clearDraft('admin_grading_canvas_draft');
    this.isGradingModalOpen.set(false);
  }
  saveCanvasGradingDraft(): void {
    const item = this.currentGradingItem();
    if (!item || !this.isGradingModalOpen()) return;
    this.reloadState.scheduleDraftSave('admin_grading_canvas_draft', {
      itemId: item.id,
      awardedScore: item.awardedScore,
      generalTeacherNote: item.generalTeacherNote,
      mistakes: item.mistakes
    });
  }
  zoomIn(): void {
    this.inspectorStore.zoomIn();
  }
  zoomOut(): void {
    this.inspectorStore.zoomOut();
  }
  rotateCanvas(): void {
    this.inspectorStore.rotateCanvas();
  }
  resetCanvasView(): void {
    this.inspectorStore.resetCanvasView();
  }
  onMouseDown(event: MouseEvent): void {
    this.inspectorStore.onMouseDown(event);
  }
  onMouseMove(event: MouseEvent): void {
    this.inspectorStore.onMouseMove(event);
  }
  onMouseUp(): void {
    this.inspectorStore.onMouseUp();
  }
  addMistakeCase(): void {
    this.inspectorStore.addMistakeCase();
    this.saveCanvasGradingDraft();
  }
  removeMistakeCase(index: number): void {
    this.inspectorStore.removeMistakeCase(index);
    this.saveCanvasGradingDraft();
  }
  publishFinalGrade(): void {
    this.reloadState.clearDraft('admin_grading_canvas_draft');
    this.inspectorStore.publishFinalGrade();
  }
}
