import { Injectable, PLATFORM_ID, computed, inject, signal } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { Subscription } from 'rxjs';
import {
  AcademicTermCode,
  CurriculumCode,
  IAdminAssessmentQuestion,
  IAssessmentExtractionSource,
  ICachedFileSession,
  QuestionType
} from '@core/models';
import { AssessmentDraftService } from '../../../../core/offline-db/assessment-draft.service';
import { AssessmentDraft } from '../../../../core/offline-db/assessment-draft.models';
import { AiExtractionSessionService } from '../../../../core/offline-db/ai-extraction-session.service';
import { ModalNavigationService } from '../../../../core/services/modal-navigation.service';
import { ViewTransitionService } from '../../../../core/services/view-transition.service';
import { LangService } from '../../../../core/seo-theme-i18n/lang.service';
import {
  IVisualMathEditorTarget,
  stripLatexDelimiters,
  toVisualMath
} from '../../../../shared/components/math-virtual-keyboard/math-virtual-keyboard.models';
import { ISliceResult } from '../../../../shared/components/manual-image-slicer-modal/manual-image-slicer-modal.models';
import { cleanOptionText } from '../../../../shared/utils/option-formatter.util';
import {
  AdminCurriculumCatalogService,
  AdminGulfCountryCode,
  AdminIntlDivisionCode
} from '../../shared/admin-curriculum-catalog.service';
import {
  AdminQuestionComposerDraft,
  AdminQuestionDraftType
} from '../../shared/admin-question-composer/admin-question-composer.component';
import { AssessmentItem, AssessmentSettingsFormValue } from '../assessment-studio.models';
import { AssessmentStudioService } from './assessment-studio.service';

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
  onTriggerDraftAutoSave?: (immediate: boolean) => void;
}

@Injectable()
export class AssessmentEditorStore {
  private readonly platformId = inject(PLATFORM_ID);
  readonly langService = inject(LangService);
  readonly draftService = inject(AssessmentDraftService);
  private readonly aiExtractionSessionService = inject(AiExtractionSessionService);
  private readonly modalNav = inject(ModalNavigationService);
  private readonly viewTransition = inject(ViewTransitionService);
  readonly catalog = inject(AdminCurriculumCatalogService);
  readonly api = inject(AssessmentStudioService);

  private callbacks: AssessmentEditorCallbacks | null = null;
  autoPersistSub: Subscription | null = null;
  private closingFromExplicitSave = false;
  isDestroyed = false;

  // Editor State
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
  readonly isExamOptionsOpen = signal<boolean>(false);
  readonly isQuestionDrawerOpen = signal<boolean>(false);

  // Question Composer State
  readonly newQuestionType = signal<QuestionType>('MCQ');
  readonly newQuestionTextAr = signal<string>('');
  readonly newQuestionImageUrl = signal<string | null>(null);
  readonly newQuestionOptions = signal<string[]>(['', '', '', '']);
  readonly newQuestionAcceptedAnswers = signal<string[]>(['']);
  readonly newQuestionCorrectIndex = signal<number>(0);
  readonly newQuestionPoints = signal<number>(5);
  readonly newQuestionModuleIndex = signal<1 | 2>(1);
  readonly newQuestionYoutubeUrl = signal<string>('');
  readonly newQuestionSolutionType = signal<'VIDEO' | 'POST'>('VIDEO');
  readonly editingQuestionId = signal<string | null>(null);
  readonly composerOriginalSnapshot = signal<AdminQuestionComposerDraft | null>(null);
  private wasComposerEmptyBeforeLastChange = false;

  // Virtual Keyboard & AI / Slicer State
  readonly isMathKeyboardOpen = signal<boolean>(false);
  readonly mathKeyboardTarget = signal<HTMLInputElement | HTMLTextAreaElement | IVisualMathEditorTarget | null>(null);
  readonly isAiExtractionModalOpen = signal<boolean>(false);
  readonly assessmentFileSessions = signal<Record<string, ICachedFileSession>>({});
  readonly isManualSlicerOpen = signal<boolean>(false);
  readonly activeQuestionForSlicing = signal<IAdminAssessmentQuestion | null>(null);

  readonly cachedFileSession = computed<ICachedFileSession | null>(() => {
    const asm = this.activeAssessment();
    if (!asm?.id) return null;
    return this.assessmentFileSessions()[asm.id] || null;
  });

  readonly module1QuestionsCount = computed(() => {
    const qs = this.activeAssessment()?.questions || [];
    return qs.filter((q) => q.moduleIndex !== 2).length;
  });

  readonly module2QuestionsCount = computed(() => {
    const qs = this.activeAssessment()?.questions || [];
    return qs.filter((q) => q.moduleIndex === 2).length;
  });

  readonly editorFilteredQuestions = computed(() => {
    const asm = this.activeAssessment();
    if (!asm?.questions) return [];
    const tab = this.moduleFilterTab();
    if (tab === 'ALL' || !asm.isMultiModule) return asm.questions;
    return tab === 1
      ? asm.questions.filter((q) => q.moduleIndex !== 2)
      : asm.questions.filter((q) => q.moduleIndex === 2);
  });

  readonly composerDraft = computed<AdminQuestionComposerDraft>(() => {
    const rawType = this.newQuestionType();
    const type: AdminQuestionDraftType =
      rawType === 'INPUT_TEXT' ? 'INPUT_TEXT' : rawType === 'MCQ' ? 'MCQ' : 'ESSAY';
    return {
      type,
      textAr: this.newQuestionTextAr(),
      imageUrl: this.newQuestionImageUrl(),
      options: this.newQuestionOptions(),
      correctIndex: this.newQuestionCorrectIndex(),
      acceptedAnswers: this.newQuestionAcceptedAnswers(),
      youtubeUrl: this.newQuestionYoutubeUrl(),
      solutionType: this.newQuestionSolutionType(),
      points: this.newQuestionPoints(),
      moduleIndex: this.newQuestionModuleIndex()
    };
  });

  readonly isComposerDirtyFromOriginal = computed<boolean>(() => {
    const snap = this.composerOriginalSnapshot();
    if (!snap) return false;
    const cur = this.composerDraft();
    if (cur.type !== snap.type) return true;
    if ((cur.textAr || '') !== (snap.textAr || '')) return true;
    if ((cur.imageUrl || null) !== (snap.imageUrl || null)) return true;
    if (cur.correctIndex !== snap.correctIndex) return true;
    if ((cur.youtubeUrl || '') !== (snap.youtubeUrl || '')) return true;
    if (cur.solutionType !== snap.solutionType) return true;
    if (cur.points !== snap.points) return true;
    if (cur.moduleIndex !== snap.moduleIndex) return true;

    if (cur.options.length !== snap.options.length) return true;
    for (let i = 0; i < cur.options.length; i++) {
      if ((cur.options[i] || '') !== (snap.options[i] || '')) return true;
    }

    if (cur.acceptedAnswers.length !== snap.acceptedAnswers.length) return true;
    for (let i = 0; i < cur.acceptedAnswers.length; i++) {
      if ((cur.acceptedAnswers[i] || '') !== (snap.acceptedAnswers[i] || '')) return true;
    }

    return false;
  });

  readonly editorSettingsFormValue = computed<AssessmentSettingsFormValue | null>(() => {
    const asm = this.activeAssessment();
    if (!asm) return null;
    return {
      assessmentType: (asm.assessmentType as any) || 'QUIZ',
      titleAr: asm.titleAr || '',
      titleEn: asm.titleEn || '',
      curriculum: asm.curriculum,
      gradeLevel: asm.gradeLevel,
      term: asm.term,
      unitPackageId: asm.unitId || null,
      lectureId: asm.lectureId || null,
      durationMinutes: asm.durationMinutes || 45,
      isMultiModule: !!asm.isMultiModule,
      module1TimeMinutes: asm.module1TimeMinutes ?? 35,
      module2TimeMinutes: asm.module2TimeMinutes ?? 35,
      passPercentage: asm.passPercentage ?? 60,
      maxAttempts: asm.maxAttempts ?? 1,
      isScheduled: !!asm.isScheduled,
      availableFrom: asm.availableFrom || null,
      availableUntil: asm.availableUntil || null,
      calculatorType: asm.calculatorType || 'NONE',
      referenceSheetUrl: asm.referenceSheetUrl || null,
      isPlacementTest: !!asm.isPlacementTest,
      requiresTeacherReview: !!asm.requiresTeacherReview,
      requiresPassToUnlockNext: asm.requiresPassToUnlockNext !== false,
      xpReward: asm.xpReward ?? null
    };
  });

  bindCallbacks(cb: AssessmentEditorCallbacks): void {
    this.callbacks = cb;
  }

  hasEssayQuestions(asm: AssessmentItem | null | undefined = this.activeAssessment()): boolean {
    if (!asm?.questions) return false;
    return asm.questions.some((q) => q.type === 'ESSAY' || (q.type as string) === 'ESSAY_PHOTO');
  }

  applySettingsFormChange(next: AssessmentSettingsFormValue): void {
    const asm = this.activeAssessment();
    if (!asm) return;
    this.activeAssessment.set({
      ...asm,
      titleAr: next.titleAr,
      titleEn: next.titleEn,
      curriculum: next.curriculum,
      gradeLevel: next.gradeLevel,
      term: next.term,
      lectureId: next.lectureId,
      durationMinutes: next.durationMinutes,
      isMultiModule: next.isMultiModule,
      module1TimeMinutes: next.module1TimeMinutes,
      module2TimeMinutes: next.module2TimeMinutes,
      passPercentage: next.passPercentage,
      maxAttempts: next.maxAttempts,
      isScheduled: next.isScheduled,
      availableFrom: next.availableFrom,
      availableUntil: next.availableUntil,
      calculatorType: next.calculatorType,
      referenceSheetUrl: next.referenceSheetUrl,
      isPlacementTest: next.isPlacementTest,
      requiresTeacherReview: next.requiresTeacherReview,
      requiresPassToUnlockNext: next.requiresPassToUnlockNext !== false,
      xpReward: next.xpReward ?? null
    });
    this.triggerDraftAutoSave(false);
  }

  private cloneComposerDraft(draft: AdminQuestionComposerDraft): AdminQuestionComposerDraft {
    return {
      type: draft.type,
      textAr: draft.textAr || '',
      imageUrl: draft.imageUrl || null,
      options: Array.isArray(draft.options) ? [...draft.options] : ['', '', '', ''],
      correctIndex: Number.isFinite(draft.correctIndex) ? draft.correctIndex : 0,
      acceptedAnswers:
        Array.isArray(draft.acceptedAnswers) && draft.acceptedAnswers.length > 0
          ? [...draft.acceptedAnswers]
          : [''],
      youtubeUrl: draft.youtubeUrl || '',
      solutionType: draft.solutionType === 'POST' ? 'POST' : 'VIDEO',
      points: Number.isFinite(draft.points) ? draft.points : 5,
      moduleIndex: draft.moduleIndex === 2 ? 2 : 1
    };
  }

  applyComposerDraft(next: AdminQuestionComposerDraft): void {
    this.wasComposerEmptyBeforeLastChange = !this.hasUnsavedComposerInput();
    const prevImg = this.newQuestionImageUrl();
    const prevMod = this.newQuestionModuleIndex();
    this.newQuestionType.set(next.type);
    this.newQuestionTextAr.set(next.textAr);
    this.newQuestionImageUrl.set(next.imageUrl);
    this.newQuestionOptions.set(next.options);
    this.newQuestionCorrectIndex.set(next.correctIndex);
    this.newQuestionAcceptedAnswers.set(next.acceptedAnswers);
    this.newQuestionYoutubeUrl.set(next.youtubeUrl);
    this.newQuestionSolutionType.set(next.solutionType);
    this.newQuestionPoints.set(next.points);
    if (next.moduleIndex !== prevMod) {
      this.selectComposerModule(next.moduleIndex);
    }
    if (next.imageUrl && next.imageUrl !== prevImg) {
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
    let copy: AssessmentItem = JSON.parse(JSON.stringify(item));
    copy.isScheduled = !!(copy.availableFrom || copy.availableUntil);
    copy.isMultiModule = !!copy.isMultiModule;
    copy.module1TimeMinutes = copy.module1TimeMinutes || 35;
    copy.module2TimeMinutes = copy.module2TimeMinutes || 35;

    this.moduleFilterTab.set('ALL');
    const syncDraft = this.draftService.getDraftSync(copy.id);
    if (syncDraft) {
      copy = this.api.applyDraftToAssessmentItem(copy, syncDraft);
      this.restoreComposerFromSnapshot(syncDraft.composerSnapshot);
    } else {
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

    const navId = this.callbacks?.modalNavId || 'assessment-studio-editor';
    this.modalNav.registerModal({
      id: navId,
      saveDraft: () => this.triggerDraftAutoSave(true),
      close: () => this.closeEditor()
    });

    this.hydrateExtractionSessionForAssessment(copy);

    this.draftService.getDraft(copy.id).then((asyncDraft) => {
      if (
        asyncDraft &&
        this.isEditorOpen() &&
        this.activeAssessment()?.id === copy.id &&
        (!syncDraft || (asyncDraft.updatedAt || 0) > (syncDraft.updatedAt || 0))
      ) {
        const merged = this.api.applyDraftToAssessmentItem(this.activeAssessment()!, asyncDraft);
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
      if (!this.closingFromExplicitSave) {
        this.triggerDraftAutoSave(true);
        if (currentAsm.questions?.length > 0 && !this.isSaving() && !this.autoPersistSub) {
          this.autoPersistAssessmentToBackend(currentAsm);
        }
      }
    }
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
    const updated: AssessmentItem = {
      ...asm,
      isMultiModule: nextMulti,
      module1TimeMinutes: asm.module1TimeMinutes || 35,
      module2TimeMinutes: asm.module2TimeMinutes || 35
    };
    this.activeAssessment.set(updated);
    this.callbacks?.onSyncItem(updated);
    if (!nextMulti) {
      this.moduleFilterTab.set('ALL');
      this.newQuestionModuleIndex.set(1);
    }
    this.triggerDraftAutoSave(true);
  }

  selectModuleFilterTab(tab: 'ALL' | 1 | 2): void {
    this.moduleFilterTab.set(tab);
    if (tab === 1 || tab === 2) this.newQuestionModuleIndex.set(tab);
  }

  selectComposerModule(mod: 1 | 2): void {
    this.newQuestionModuleIndex.set(mod);
    if (this.moduleFilterTab() !== 'ALL') this.moduleFilterTab.set(mod);
  }

  setReferenceSheetActive(active: boolean): void {
    this.isRefSheetActiveInEditor.set(active);
    if (!active) {
      this.activeAssessment.update((a) => (a ? { ...a, referenceSheetUrl: null } : null));
      this.triggerDraftAutoSave(true);
    }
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

  resetQuestionForm(resetModuleToDefault = false): void {
    this.isQuestionDrawerOpen.set(false);
    this.isExamOptionsOpen.set(false);
    this.isMathKeyboardOpen.set(false);
    this.mathKeyboardTarget.set(null);
    this.editingQuestionId.set(null);
    this.newQuestionType.set('MCQ');
    this.newQuestionTextAr.set('');
    this.newQuestionImageUrl.set(null);
    this.newQuestionOptions.set(['', '', '', '']);
    this.newQuestionAcceptedAnswers.set(['']);
    this.newQuestionCorrectIndex.set(0);
    this.newQuestionPoints.set(5);
    if (resetModuleToDefault) {
      this.newQuestionModuleIndex.set(1);
    } else {
      const tab = this.moduleFilterTab();
      if (tab === 1 || tab === 2) this.newQuestionModuleIndex.set(tab);
    }
    this.newQuestionYoutubeUrl.set('');
    this.newQuestionSolutionType.set('VIDEO');
    this.composerOriginalSnapshot.set(null);
    this.wasComposerEmptyBeforeLastChange = false;
  }

  editQuestion(q: IAdminAssessmentQuestion, cardIdPrefix = 'question-card-'): void {
    this.editorActiveTab.set('QUESTIONS');
    this.editingQuestionId.set(q.id);
    this.newQuestionType.set(q.type === 'ESSAY_PHOTO' ? 'ESSAY' : q.type);
    this.newQuestionTextAr.set(q.textAr || '');
    this.newQuestionImageUrl.set(q.questionImageUrl || null);
    const rawOpts =
      q.options?.length === 4
        ? [...q.options]
        : q.options?.length
          ? [...q.options, '', '', ''].slice(0, 4)
          : ['', '', '', ''];
    this.newQuestionOptions.set(rawOpts);
    this.newQuestionAcceptedAnswers.set(q.acceptedAnswers?.length ? [...q.acceptedAnswers] : ['']);
    this.newQuestionCorrectIndex.set(q.correctOptionIndex >= 0 ? q.correctOptionIndex : 0);
    this.newQuestionPoints.set(Math.max(1, Math.min(50, Number(q.points) || 5)));
    this.newQuestionModuleIndex.set(q.moduleIndex === 2 ? 2 : 1);
    const yt = (q.youtubeSolutionUrl || '').trim();
    this.newQuestionYoutubeUrl.set(yt);
    this.newQuestionSolutionType.set(
      yt.includes('/post/') || yt.includes('/community') ? 'POST' : 'VIDEO'
    );
    this.composerOriginalSnapshot.set(this.cloneComposerDraft(this.composerDraft()));
    this.wasComposerEmptyBeforeLastChange = false;

    this.scrollElementIntoView(`${cardIdPrefix}${q.id}`);
    this.callbacks?.onToast({
      text: this.langService.isArabic()
        ? `جاري تعديل السؤال رقم ${q.order}`
        : `Editing Question #${q.order}`,
      type: 'warning'
    });
  }

  onComposerPasted(): void {
    if (
      this.wasComposerEmptyBeforeLastChange &&
      !this.editingQuestionId() &&
      !this.composerOriginalSnapshot() &&
      this.hasUnsavedComposerInput()
    ) {
      this.composerOriginalSnapshot.set(this.cloneComposerDraft(this.composerDraft()));
      this.triggerDraftAutoSave(true);
    }
    this.wasComposerEmptyBeforeLastChange = false;
  }

  undoComposerToOriginal(): void {
    const snap = this.composerOriginalSnapshot();
    if (!snap) return;
    const restored = this.cloneComposerDraft(snap);
    this.newQuestionType.set(restored.type);
    this.newQuestionTextAr.set(restored.textAr);
    this.newQuestionImageUrl.set(restored.imageUrl);
    this.newQuestionOptions.set(restored.options);
    this.newQuestionCorrectIndex.set(restored.correctIndex);
    this.newQuestionAcceptedAnswers.set(restored.acceptedAnswers);
    this.newQuestionYoutubeUrl.set(restored.youtubeUrl);
    this.newQuestionSolutionType.set(restored.solutionType);
    this.newQuestionPoints.set(restored.points);
    this.newQuestionModuleIndex.set(restored.moduleIndex);
    this.wasComposerEmptyBeforeLastChange = false;
    this.triggerDraftAutoSave(true);
    this.callbacks?.onToast({
      text: this.langService.isArabic()
        ? 'تمت استعادة النسخة الأصلية'
        : 'Original version restored',
      type: 'success'
    });
  }

  cancelQuestionEdit(cardIdPrefix = 'question-card-'): void {
    const editId = this.editingQuestionId();
    this.resetQuestionForm();
    if (editId) this.scrollElementIntoView(`${cardIdPrefix}${editId}`);
    this.callbacks?.onToast({
      text: this.langService.isArabic() ? 'تم إلغاء التعديل' : 'Edit cancelled',
      type: 'warning'
    });
  }

  saveQuestion(autoPersist = true, cardIdPrefix = 'question-card-'): boolean {
    const asm = this.activeAssessment();
    if (!asm) return false;

    const validationError = this.api.validateQuestionDraft(
      this.composerDraft(),
      this.langService.isArabic()
    );
    if (validationError) {
      this.callbacks?.onToast({ text: validationError, type: 'error' });
      return false;
    }

    const editId = this.editingQuestionId();
    const text = this.newQuestionTextAr().trim();
    const qType = this.newQuestionType();
    const points = Math.max(1, Math.min(50, Number(this.newQuestionPoints()) || 5));

    const builtFields = {
      type: qType,
      textAr:
        text ||
        (this.langService.isArabic() ? 'مسألة رياضية مصورة' : 'Visual Math Problem'),
      questionImageUrl: this.newQuestionImageUrl(),
      options: qType === 'MCQ' ? this.newQuestionOptions().map((o) => cleanOptionText(o).trim()) : [],
      correctOptionIndex: qType === 'MCQ' ? this.newQuestionCorrectIndex() : -1,
      acceptedAnswers:
        qType === 'INPUT_TEXT'
          ? this.newQuestionAcceptedAnswers()
              .map((a) => a.trim())
              .filter(Boolean)
          : undefined,
      points,
      moduleIndex: (asm.isMultiModule ? (this.newQuestionModuleIndex() === 2 ? 2 : 1) : 1) as 1 | 2,
      youtubeSolutionUrl: (this.newQuestionYoutubeUrl() || '').trim() || null
    };

    let nextQuestions: IAdminAssessmentQuestion[];
    if (editId) {
      const idx = asm.questions.findIndex((q) => q.id === editId);
      if (idx === -1) {
        this.resetQuestionForm();
        return false;
      }
      nextQuestions = [...asm.questions];
      nextQuestions[idx] = { ...asm.questions[idx], ...builtFields };
    } else {
      const newQ: IAdminAssessmentQuestion = {
        id: `q_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
        order: asm.questions.length + 1,
        ...builtFields
      };
      nextQuestions = [...asm.questions, newQ];
    }

    const hasAnyEssay = nextQuestions.some(
      (q) => q.type === 'ESSAY' || (q.type as string) === 'ESSAY_PHOTO'
    );
    const updatedAsm: AssessmentItem = {
      ...asm,
      questions: nextQuestions,
      requiresTeacherReview: hasAnyEssay ? true : asm.requiresTeacherReview,
      totalPoints: nextQuestions.reduce((sum, q) => sum + (q.points || 1), 0)
    };
    this.activeAssessment.set(updatedAsm);
    this.callbacks?.onSyncItem(updatedAsm);
    this.resetQuestionForm();
    this.triggerDraftAutoSave(true);
    if (autoPersist && !this.isSaving()) {
      this.autoPersistAssessmentToBackend(updatedAsm);
    }

    if (editId && asm.submissionsCount > 0) {
      this.autoRegradeWarning.set(true);
    }

    this.callbacks?.onToast({
      text: editId
        ? this.langService.isArabic()
          ? 'تم حفظ السؤال'
          : 'Question saved'
        : this.langService.isArabic()
          ? 'تمت إضافة السؤال'
          : 'Question added',
      type: 'success'
    });

    if (editId) this.scrollElementIntoView(`${cardIdPrefix}${editId}`);
    return true;
  }

  private getQuestionModuleKey(q: IAdminAssessmentQuestion): 1 | 2 {
    return q.moduleIndex === 2 ? 2 : 1;
  }

  private findAdjacentQuestionIndexInScope(
    questions: IAdminAssessmentQuestion[],
    fromIndex: number,
    direction: -1 | 1,
    isMultiModule: boolean
  ): number {
    if (fromIndex < 0 || fromIndex >= questions.length) return -1;
    if (!isMultiModule) {
      const target = fromIndex + direction;
      return target >= 0 && target < questions.length ? target : -1;
    }

    const moduleKey = this.getQuestionModuleKey(questions[fromIndex]);
    for (let i = fromIndex + direction; i >= 0 && i < questions.length; i += direction) {
      if (this.getQuestionModuleKey(questions[i]) === moduleKey) {
        return i;
      }
    }
    return -1;
  }

  canMoveQuestionUp(q: IAdminAssessmentQuestion): boolean {
    const asm = this.activeAssessment();
    if (!asm || !asm.questions?.length || this.isSaving()) return false;
    const idx = asm.questions.findIndex((item) => item.id === q.id);
    return this.findAdjacentQuestionIndexInScope(asm.questions, idx, -1, !!asm.isMultiModule) !== -1;
  }

  canMoveQuestionDown(q: IAdminAssessmentQuestion): boolean {
    const asm = this.activeAssessment();
    if (!asm || !asm.questions?.length || this.isSaving()) return false;
    const idx = asm.questions.findIndex((item) => item.id === q.id);
    return this.findAdjacentQuestionIndexInScope(asm.questions, idx, 1, !!asm.isMultiModule) !== -1;
  }

  moveQuestionUp(q: IAdminAssessmentQuestion): void {
    const asm = this.activeAssessment();
    if (!asm || !asm.questions?.length || this.isSaving()) return;
    const fromIndex = asm.questions.findIndex((item) => item.id === q.id);
    const toIndex = this.findAdjacentQuestionIndexInScope(
      asm.questions,
      fromIndex,
      -1,
      !!asm.isMultiModule
    );
    if (toIndex === -1) return;
    this.reorderQuestionByIndex(fromIndex, toIndex);
  }

  moveQuestionDown(q: IAdminAssessmentQuestion): void {
    const asm = this.activeAssessment();
    if (!asm || !asm.questions?.length || this.isSaving()) return;
    const fromIndex = asm.questions.findIndex((item) => item.id === q.id);
    const toIndex = this.findAdjacentQuestionIndexInScope(
      asm.questions,
      fromIndex,
      1,
      !!asm.isMultiModule
    );
    if (toIndex === -1) return;
    this.reorderQuestionByIndex(fromIndex, toIndex);
  }

  private reorderQuestionByIndex(fromIndex: number, toIndex: number): void {
    const asm = this.activeAssessment();
    if (!asm || !asm.questions?.length) return;
    const list = [...asm.questions];
    const current = list[fromIndex];
    const target = list[toIndex];
    if (!current || !target) return;

    list[fromIndex] = target;
    list[toIndex] = current;
    const reindexed = list.map((item, idx) => ({ ...item, order: idx + 1 }));

    const updatedAsm: AssessmentItem = {
      ...asm,
      questions: reindexed
    };
    this.activeAssessment.set(updatedAsm);
    this.callbacks?.onSyncItem(updatedAsm);
    this.triggerDraftAutoSave(true);
    if (!this.isSaving()) {
      this.autoPersistAssessmentToBackend(updatedAsm);
    }
    this.callbacks?.onToast({
      text: this.langService.isArabic() ? 'تم تحديث ترتيب الأسئلة' : 'Question order updated',
      type: 'success'
    });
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
      const target = current.questions.find((q) => q.order === order);
      if (target && target.id === this.editingQuestionId()) {
        this.resetQuestionForm();
      }
      const filtered = current.questions
        .filter((q) => q.order !== order)
        .map((q, idx) => ({ ...q, order: idx + 1 }));
      const updatedAsm: AssessmentItem = {
        ...current,
        questions: filtered,
        totalPoints: filtered.reduce((sum, q) => sum + (q.points || 1), 0)
      };
      this.activeAssessment.set(updatedAsm);
      this.callbacks?.onSyncItem(updatedAsm);
      this.triggerDraftAutoSave(true);
      this.autoPersistAssessmentToBackend(updatedAsm);
      this.callbacks?.onToast({ text: 'تم حذف السؤال', type: 'warning' });
    };

    if (this.callbacks?.onConfirmDeleteQuestion) {
      this.callbacks.onConfirmDeleteQuestion(order, doDelete);
    } else {
      doDelete();
    }
  }

  onMcqKeyChanged(): void {
    const asm = this.activeAssessment();
    if (asm && asm.submissionsCount > 0) this.autoRegradeWarning.set(true);
  }

  onQuestionsExtracted(extractedQuestions: IAdminAssessmentQuestion[]): void {
    const asm = this.activeAssessment();
    if (!asm || !extractedQuestions.length) return;
    const currentQuestions = asm.questions || [];
    const defaultMod: 1 | 2 =
      asm.isMultiModule && (this.moduleFilterTab() === 2 || this.newQuestionModuleIndex() === 2)
        ? 2
        : 1;
    const formatted: IAdminAssessmentQuestion[] = extractedQuestions.map((q, idx) => ({
      ...q,
      order: currentQuestions.length + idx + 1,
      moduleIndex: (asm.isMultiModule
        ? q.moduleIndex === 2
          ? 2
          : q.moduleIndex === 1
            ? 1
            : defaultMod
        : 1) as 1 | 2
    }));

    const updatedQuestions = [...currentQuestions, ...formatted];
    const hasEssay = updatedQuestions.some(
      (q) => q.type === 'ESSAY' || (q.type as string) === 'ESSAY_PHOTO'
    );
    const updatedAsm: AssessmentItem = {
      ...asm,
      questions: updatedQuestions,
      requiresTeacherReview: hasEssay ? true : asm.requiresTeacherReview,
      totalPoints: updatedQuestions.reduce((sum, q) => sum + (q.points || 1), 0)
    };
    this.activeAssessment.set(updatedAsm);
    this.callbacks?.onSyncItem(updatedAsm);
    if (asm.isMultiModule) {
      const hasM2 = formatted.some((q) => q.moduleIndex === 2);
      const hasM1 = formatted.some((q) => q.moduleIndex !== 2);
      if (hasM2 && hasM1) this.moduleFilterTab.set('ALL');
      else if (hasM2 && this.moduleFilterTab() === 1) this.selectModuleFilterTab(2);
      else if (hasM1 && !hasM2 && this.moduleFilterTab() === 2) this.selectModuleFilterTab(1);
    }
    this.triggerDraftAutoSave(true);
    if (!this.isSaving()) this.autoPersistAssessmentToBackend(updatedAsm);
    this.callbacks?.onToast({
      text: this.langService.isArabic()
        ? `تم حفظ ${extractedQuestions.length} أسئلة`
        : `Saved ${extractedQuestions.length} questions`,
      type: 'success'
    });
  }

  onFileSessionCached(session: ICachedFileSession): void {
    const asm = this.activeAssessment();
    if (asm?.id) {
      this.assessmentFileSessions.update((s) => ({ ...s, [asm.id]: session }));
    }
  }

  onExtractionSourceUpdated(source: IAssessmentExtractionSource | null): void {
    const asm = this.activeAssessment();
    if (!asm) return;
    const updated: AssessmentItem = { ...asm, extractionSource: source };
    this.activeAssessment.set(updated);
    this.callbacks?.onSyncItem(updated);
  }

  onManualSlicingRequestedFromExtraction(session: ICachedFileSession): void {
    const asm = this.activeAssessment();
    if (asm?.id) {
      this.assessmentFileSessions.update((s) => ({ ...s, [asm.id]: session }));
      if (asm.isMultiModule && session.targetModuleIndex) {
        this.selectComposerModule(session.targetModuleIndex);
      }
    }
    this.callbacks?.onToast({
      text: this.langService.isArabic()
        ? `تم تجهيز صفحة ${session.pageNumber} للقص.`
        : `Page ${session.pageNumber} ready for cropping.`,
      type: 'success'
    });
    this.openManualSlicerForComposer();
  }

  getManualSlicerImageSource(): HTMLCanvasElement | string | null {
    const sess = this.cachedFileSession();
    if (!sess) return null;
    if (sess.canvas) return sess.canvas;
    if (sess.dataUrl) return sess.dataUrl;
    if (sess.fileType === 'image') {
      const idx = Math.max(0, (sess.pageNumber || 1) - 1);
      if (sess.remoteFileUrls?.length) {
        return sess.remoteFileUrls[idx] || sess.remoteFileUrls[0] || sess.remoteFileUrl || null;
      }
      return sess.remoteFileUrl || null;
    }
    return null;
  }

  openManualSlicerForExistingQuestion(q: IAdminAssessmentQuestion): void {
    const sess = this.cachedFileSession();
    if (sess && !sess.canvas && !sess.dataUrl && sess.fileType === 'pdf' && sess.remoteFileUrl) {
      this.isAiExtractionModalOpen.set(true);
      return;
    }
    this.activeQuestionForSlicing.set(q);
    this.isManualSlicerOpen.set(true);
  }

  openManualSlicerForComposer(): void {
    const sess = this.cachedFileSession();
    if (sess && !sess.canvas && !sess.dataUrl && sess.fileType === 'pdf' && sess.remoteFileUrl) {
      this.isAiExtractionModalOpen.set(true);
      return;
    }
    this.activeQuestionForSlicing.set(null);
    this.isManualSlicerOpen.set(true);
  }

  onManualSliceSaved(result: ISliceResult): void {
    const q = this.activeQuestionForSlicing();
    if (q) {
      if (this.editingQuestionId() === q.id) {
        this.newQuestionImageUrl.set(result.imageUrl);
      } else {
        q.questionImageUrl = result.imageUrl;
        const asm = this.activeAssessment();
        if (asm) {
          const updatedAsm: AssessmentItem = {
            ...asm,
            questions: asm.questions.map((item) =>
              item.id === q.id ? { ...item, questionImageUrl: result.imageUrl } : item
            )
          };
          this.activeAssessment.set(updatedAsm);
          this.callbacks?.onSyncItem(updatedAsm);
          this.autoPersistAssessmentToBackend(updatedAsm);
        }
      }
    } else {
      this.newQuestionImageUrl.set(result.imageUrl);
      setTimeout(() => this.scrollElementIntoView('questionComposerSection', 'start'), 50);
    }
    this.isManualSlicerOpen.set(false);
    this.activeQuestionForSlicing.set(null);
    this.triggerDraftAutoSave(true);
    this.callbacks?.onToast({
      text: this.langService.isArabic() ? 'تم قص الصورة' : 'Image cropped',
      type: 'success'
    });
  }

  hasUnsavedComposerInput(): boolean {
    return (
      Boolean(this.newQuestionTextAr().trim()) ||
      Boolean(this.newQuestionImageUrl()) ||
      this.newQuestionOptions().some((o) => Boolean((o || '').trim())) ||
      this.newQuestionAcceptedAnswers().some((a) => Boolean((a || '').trim()))
    );
  }

  triggerDraftAutoSave(immediate = false): void {
    if (this.callbacks?.onTriggerDraftAutoSave) {
      this.callbacks.onTriggerDraftAutoSave(immediate);
      return;
    }
    this.executeDraftAutoSave(immediate);
  }

  executeDraftAutoSave(immediate = false): void {
    const asm = this.activeAssessment();
    if (!asm) return;
    const scope = this.callbacks?.getDefaultScope?.();
    const draft: AssessmentDraft = {
      draftId: asm.id || 'new_assessment_draft',
      assessmentId: asm.id || null,
      draftType: 'EDIT',
      titleAr: asm.titleAr || '',
      titleEn: asm.titleEn || '',
      curriculum: asm.curriculum || scope?.curriculum || 'EGYPTIAN',
      gradeLevel: asm.gradeLevel || scope?.gradeLevel || 'SEC_3',
      term: asm.term || scope?.term || 'TERM_1',
      calculatorType: asm.calculatorType || 'NONE',
      referenceSheetUrl: asm.referenceSheetUrl || null,
      durationMinutes: asm.durationMinutes || 30,
      isMultiModule: !!asm.isMultiModule,
      module1TimeMinutes: asm.module1TimeMinutes ?? 35,
      module2TimeMinutes: asm.module2TimeMinutes ?? 35,
      passPercentage: asm.passPercentage ?? 60,
      maxAttempts: asm.maxAttempts ?? 1,
      isScheduled: !!asm.isScheduled,
      availableFrom: asm.availableFrom || null,
      availableUntil: asm.availableUntil || null,
      isPlacementTest: !!asm.isPlacementTest,
      requiresTeacherReview: !!asm.requiresTeacherReview,
      requiresPassToUnlockNext: asm.requiresPassToUnlockNext !== false,
      totalPoints: asm.totalPoints || (asm.questions || []).reduce((sum, q) => sum + (q.points || 1), 0),
      questions: asm.questions || [],
      composerSnapshot: {
        editingQuestionId: this.editingQuestionId(),
        type: this.newQuestionType(),
        textAr: this.newQuestionTextAr(),
        imageUrl: this.newQuestionImageUrl(),
        options: this.newQuestionOptions(),
        acceptedAnswers: this.newQuestionAcceptedAnswers(),
        correctIndex: this.newQuestionCorrectIndex(),
        points: this.newQuestionPoints(),
        moduleIndex: this.newQuestionModuleIndex(),
        youtubeUrl: this.newQuestionYoutubeUrl(),
        solutionType: this.newQuestionSolutionType(),
        originalSnapshot: this.composerOriginalSnapshot()
          ? this.cloneComposerDraft(this.composerOriginalSnapshot()!)
          : null
      },
      createdAt: Date.now(),
      updatedAt: Date.now(),
      ...(asm.unitId ? { unitId: asm.unitId } : {}),
      ...(asm.lectureId !== undefined ? { lectureId: asm.lectureId } : {}),
      ...(asm.type || asm.assessmentType ? { assessmentType: asm.type || asm.assessmentType } : {}),
      ...(this.callbacks?.studioContext ? { studioContext: this.callbacks.studioContext } : {})
    };
    if (immediate) this.draftService.saveDraft(draft);
    else this.draftService.scheduleDebouncedSave(draft, 600);
  }

  restoreComposerFromSnapshot(snapshot?: AssessmentDraft['composerSnapshot']): void {
    if (
      snapshot &&
      (Boolean(snapshot.textAr?.trim()) ||
        Boolean(snapshot.imageUrl) ||
        (snapshot.options || []).some((o) => Boolean((o || '').trim())) ||
        (snapshot.acceptedAnswers || []).some((a) => Boolean((a || '').trim())))
    ) {
      this.editingQuestionId.set(snapshot.editingQuestionId);
      this.newQuestionType.set(snapshot.type || 'MCQ');
      this.newQuestionTextAr.set(snapshot.textAr || '');
      this.newQuestionImageUrl.set(snapshot.imageUrl || null);
      this.newQuestionOptions.set(snapshot.options || ['', '', '', '']);
      this.newQuestionAcceptedAnswers.set(
        snapshot.acceptedAnswers?.length ? [...snapshot.acceptedAnswers] : ['']
      );
      this.newQuestionCorrectIndex.set(snapshot.correctIndex ?? 0);
      this.newQuestionPoints.set(snapshot.points ?? 5);
      this.newQuestionModuleIndex.set(snapshot.moduleIndex ?? 1);
      this.newQuestionYoutubeUrl.set(snapshot.youtubeUrl || '');
      this.newQuestionSolutionType.set(
        snapshot.solutionType === 'POST'
          ? 'POST'
          : (snapshot.youtubeUrl || '').includes('/post/') ||
              (snapshot.youtubeUrl || '').includes('/community')
            ? 'POST'
            : 'VIDEO'
      );
      this.composerOriginalSnapshot.set(
        snapshot.originalSnapshot ? this.cloneComposerDraft(snapshot.originalSnapshot) : null
      );
      this.wasComposerEmptyBeforeLastChange = false;
    } else {
      this.resetQuestionForm();
    }
  }

  autoPersistAssessmentToBackend(asm: AssessmentItem): void {
    if (this.isSaving() || !asm?.id || asm.id === 'new_assessment_draft') return;
    if (!(asm.titleAr || asm.titleEn || '').trim() || !asm.questions?.length) return;

    if (this.autoPersistSub) {
      this.autoPersistSub.unsubscribe();
      this.autoPersistSub = null;
    }

    const payload = this.api.buildUpdatePayload(asm, this.langService.isArabic(), true);
    let syncDone = false;
    const sub = this.api.patchAssessment(asm.id, payload, false).subscribe({
      next: (res) => {
        syncDone = true;
        this.autoPersistSub = null;
        this.draftService.lastSavedTimestamp.set(Date.now());
        if (!this.isDestroyed && Array.isArray(res?.data?.questions)) {
          this.reconcileServerQuestionIds(asm.id, res.data.questions);
        }
        if (this.isDestroyed || !this.hasUnsavedComposerInput()) {
          this.draftService.deleteDraft(asm.id).catch(() => {});
        }
      },
      error: () => {
        syncDone = true;
        this.autoPersistSub = null;
      }
    });
    if (!syncDone && !sub.closed) this.autoPersistSub = sub;
  }

  saveAssessmentEditor(): void {
    if (this.isSaving()) return;
    const asm = this.activeAssessment();
    if (!asm) return;

    if (this.autoPersistSub) {
      this.autoPersistSub.unsubscribe();
      this.autoPersistSub = null;
    }

    if (this.editingQuestionId() || this.hasUnsavedComposerInput()) {
      if (!this.saveQuestion(false)) return;
    }

    const currentAsm = this.activeAssessment();
    if (!currentAsm) return;

    this.isQuestionDrawerOpen.set(false);
    this.isExamOptionsOpen.set(false);
    this.isMathKeyboardOpen.set(false);
    this.mathKeyboardTarget.set(null);
    this.editorErrorMessage.set(null);

    const validation = this.api.validateAssessmentBeforeSave(
      currentAsm,
      this.langService.isArabic()
    );
    if (validation) {
      this.editorErrorMessage.set(validation.error);
      this.editorActiveTab.set(validation.tab);
      this.callbacks?.onToast({ text: validation.error, type: 'error' });
      return;
    }

    let payload: Record<string, any>;
    try {
      payload = this.api.buildUpdatePayload(currentAsm, this.langService.isArabic(), false);
    } catch {
      const msg = this.langService.isArabic()
        ? 'خطأ في معالجة بيانات الامتحان'
        : 'Failed to process assessment data';
      this.editorErrorMessage.set(msg);
      this.callbacks?.onToast({ text: msg, type: 'error' });
      return;
    }

    const wasRegrade = this.autoRegradeWarning();
    this.isSaving.set(true);
    this.api.patchAssessment(currentAsm.id, payload, true).subscribe({
      next: (res) => {
        this.isSaving.set(false);
        this.closingFromExplicitSave = true;
        this.closeEditor();
        this.closingFromExplicitSave = false;
        this.api.invalidateAllCaches();

        const savedItem =
          res?.data && (res.data._id || res.data.id)
            ? this.api.mapDocToAssessmentItem(res.data)
            : currentAsm;

        this.callbacks?.onSavedSuccess(savedItem, wasRegrade);
        this.draftService.deleteDraft(currentAsm.id).catch(() => {});
      },
      error: (err) => {
        this.isSaving.set(false);
        const msg = this.api.extractHttpError(
          err,
          this.langService.isArabic() ? 'تعذر الحفظ. راجع البيانات.' : 'Failed to save. Check data.',
          this.langService.isArabic()
        );
        this.editorErrorMessage.set(msg);
        this.callbacks?.onToast({ text: msg, type: 'error' });
      }
    });
  }

  onMathKeyboardValueChange(val: string): void {
    const target = this.mathKeyboardTarget();
    if (!target || !('tagName' in target)) return;
    const visualVal = stripLatexDelimiters(val);
    if (target.value !== visualVal) {
      const rawPos = target.selectionStart ?? val.length;
      const adjustedPos = Math.min(stripLatexDelimiters(val.slice(0, rawPos)).length, visualVal.length);
      target.value = visualVal;
      target.setSelectionRange(adjustedPos, adjustedPos);
    }
    if (target.tagName.toLowerCase() === 'textarea') {
      this.newQuestionTextAr.set(visualVal);
    } else {
      const optIdx = target.getAttribute('data-opt-index');
      if (optIdx !== null) this.updateOption(Number(optIdx), visualVal);
      const ansIdx = target.getAttribute('data-ans-index');
      if (ansIdx !== null) this.updateAcceptedAnswer(Number(ansIdx), visualVal);
    }
    this.triggerDraftAutoSave(false);
  }

  updateOption(index: number, value: string): void {
    const visualVal = toVisualMath(value);
    this.newQuestionOptions.update((opts) => {
      const copy = opts.length === 4 ? [...opts] : [...opts, '', '', ''].slice(0, 4);
      copy[index] = visualVal;
      return copy;
    });
  }

  updateAcceptedAnswer(idx: number, eventOrVal: Event | string): void {
    const val =
      typeof eventOrVal === 'string'
        ? toVisualMath(eventOrVal)
        : toVisualMath((eventOrVal.target as HTMLInputElement)?.value || '');
    this.newQuestionAcceptedAnswers.update((arr) => {
      const copy = [...arr];
      copy[idx] = val;
      return copy;
    });
  }

  hydrateExtractionSessionForAssessment(asm: AssessmentItem): void {
    if (!asm?.id) return;
    const existingInMemory = this.assessmentFileSessions()[asm.id] || null;
    const syncFileRecord = this.aiExtractionSessionService.getSessionSync(asm.id);
    const localSyncSession =
      existingInMemory ||
      (syncFileRecord &&
      (syncFileRecord.fileName ||
        syncFileRecord.fileBlob ||
        syncFileRecord.fileBytes ||
        syncFileRecord.currentDataUrl ||
        syncFileRecord.remoteFileUrl)
        ? this.aiExtractionSessionService.toCachedFileSession(syncFileRecord)
        : null);

    const mergedSync = this.aiExtractionSessionService.mergeLocalAndRemoteSession(
      localSyncSession,
      asm.extractionSource
    );
    if (mergedSync) {
      this.assessmentFileSessions.update((s) => ({ ...s, [asm.id]: mergedSync }));
    }

    if (!localSyncSession) {
      this.aiExtractionSessionService.getSession(asm.id).then((persisted) => {
        if (
          persisted &&
          (persisted.fileName ||
            persisted.fileBlob ||
            persisted.fileBytes ||
            persisted.currentDataUrl ||
            persisted.remoteFileUrl) &&
          !this.isDestroyed &&
          this.isEditorOpen() &&
          this.activeAssessment()?.id === asm.id
        ) {
          const cached = this.aiExtractionSessionService.toCachedFileSession(persisted);
          const merged = this.aiExtractionSessionService.mergeLocalAndRemoteSession(
            cached,
            this.activeAssessment()?.extractionSource
          );
          if (merged) {
            this.assessmentFileSessions.update((s) => ({ ...s, [asm.id]: merged }));
          }
        }
      });
    }
  }

  private reconcileServerQuestionIds(assessmentId: string, serverQuestions: any[]): void {
    const currentAsm = this.activeAssessment();
    if (currentAsm && currentAsm.id === assessmentId) {
      const currentEditId = this.editingQuestionId();
      const updatedQuestions = currentAsm.questions.map((q, idx) => {
        const matched =
          serverQuestions.find((sq: any) => sq.order === q.order) || serverQuestions[idx];
        if (matched && (matched._id || matched.id)) {
          const newId = (matched._id || matched.id).toString();
          if (currentEditId === q.id && newId !== q.id) this.editingQuestionId.set(newId);
          return { ...q, id: newId };
        }
        return q;
      });
      const refreshed = { ...currentAsm, questions: updatedQuestions };
      this.activeAssessment.set(refreshed);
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
