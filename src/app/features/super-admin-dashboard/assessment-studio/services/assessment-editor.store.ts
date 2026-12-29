import { Injectable, PLATFORM_ID, computed, inject, signal } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { Subscription } from 'rxjs';
import { AcademicTermCode, CurriculumCode, IAdminAssessmentQuestion, IAssessmentExtractionSource, ICachedFileSession } from '@core/models';
import { AssessmentDraftService } from '../../../../core/offline-db/assessment-draft.service';
import { AssessmentDraft } from '../../../../core/offline-db/assessment-draft.models';
import { AiExtractionSessionService } from '../../../../core/offline-db/ai-extraction-session.service';
import { ModalNavigationService } from '../../../../core/services/modal-navigation.service';
import { ViewTransitionService } from '../../../../core/services/view-transition.service';
import { LangService } from '../../../../core/seo-theme-i18n/lang.service';
import { ISliceResult } from '../../../../shared/components/manual-image-slicer-modal/manual-image-slicer-modal.models';
import { AdminCurriculumCatalogService, AdminGulfCountryCode, AdminIntlDivisionCode } from '../../shared/admin-curriculum-catalog.service';
import { AdminQuestionComposerDraft } from '../../shared/admin-question-composer/admin-question-composer.component';
import { AssessmentItem, AssessmentSettingsFormValue } from '../assessment-studio.models';
import { AssessmentStudioService } from './assessment-studio.service';
import { AssessmentQuestionComposerStore } from './assessment-question-composer.store';
import {
  applySettingsToAssessment, buildAssessmentDraftPayload, buildEditorSettingsFormValue,
  buildExtractedQuestionsAssessment, findAdjacentQuestionIndexInScope, isLocalDraftNewerThanServer,
  reconcileQuestionsWithServerIds, swapQuestionsAndReindex
} from './assessment-editor-questions.util';
import {
  EditorSlicerControllerHost, buildExtractionSourceUpdate, buildQuestionDeleteUpdate, buildQuestionsBulkDeleteUpdate,
  buildQuestionSaveUpdate, cancelEditorSlicerHelper, changeEditorSlicerPageHelper,
  hydrateExtractionSessionHelper, openSlicerForComposerHelper, openSlicerForExistingQuestionHelper,
  prepareAssessmentEditorCopy, resolveModuleFilterAfterExtraction, saveEditorManualSliceHelper
} from './assessment-editor-slicer.helper';
import { AutoPersistSettledResult, EditorPersistenceHost, runAutoPersistAssessment, runSaveAssessmentEditor } from './assessment-editor-persistence.helper';

export interface AssessmentEditorCallbacks {
  modalNavId: string;
  studioContext?: 'ASSESSMENT_STUDIO' | 'CURRICULUM_STUDIO';
  getDefaultScope?: () => {
    curriculum: CurriculumCode;
    gradeLevel: string;
    term: AcademicTermCode;
  };
  onToast: (toast: { text: string; type: 'success' | 'warning' | 'error' }) => void;
  onSyncItem: (asm: AssessmentItem) => void;
  onSavedSuccess: (savedAsm: AssessmentItem, wasRegrade: boolean) => void;
  onClosed: () => void;
  onConfirmDeleteQuestion: (order: number, confirmFn: () => void) => void;
  onConfirmDeleteQuestions?: (count: number, confirmFn: () => void) => void;
  onTriggerDraftAutoSave?: (immediate: boolean) => void;
}

@Injectable()
export class AssessmentEditorStore {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly http = inject(HttpClient);
  readonly langService = inject(LangService);
  readonly draftService = inject(AssessmentDraftService);
  private readonly aiExtractionSessionService = inject(AiExtractionSessionService);
  private readonly modalNav = inject(ModalNavigationService);
  private readonly viewTransition = inject(ViewTransitionService);
  readonly catalog = inject(AdminCurriculumCatalogService);
  readonly api = inject(AssessmentStudioService);
  readonly composer = new AssessmentQuestionComposerStore();

  private callbacks: AssessmentEditorCallbacks | null = null;
  autoPersistSub: Subscription | null = null;
  private autoPersistAssessmentId: string | null = null;
  private autoPersistWaitTimer: ReturnType<typeof setTimeout> | null = null;
  private pendingAutoPersistAsm: AssessmentItem | null = null;
  private onAutoPersistSettled: ((res: AutoPersistSettledResult) => void) | null = null;
  private hasPendingChanges = false;
  private closingFromExplicitSave = false;
  private manualSlicerLoadToken = 0;
  isDestroyed = false;

  readonly isEditorOpen = signal<boolean>(false);
  readonly editorActiveTab = signal<'SETTINGS' | 'QUESTIONS'>('SETTINGS');
  readonly activeAssessment = signal<AssessmentItem | null>(null);
  readonly autoRegradeWarning = signal<boolean>(false);
  readonly editorErrorMessage = signal<string | null>(null);
  readonly isSaving = signal<boolean>(false);
  readonly isRefSheetActiveInEditor = signal<boolean>(false);
  readonly editorGulfCountry = signal<AdminGulfCountryCode>('SA');
  readonly editorIntlDivision = signal<AdminIntlDivisionCode>('AMERICAN_CURRICULUM');
  readonly moduleFilterTab = signal<'ALL' | 1 | 2>('ALL');
  readonly selectedQuestionIds = signal<ReadonlySet<string>>(new Set());
  readonly isAiExtractionModalOpen = signal<boolean>(false);
  readonly assessmentFileSessions = signal<Record<string, ICachedFileSession>>({});
  readonly isExamOptionsOpen = this.composer.isExamOptionsOpen;
  readonly isQuestionDrawerOpen = this.composer.isQuestionDrawerOpen;
  readonly newQuestionType = this.composer.newQuestionType;
  readonly newQuestionTextAr = this.composer.newQuestionTextAr;
  readonly newQuestionImageUrl = this.composer.newQuestionImageUrl;
  readonly newQuestionOptions = this.composer.newQuestionOptions;
  readonly newQuestionAcceptedAnswers = this.composer.newQuestionAcceptedAnswers;
  readonly newQuestionCorrectIndex = this.composer.newQuestionCorrectIndex;
  readonly newQuestionPoints = this.composer.newQuestionPoints;
  readonly newQuestionModuleIndex = this.composer.newQuestionModuleIndex;
  readonly newQuestionYoutubeUrl = this.composer.newQuestionYoutubeUrl;
  readonly newQuestionSolutionType = this.composer.newQuestionSolutionType;
  readonly editingQuestionId = this.composer.editingQuestionId;
  readonly composerOriginalSnapshot = this.composer.composerOriginalSnapshot;
  readonly isMathKeyboardOpen = this.composer.isMathKeyboardOpen;
  readonly mathKeyboardTarget = this.composer.mathKeyboardTarget;
  readonly isManualSlicerOpen = this.composer.isManualSlicerOpen;
  readonly isManualSlicerLoading = this.composer.isManualSlicerLoading;
  readonly manualSlicerPageNumber = this.composer.manualSlicerPageNumber;
  readonly manualSlicerTotalPages = this.composer.manualSlicerTotalPages;
  readonly manualSlicerInitialBox2d = this.composer.manualSlicerInitialBox2d;
  readonly activeQuestionForSlicing = this.composer.activeQuestionForSlicing;
  readonly composerDraft = this.composer.composerDraft;
  readonly isComposerDirtyFromOriginal = this.composer.isComposerDirtyFromOriginal;
  readonly cachedFileSession = computed<ICachedFileSession | null>(() => { const asm = this.activeAssessment(); return asm?.id ? this.assessmentFileSessions()[asm.id] || null : null; });
  readonly module1QuestionsCount = computed(() => (this.activeAssessment()?.questions || []).filter((q) => q.moduleIndex !== 2).length);
  readonly module2QuestionsCount = computed(() => (this.activeAssessment()?.questions || []).filter((q) => q.moduleIndex === 2).length);
  readonly editorFilteredQuestions = computed(() => { const asm = this.activeAssessment(); if (!asm?.questions) return []; const tab = this.moduleFilterTab(); return tab === 'ALL' || !asm.isMultiModule ? asm.questions : tab === 1 ? asm.questions.filter((q) => q.moduleIndex !== 2) : asm.questions.filter((q) => q.moduleIndex === 2); });
  readonly editorSettingsFormValue = computed<AssessmentSettingsFormValue | null>(() => { const asm = this.activeAssessment(); return asm ? buildEditorSettingsFormValue(asm) : null; });
  bindCallbacks(cb: AssessmentEditorCallbacks): void { this.callbacks = cb; }
  hasEssayQuestions(asm: AssessmentItem | null | undefined = this.activeAssessment()): boolean { return Boolean(asm?.questions?.some((q) => q.type === 'ESSAY' || (q.type as string) === 'ESSAY_PHOTO')); }

  applySettingsFormChange(next: AssessmentSettingsFormValue): void {
    const asm = this.activeAssessment();
    if (!asm) return;
    this.activeAssessment.set(applySettingsToAssessment(asm, next));
    this.triggerDraftAutoSave(false);
  }

  applyComposerDraft(next: AdminQuestionComposerDraft): void {
    const { imageChanged, moduleChanged } = this.composer.applyDraftFields(next);
    if (moduleChanged) this.selectComposerModule(next.moduleIndex);
    if (imageChanged) {
      this.callbacks?.onToast({ text: 'تم رفع صورة المسألة', type: 'success' });
      this.triggerDraftAutoSave(true);
    } else {
      this.triggerDraftAutoSave(false);
    }
  }

  openEditor(
    item: AssessmentItem,
    initialTab: 'SETTINGS' | 'QUESTIONS',
    defaultGulfCountry: AdminGulfCountryCode,
    defaultIntlDiv: AdminIntlDivisionCode
  ): void {
    let copy = prepareAssessmentEditorCopy(item);
    this.hasPendingChanges = false;
    this.pendingAutoPersistAsm = null;
    this.clearPendingAutoPersistWait();

    this.moduleFilterTab.set('ALL');
    this.selectedQuestionIds.set(new Set());
    const syncDraft = this.draftService.getDraftSync(copy.id);
    if (syncDraft && isLocalDraftNewerThanServer(syncDraft, copy.updatedAt)) {
      copy = this.api.applyDraftToAssessmentItem(copy, syncDraft);
      this.restoreComposerFromSnapshot(syncDraft.composerSnapshot);
    } else {
      if (syncDraft) this.draftService.deleteDraft(copy.id).catch(() => {});
      this.resetQuestionForm(true);
    }

    this.editorGulfCountry.set(defaultGulfCountry);
    this.editorIntlDivision.set(
      copy.curriculum === 'INTERNATIONAL'
        ? this.catalog.detectIntlDivisionForGrade(copy.gradeLevel) || defaultIntlDiv
        : defaultIntlDiv
    );
    this.viewTransition.run(() => {
      this.activeAssessment.set(copy);
      this.isRefSheetActiveInEditor.set(Boolean(copy.referenceSheetUrl));
      this.editorActiveTab.set(initialTab);
      this.editorErrorMessage.set(null);
      this.autoRegradeWarning.set(false);
      this.isEditorOpen.set(true);
    });

    this.modalNav.registerModal({
      id: this.callbacks?.modalNavId || 'assessment-studio-editor',
      saveDraft: () => this.triggerDraftAutoSave(true),
      close: () => this.closeEditor()
    });
    this.hydrateExtractionSessionForAssessment(copy);

    this.draftService.getDraft(copy.id).then((asyncDraft) => {
      const currentActive = this.activeAssessment();
      if (!asyncDraft || !this.isEditorOpen() || currentActive?.id !== copy.id) return;
      if (!isLocalDraftNewerThanServer(asyncDraft, currentActive.updatedAt)) {
        this.draftService.deleteDraft(copy.id).catch(() => {});
        return;
      }
      if (!syncDraft || (asyncDraft.updatedAt || 0) > (syncDraft.updatedAt || 0)) {
        const merged = this.api.applyDraftToAssessmentItem(currentActive, asyncDraft);
        this.activeAssessment.set(merged);
        this.callbacks?.onSyncItem(merged);
        this.isRefSheetActiveInEditor.set(Boolean(merged.referenceSheetUrl));
        this.restoreComposerFromSnapshot(asyncDraft.composerSnapshot);
      }
    });
  }

  closeEditor(): void {
    const currentAsm = this.activeAssessment();
    if (currentAsm) {
      this.callbacks?.onSyncItem(currentAsm);
      if (!this.closingFromExplicitSave && this.hasPendingChanges) {
        this.triggerDraftAutoSave(true);
        if (currentAsm.questions?.length > 0 && !this.isSaving() && !this.autoPersistSub) {
          this.autoPersistAssessmentToBackend(currentAsm);
        }
      }
    }
    this.hasPendingChanges = false;
    this.selectedQuestionIds.set(new Set());
    this.cancelManualSlicer();
    if (this.clearPendingAutoPersistWait()) this.isSaving.set(false);
    this.viewTransition.run(() => {
      this.isQuestionDrawerOpen.set(false);
      this.isExamOptionsOpen.set(false);
      this.isMathKeyboardOpen.set(false);
      this.mathKeyboardTarget.set(null);
      this.editorErrorMessage.set(null);
      this.isEditorOpen.set(false);
      this.activeAssessment.set(null);
    });
    this.modalNav.dismissModal(this.callbacks?.modalNavId || 'assessment-studio-editor');
    this.resetQuestionForm();
    this.callbacks?.onClosed();
  }

  toggleEditorMultiModule(): void {
    const asm = this.activeAssessment();
    if (!asm) return;
    const nextMulti = !asm.isMultiModule;
    const updated: AssessmentItem = { ...asm, isMultiModule: nextMulti, module1TimeMinutes: asm.module1TimeMinutes || 35, module2TimeMinutes: asm.module2TimeMinutes || 35 };
    this.activeAssessment.set(updated);
    this.callbacks?.onSyncItem(updated);
    if (!nextMulti) { this.moduleFilterTab.set('ALL'); this.newQuestionModuleIndex.set(1); }
    this.triggerDraftAutoSave(true);
  }
  selectModuleFilterTab(tab: 'ALL' | 1 | 2): void { this.moduleFilterTab.set(tab); if (tab === 1 || tab === 2) this.newQuestionModuleIndex.set(tab); }
  selectComposerModule(mod: 1 | 2): void { this.newQuestionModuleIndex.set(mod); if (this.moduleFilterTab() !== 'ALL') this.moduleFilterTab.set(mod); }
  setReferenceSheetActive(active: boolean): void {
    this.isRefSheetActiveInEditor.set(active);
    if (!active) { this.activeAssessment.update((a) => (a ? { ...a, referenceSheetUrl: null } : null)); this.triggerDraftAutoSave(true); }
  }
  onReferenceSheetUploaded(url: string): void {
    if (!url) return;
    this.activeAssessment.update((a) => (a ? { ...a, referenceSheetUrl: url } : null));
    this.isRefSheetActiveInEditor.set(true);
    this.triggerDraftAutoSave(true);
    this.callbacks?.onToast({ text: 'تم إرفاق ورقة القوانين', type: 'success' });
  }
  removeReferenceSheet(): void {
    this.activeAssessment.update((a) => (a ? { ...a, referenceSheetUrl: null } : null));
    this.isRefSheetActiveInEditor.set(false);
    this.triggerDraftAutoSave(true);
  }
  resetQuestionForm = (resetModuleToDefault = false) => this.composer.resetQuestionForm(this.moduleFilterTab(), resetModuleToDefault);
  editQuestion(q: IAdminAssessmentQuestion, cardIdPrefix = 'question-card-'): void {
    this.editorActiveTab.set('QUESTIONS');
    this.composer.loadQuestionForEdit(q);
    this.scrollElementIntoView(`${cardIdPrefix}${q.id}`);
    this.callbacks?.onToast({ text: this.langService.isArabic() ? `جاري تعديل السؤال رقم ${q.order}` : `Editing Question #${q.order}`, type: 'warning' });
  }
  onComposerPasted(): void { if (this.composer.captureSnapshotIfPastedIntoEmpty()) this.triggerDraftAutoSave(true); }
  undoComposerToOriginal(): void {
    if (!this.composer.undoToOriginalSnapshot()) return;
    this.triggerDraftAutoSave(true);
    this.callbacks?.onToast({ text: this.langService.isArabic() ? 'تمت استعادة النسخة الأصلية' : 'Original version restored', type: 'success' });
  }
  cancelQuestionEdit(cardIdPrefix = 'question-card-'): void {
    const editId = this.editingQuestionId();
    this.resetQuestionForm();
    if (editId) this.scrollElementIntoView(`${cardIdPrefix}${editId}`);
    this.callbacks?.onToast({ text: this.langService.isArabic() ? 'تم إلغاء التعديل' : 'Edit cancelled', type: 'warning' });
  }

  saveQuestion(autoPersist = true, cardIdPrefix = 'question-card-'): boolean {
    const asm = this.activeAssessment();
    if (!asm) return false;
    const validationError = this.api.validateQuestionDraft(this.composerDraft(), this.langService.isArabic());
    if (validationError) {
      this.callbacks?.onToast({ text: validationError, type: 'error' });
      return false;
    }

    const editId = this.editingQuestionId();
    const { updatedAsm, isMissingEditTarget } = buildQuestionSaveUpdate({
      asm,
      editId,
      builtFields: this.composer.buildQuestionFields(!!asm.isMultiModule, this.langService.isArabic())
    });
    if (isMissingEditTarget) {
      this.resetQuestionForm();
      return false;
    }

    this.activeAssessment.set(updatedAsm);
    this.callbacks?.onSyncItem(updatedAsm);
    this.resetQuestionForm();
    this.triggerDraftAutoSave(true);
    if (autoPersist && !this.isSaving()) this.autoPersistAssessmentToBackend(updatedAsm);
    if (editId && asm.submissionsCount > 0) this.autoRegradeWarning.set(true);

    this.callbacks?.onToast({
      text: editId
        ? this.langService.isArabic() ? 'تم حفظ السؤال' : 'Question saved'
        : this.langService.isArabic() ? 'تمت إضافة السؤال' : 'Question added',
      type: 'success'
    });
    if (editId) this.scrollElementIntoView(`${cardIdPrefix}${editId}`);
    return true;
  }

  canMoveQuestionUp(q: IAdminAssessmentQuestion): boolean {
    const asm = this.activeAssessment();
    if (!asm?.questions?.length || this.isSaving()) return false;
    return findAdjacentQuestionIndexInScope(asm.questions, asm.questions.findIndex((i) => i.id === q.id), -1, !!asm.isMultiModule) !== -1;
  }
  canMoveQuestionDown(q: IAdminAssessmentQuestion): boolean {
    const asm = this.activeAssessment();
    if (!asm?.questions?.length || this.isSaving()) return false;
    return findAdjacentQuestionIndexInScope(asm.questions, asm.questions.findIndex((i) => i.id === q.id), 1, !!asm.isMultiModule) !== -1;
  }
  moveQuestionUp = (q: IAdminAssessmentQuestion) => this.moveQuestionInDirection(q, -1);
  moveQuestionDown = (q: IAdminAssessmentQuestion) => this.moveQuestionInDirection(q, 1);

  private moveQuestionInDirection(q: IAdminAssessmentQuestion, direction: -1 | 1): void {
    const asm = this.activeAssessment();
    if (!asm?.questions?.length || this.isSaving()) return;
    const fromIndex = asm.questions.findIndex((item) => item.id === q.id);
    const toIndex = findAdjacentQuestionIndexInScope(asm.questions, fromIndex, direction, !!asm.isMultiModule);
    if (toIndex === -1) return;
    const reindexed = swapQuestionsAndReindex(asm.questions, fromIndex, toIndex);
    if (!reindexed) return;
    const updatedAsm: AssessmentItem = { ...asm, questions: reindexed };
    this.activeAssessment.set(updatedAsm);
    this.callbacks?.onSyncItem(updatedAsm);
    this.triggerDraftAutoSave(true);
    if (!this.isSaving()) this.autoPersistAssessmentToBackend(updatedAsm);
    this.callbacks?.onToast({ text: this.langService.isArabic() ? 'تم تحديث ترتيب الأسئلة' : 'Question order updated', type: 'success' });
  }

  deleteQuestion(order: number): void {
    const asm = this.activeAssessment();
    if (!asm) return;
    if (asm.submissionsCount > 0) {
      this.callbacks?.onToast({ text: 'لا يمكن الحذف بعد بدء التسليمات.', type: 'error' });
      return;
    }
    const doDelete = () => {
      const current = this.activeAssessment();
      if (!current) return;
      const { deletedQuestion, updatedAsm } = buildQuestionDeleteUpdate(current, order);
      if (deletedQuestion && deletedQuestion.id === this.editingQuestionId()) this.resetQuestionForm();
      if (deletedQuestion && this.selectedQuestionIds().has(deletedQuestion.id)) {
        this.selectedQuestionIds.update((prev) => { const next = new Set(prev); next.delete(deletedQuestion.id); return next; });
      }
      this.activeAssessment.set(updatedAsm);
      this.callbacks?.onSyncItem(updatedAsm);
      this.triggerDraftAutoSave(true);
      this.autoPersistAssessmentToBackend(updatedAsm);
      this.callbacks?.onToast({ text: 'تم حذف السؤال', type: 'warning' });
    };
    if (this.callbacks?.onConfirmDeleteQuestion) this.callbacks.onConfirmDeleteQuestion(order, doDelete);
    else doDelete();
  }

  toggleQuestionSelection(id: string): void {
    this.selectedQuestionIds.update((prev) => { const next = new Set(prev); if (next.has(id)) next.delete(id); else next.add(id); return next; });
  }
  toggleSelectAllFilteredQuestions(): void {
    const filtered = this.editorFilteredQuestions();
    if (!filtered.length) return;
    this.selectedQuestionIds.update((prev) => {
      const allSelected = filtered.every((q) => prev.has(q.id));
      const next = new Set(prev);
      for (const q of filtered) { if (allSelected) next.delete(q.id); else next.add(q.id); }
      return next;
    });
  }
  clearQuestionSelection = () => this.selectedQuestionIds.set(new Set());
  deleteSelectedQuestions(): void {
    const asm = this.activeAssessment();
    const ids = this.selectedQuestionIds();
    if (!asm || !ids.size) return;
    if (asm.submissionsCount > 0) { this.callbacks?.onToast({ text: 'لا يمكن الحذف بعد بدء التسليمات.', type: 'error' }); return; }
    const doBulkDelete = () => {
      const current = this.activeAssessment();
      if (!current) return;
      const { updatedAsm, deletedIds, deletedCount } = buildQuestionsBulkDeleteUpdate(current, ids);
      if (this.editingQuestionId() && deletedIds.has(this.editingQuestionId()!)) this.resetQuestionForm();
      this.selectedQuestionIds.set(new Set());
      this.activeAssessment.set(updatedAsm);
      this.callbacks?.onSyncItem(updatedAsm);
      this.triggerDraftAutoSave(true);
      this.autoPersistAssessmentToBackend(updatedAsm);
      this.callbacks?.onToast({ text: this.langService.isArabic() ? `تم حذف ${deletedCount} سؤال` : `Deleted ${deletedCount} questions`, type: 'warning' });
    };
    if (this.callbacks?.onConfirmDeleteQuestions) this.callbacks.onConfirmDeleteQuestions(ids.size, doBulkDelete);
    else doBulkDelete();
  }

  onMcqKeyChanged(): void {
    if ((this.activeAssessment()?.submissionsCount || 0) > 0) this.autoRegradeWarning.set(true);
  }

  onQuestionsExtracted(extractedQuestions: IAdminAssessmentQuestion[]): void {
    const asm = this.activeAssessment();
    if (!asm || !extractedQuestions.length) return;
    const { updatedAsm, formatted } = buildExtractedQuestionsAssessment(
      asm,
      extractedQuestions,
      this.moduleFilterTab(),
      this.newQuestionModuleIndex()
    );
    this.activeAssessment.set(updatedAsm);
    this.callbacks?.onSyncItem(updatedAsm);
    const nextTab = resolveModuleFilterAfterExtraction(
      !!asm.isMultiModule,
      formatted,
      this.moduleFilterTab()
    );
    if (nextTab === 'ALL') this.moduleFilterTab.set('ALL');
    else if (nextTab === 1 || nextTab === 2) this.selectModuleFilterTab(nextTab);
    this.triggerDraftAutoSave(true);
    if (!this.isSaving()) this.autoPersistAssessmentToBackend(updatedAsm);
    this.callbacks?.onToast({ text: this.langService.isArabic() ? `تم حفظ ${extractedQuestions.length} أسئلة` : `Saved ${extractedQuestions.length} questions`, type: 'success' });
  }

  onFileSessionCached(session: ICachedFileSession): void {
    const id = this.activeAssessment()?.id;
    if (id) this.assessmentFileSessions.update((s) => ({ ...s, [id]: session }));
  }
  onExtractionSourceUpdated(source: IAssessmentExtractionSource | null): void {
    const asm = this.activeAssessment();
    if (!asm) return;
    const updated = buildExtractionSourceUpdate(asm, source);
    this.activeAssessment.set(updated);
    this.callbacks?.onSyncItem(updated);
  }
  onManualSlicingRequestedFromExtraction(session: ICachedFileSession): void {
    const asm = this.activeAssessment();
    if (asm?.id) {
      this.assessmentFileSessions.update((s) => ({ ...s, [asm.id]: session }));
      if (asm.isMultiModule && session.targetModuleIndex) this.selectComposerModule(session.targetModuleIndex);
    }
    this.callbacks?.onToast({ text: this.langService.isArabic() ? `تم تجهيز صفحة ${session.pageNumber} للقص.` : `Page ${session.pageNumber} ready for cropping.`, type: 'success' });
    this.openManualSlicerForComposer();
  }
  getManualSlicerImageSource = () => this.composer.manualSlicerImageSource() || this.composer.resolveManualSlicerImageSource(this.cachedFileSession());
  private getSlicerControllerHost(): EditorSlicerControllerHost {
    return {
      composer: this.composer, isDestroyed: () => this.isDestroyed, isArabic: () => this.langService.isArabic(),
      nextLoadToken: () => ++this.manualSlicerLoadToken, getLoadToken: () => this.manualSlicerLoadToken,
      getSession: () => this.cachedFileSession(), getActiveAssessment: () => this.activeAssessment(),
      updateSessionForActiveAssessment: (updater) => { const id = this.activeAssessment()?.id; if (id) this.assessmentFileSessions.update((m) => (m[id] ? { ...m, [id]: updater(m[id]) } : m)); },
      openAiExtractionFallback: () => this.isAiExtractionModalOpen.set(true), onToast: (t) => this.callbacks?.onToast(t),
      onAssessmentUpdated: (asm) => { this.activeAssessment.set(asm); this.callbacks?.onSyncItem(asm); this.autoPersistAssessmentToBackend(asm); },
      onScrollComposerIntoView: () => setTimeout(() => this.scrollElementIntoView('questionComposerSection', 'start'), 50),
      onTriggerDraftAutoSave: () => this.triggerDraftAutoSave(true)
    };
  }
  openManualSlicerForExistingQuestion = (q: IAdminAssessmentQuestion) => openSlicerForExistingQuestionHelper(this.getSlicerControllerHost(), this.http, q);
  openManualSlicerForComposer = () => openSlicerForComposerHelper(this.getSlicerControllerHost(), this.http);
  changeManualSlicerPage = (page: number) => changeEditorSlicerPageHelper(this.getSlicerControllerHost(), this.http, page);
  cancelManualSlicer = () => cancelEditorSlicerHelper(this.getSlicerControllerHost());
  onManualSliceSaved = (result: ISliceResult) => saveEditorManualSliceHelper(this.getSlicerControllerHost(), result);
  hasUnsavedComposerInput = () => this.composer.hasUnsavedComposerInput();
  triggerDraftAutoSave(immediate = false): void {
    this.hasPendingChanges = true;
    if (this.callbacks?.onTriggerDraftAutoSave) this.callbacks.onTriggerDraftAutoSave(immediate);
    else this.executeDraftAutoSave(immediate);
  }
  executeDraftAutoSave(immediate = false): void {
    const asm = this.activeAssessment();
    if (!asm) return;
    const draft = buildAssessmentDraftPayload(
      asm,
      this.composer.buildComposerSnapshot(),
      this.callbacks?.getDefaultScope?.(),
      this.callbacks?.studioContext
    );
    if (immediate) this.draftService.saveDraft(draft);
    else this.draftService.scheduleDebouncedSave(draft, 600);
  }
  restoreComposerFromSnapshot = (snapshot?: AssessmentDraft['composerSnapshot']) =>
    this.composer.restoreFromSnapshot(snapshot, this.moduleFilterTab());

  syncServerUpdatedAt(assessmentId: string, updatedAt: string): void {
    const incomingMs = new Date(updatedAt).getTime();
    if (!Number.isFinite(incomingMs)) return;
    const cur = this.activeAssessment();
    if (cur?.id !== assessmentId) return;
    const currentMs = cur.updatedAt ? new Date(cur.updatedAt).getTime() : NaN;
    if (Number.isFinite(currentMs) && incomingMs < currentMs) return;
    const updated = { ...cur, updatedAt: new Date(incomingMs).toISOString() };
    this.activeAssessment.set(updated);
    this.callbacks?.onSyncItem(updated);
  }

  private getPersistenceHost(): EditorPersistenceHost {
    return {
      isDestroyed: () => this.isDestroyed,
      isArabic: () => this.langService.isArabic(),
      isSaving: () => this.isSaving(),
      setSaving: (v) => this.isSaving.set(v),
      setClosingFromExplicitSave: (v) => (this.closingFromExplicitSave = v),
      activeAssessment: () => this.activeAssessment(),
      autoRegradeWarning: () => this.autoRegradeWarning(),
      hasUnsavedComposerInput: () => this.hasUnsavedComposerInput(),
      editingQuestionId: () => this.editingQuestionId(),
      saveQuestionWithoutPersist: () => this.saveQuestion(false),
      clearTransientOverlays: () => {
        this.isQuestionDrawerOpen.set(false); this.isExamOptionsOpen.set(false);
        this.isMathKeyboardOpen.set(false); this.mathKeyboardTarget.set(null);
      },
      setEditorError: (msg) => this.editorErrorMessage.set(msg),
      setEditorActiveTab: (tab) => this.editorActiveTab.set(tab),
      closeEditor: () => this.closeEditor(),
      reconcileServerQuestionIds: (id, sqs, skipped) => this.reconcileServerQuestionIds(id, sqs, skipped),
      onSyncItem: (item) => this.callbacks?.onSyncItem(item),
      onToast: (t) => this.callbacks?.onToast(t),
      onSavedSuccess: (item, regrade) => this.callbacks?.onSavedSuccess(item, regrade),
      updateServerUpdatedAt: (id, updatedAt) => this.syncServerUpdatedAt(id, updatedAt),
      markClean: () => (this.hasPendingChanges = false),
      getAutoPersistSub: () => this.autoPersistSub,
      setAutoPersistSub: (sub) => (this.autoPersistSub = sub),
      getAutoPersistAssessmentId: () => this.autoPersistAssessmentId,
      setAutoPersistAssessmentId: (id) => (this.autoPersistAssessmentId = id),
      getPendingAutoPersistAsm: () => this.pendingAutoPersistAsm,
      setPendingAutoPersistAsm: (asm) => (this.pendingAutoPersistAsm = asm),
      getOnAutoPersistSettled: () => this.onAutoPersistSettled,
      setOnAutoPersistSettled: (cb) => (this.onAutoPersistSettled = cb),
      setAutoPersistWaitTimer: (timer) => { if (this.autoPersistWaitTimer !== null) clearTimeout(this.autoPersistWaitTimer); this.autoPersistWaitTimer = timer; }
    };
  }
  private clearPendingAutoPersistWait(): boolean {
    const wasWaiting = this.autoPersistWaitTimer !== null || this.onAutoPersistSettled !== null;
    if (this.autoPersistWaitTimer !== null) { clearTimeout(this.autoPersistWaitTimer); this.autoPersistWaitTimer = null; }
    this.onAutoPersistSettled = null;
    return wasWaiting;
  }

  autoPersistAssessmentToBackend = (asm: AssessmentItem) => runAutoPersistAssessment(this.api, this.draftService, this.getPersistenceHost(), asm);
  saveAssessmentEditor = () => runSaveAssessmentEditor(this.api, this.draftService, this.getPersistenceHost());
  onMathKeyboardValueChange(val: string): void { if (this.composer.applyMathKeyboardValueChange(val)) this.triggerDraftAutoSave(false); }
  updateOption = (index: number, value: string) => this.composer.updateOption(index, value);
  updateAcceptedAnswer = (idx: number, eventOrVal: Event | string) => this.composer.updateAcceptedAnswer(idx, eventOrVal);

  hydrateExtractionSessionForAssessment(asm: AssessmentItem): void {
    hydrateExtractionSessionHelper(
      this.aiExtractionSessionService,
      {
        isDestroyed: () => this.isDestroyed,
        isEditorOpen: () => this.isEditorOpen(),
        activeAssessment: () => this.activeAssessment(),
        getSessionsMap: () => this.assessmentFileSessions(),
        setSessionForAssessment: (id, session) =>
          this.assessmentFileSessions.update((s) => ({ ...s, [id]: session }))
      },
      asm
    );
  }

  private reconcileServerQuestionIds(
    assessmentId: string,
    serverQuestions: any[],
    skippedIndices?: ReadonlySet<number>
  ): void {
    const currentAsm = this.activeAssessment();
    if (!currentAsm || currentAsm.id !== assessmentId) return;
    const { updatedQuestions, nextEditId } = reconcileQuestionsWithServerIds(
      currentAsm.questions,
      serverQuestions,
      this.editingQuestionId(),
      skippedIndices
    );
    if (nextEditId !== this.editingQuestionId()) this.editingQuestionId.set(nextEditId);
    const refreshed = { ...currentAsm, questions: updatedQuestions };
    this.activeAssessment.set(refreshed);
    if (!skippedIndices?.size) {
      this.callbacks?.onSyncItem(refreshed);
    }
  }

  scrollElementIntoView(id: string, block: ScrollLogicalPosition = 'nearest'): void {
    if (isPlatformBrowser(this.platformId) && typeof document !== 'undefined') {
      setTimeout(() => {
        document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block });
      }, 50);
    }
  }
}
