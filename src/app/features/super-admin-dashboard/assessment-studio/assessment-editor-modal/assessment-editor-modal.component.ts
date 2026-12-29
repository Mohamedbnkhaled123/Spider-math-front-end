import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  input,
  signal,
  viewChild,
  viewChildren
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { AcademicTermCode, CurriculumCode, IAdminAssessmentQuestion } from '@core/models';
import { curriculumHasTerms } from '../../../../core/constants/curriculum-tree.constant';
import { LangService } from '../../../../core/seo-theme-i18n/lang.service';
import { MathTopicsService } from '../../../../core/services/math-topics.service';
import { ViewTransitionService } from '../../../../core/services/view-transition.service';
import { AppIconComponent } from '../../../../shared/components/app-icon/app-icon.component';
import { MathFormulaComponent } from '../../../../shared/components/math-formula/math-formula.component';
import { MathVirtualKeyboardComponent } from '../../../../shared/components/math-virtual-keyboard/math-virtual-keyboard.component';
import { IVisualMathEditorTarget } from '../../../../shared/components/math-virtual-keyboard/math-virtual-keyboard.models';
import {
  IVisualAtomEditRequest,
  VisualMathEditorComponent
} from '../../../../shared/components/visual-math-editor/visual-math-editor.component';
import { ManualImageSlicerModalComponent } from '../../../../shared/components/manual-image-slicer-modal/manual-image-slicer-modal.component';
import { ImageLightboxModalComponent } from '../../../../shared/components/image-lightbox-modal/image-lightbox-modal.component';
import {
  buildSpiderMathClipboardHtml,
  formatQuestionAndOptionsForExternalCopy,
  formatQuestionAndOptionsRawPayload,
  serializeSelectionRangeWithMathTokens,
  writeRichClipboardPayload
} from '../../../../shared/utils/question-copy.util';
import {
  AdminCurriculumCatalogService,
  AdminGulfCountryCode,
  AdminIntlDivisionCode
} from '../../shared/admin-curriculum-catalog.service';
import { AdminConfirmDialogComponent } from '../../shared/admin-confirm-dialog/admin-confirm-dialog.component';
import { AdminQuestionComposerComponent } from '../../shared/admin-question-composer/admin-question-composer.component';
import { AssessmentLectureOption } from '../assessment-studio.models';
import { AssessmentEditorStore } from '../services/assessment-editor.store';
import { AssessmentSettingsFormComponent } from '../assessment-settings-form/assessment-settings-form.component';
import { AiQuestionExtractionModalComponent } from '../ai-question-extraction-modal/ai-question-extraction-modal.component';
import { AssessmentQuestionsListComponent } from './assessment-questions-list/assessment-questions-list.component';
import { AssessmentAnswerKeyModalComponent } from './assessment-answer-key-modal/assessment-answer-key-modal.component';
import { IAppliedAnswerKeyUpdate } from './assessment-answer-key-modal/assessment-answer-key-modal.models';

@Component({
  selector: 'app-assessment-editor-modal',
  standalone: true,
  imports: [
    CommonModule,
    AppIconComponent,
    MathFormulaComponent,
    MathVirtualKeyboardComponent,
    ManualImageSlicerModalComponent,
    ImageLightboxModalComponent,
    AdminConfirmDialogComponent,
    AdminQuestionComposerComponent,
    AssessmentSettingsFormComponent,
    AiQuestionExtractionModalComponent,
    AssessmentQuestionsListComponent,
    AssessmentAnswerKeyModalComponent
  ],
  templateUrl: './assessment-editor-modal.component.html',
  styleUrl: './assessment-editor-modal.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class AssessmentEditorModalComponent {
  readonly langService = inject(LangService);
  readonly store = inject(AssessmentEditorStore);
  readonly topicsService = inject(MathTopicsService);
  readonly catalog = inject(AdminCurriculumCatalogService);
  private readonly viewTransition = inject(ViewTransitionService);
  private readonly destroyRef = inject(DestroyRef);

  readonly showScopeSelectors = input<boolean>(true);
  readonly showPlacementToggle = input<boolean>(true);
  readonly placementConflictTitle = input<string | null>(null);
  readonly showXpReward = input<boolean>(false);
  readonly availableLectures = input<AssessmentLectureOption[]>([]);
  readonly testIdVariant = input<'assessment' | 'curriculum'>('assessment');

  readonly mathKeyboardRef = viewChild(MathVirtualKeyboardComponent);
  readonly questionsListRef = viewChild(AssessmentQuestionsListComponent);
  readonly questionComposers = viewChildren(AdminQuestionComposerComponent);
  readonly visualEditors = computed<readonly VisualMathEditorComponent[]>(() => [
    ...this.questionComposers().flatMap((composer) => [...composer.visualEditors()]),
    ...(this.questionsListRef()?.visualEditors() ?? [])
  ]);

  readonly lightboxImageUrl = signal<string | null>(null);
  readonly copiedQuestionId = signal<string | null>(null);
  readonly isUndoOriginalConfirmOpen = signal<boolean>(false);
  readonly isGeneratingAiSolution = signal<boolean>(false);
  readonly isAnswerKeyModalOpen = signal<boolean>(false);
  private copiedResetTimer: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    this.destroyRef.onDestroy(() => {
      if (this.copiedResetTimer !== null) {
        clearTimeout(this.copiedResetTimer);
        this.copiedResetTimer = null;
      }
    });
  }

  readonly editingQuestionOrder = computed<number | null>(() => {
    const editId = this.store.editingQuestionId();
    const questions = this.store.activeAssessment()?.questions || [];
    if (!editId) return null;
    const idx = questions.findIndex((q) => q.id === editId);
    if (idx === -1) return null;
    return questions[idx].order || idx + 1;
  });

  readonly liveTotalPoints = computed<number>(() => {
    const asm = this.store.activeAssessment();
    if (!asm) return 0;
    const questions = asm.questions || [];
    const editingId = this.store.editingQuestionId();
    const draftPoints = Math.max(0, Number(this.store.newQuestionPoints()) || 0);
    return questions.reduce((sum, q) => {
      if (editingId && q.id === editingId) {
        return sum + draftPoints;
      }
      return sum + (Number(q.points) || 0);
    }, 0);
  });

  get cardIdPrefix(): string {
    return this.testIdVariant() === 'curriculum' ? 'curriculum-question-' : 'question-card-';
  }

  get inlineEditorTestId(): string {
    return this.testIdVariant() === 'curriculum'
      ? 'curriculum-inline-question-editor'
      : 'inline-question-editor';
  }

  get topEditingBannerTestId(): string {
    return this.testIdVariant() === 'curriculum'
      ? 'curriculum-editing-in-place-banner'
      : 'editing-in-place-top-banner';
  }

  hasTerms(curr: CurriculumCode): boolean {
    return curriculumHasTerms(curr);
  }

  onAssessmentTypeChange(nextType: 'QUIZ' | 'HOMEWORK' | 'COMPREHENSIVE_EXAM'): void {
    const asm = this.store.activeAssessment();
    if (!asm || asm.assessmentType === nextType) return;
    this.store.activeAssessment.set({
      ...asm,
      assessmentType: nextType,
      type: nextType,
      isFree: nextType === 'HOMEWORK' ? false : asm.isFree,
      requiresTeacherReview: nextType === 'HOMEWORK' ? true : asm.requiresTeacherReview
    });
    this.store.triggerDraftAutoSave(true);
  }

  onCurriculumChange(curr: CurriculumCode): void {
    const asm = this.store.activeAssessment();
    if (!asm || asm.submissionsCount > 0) return;
    const opts = this.catalog.resolveGradesForCurriculum(
      curr,
      this.store.editorGulfCountry(),
      this.store.editorIntlDivision()
    );
    const active = this.catalog.activeGrades();
    const firstGrade = opts.find((g) => active.includes(g.code))?.code || opts[0]?.code || '';
    this.store.activeAssessment.set({
      ...asm,
      curriculum: curr,
      gradeLevel: firstGrade,
      unitId: null,
      lectureId: null,
      unitTitle: null,
      lectureTitle: null
    });
    this.store.triggerDraftAutoSave(true);
  }

  onGulfCountryChange(code: AdminGulfCountryCode): void {
    const asm = this.store.activeAssessment();
    if (!asm || asm.submissionsCount > 0) return;
    this.store.editorGulfCountry.set(code);
    const opts = this.catalog.resolveGradesForCurriculum('GULF', code, this.store.editorIntlDivision());
    if (!opts.some((g) => g.code === asm.gradeLevel)) {
      const active = this.catalog.activeGrades();
      this.onGradeChange(opts.find((g) => active.includes(g.code))?.code || opts[0]?.code || '');
    }
  }

  onIntlDivisionChange(code: AdminIntlDivisionCode): void {
    const asm = this.store.activeAssessment();
    if (!asm || asm.submissionsCount > 0) return;
    this.store.editorIntlDivision.set(code);
    const opts = this.catalog.resolveGradesForCurriculum('INTERNATIONAL', this.store.editorGulfCountry(), code);
    const active = this.catalog.activeGrades();
    this.onGradeChange(opts.find((g) => active.includes(g.code))?.code || opts[0]?.code || '');
  }

  onGradeChange(grade: string): void {
    const asm = this.store.activeAssessment();
    if (!asm || asm.submissionsCount > 0) return;
    this.store.activeAssessment.set({
      ...asm,
      gradeLevel: grade,
      unitId: null,
      lectureId: null,
      unitTitle: null,
      lectureTitle: null
    });
    this.store.triggerDraftAutoSave(true);
  }

  onTermChange(term: AcademicTermCode): void {
    const asm = this.store.activeAssessment();
    if (!asm) return;
    this.store.activeAssessment.set({
      ...asm,
      term,
      unitId: null,
      lectureId: null,
      unitTitle: null,
      lectureTitle: null
    });
    this.store.triggerDraftAutoSave(true);
  }

  toggleMathKeyboard(fallbackTarget?: HTMLInputElement | HTMLTextAreaElement | IVisualMathEditorTarget): void {
    if (this.store.isMathKeyboardOpen()) {
      this.store.isMathKeyboardOpen.set(false);
      return;
    }
    const currentTarget = this.store.mathKeyboardTarget();
    const isTargetStale =
      !currentTarget ||
      (currentTarget instanceof VisualMathEditorComponent &&
        !this.visualEditors().includes(currentTarget)) ||
      (typeof HTMLElement !== 'undefined' &&
        currentTarget instanceof HTMLElement &&
        !currentTarget.isConnected);
    if (isTargetStale) {
      if (fallbackTarget) {
        this.store.mathKeyboardTarget.set(fallbackTarget);
      } else {
        const firstVisual = this.visualEditors()?.[0];
        if (firstVisual) {
          this.store.mathKeyboardTarget.set(firstVisual);
        } else if (typeof document !== 'undefined') {
          const firstField = document.querySelector<HTMLTextAreaElement | HTMLInputElement>(
            '.question-input-wrapper textarea, .question-input-wrapper input'
          );
          if (firstField) this.store.mathKeyboardTarget.set(firstField);
        }
      }
    }
    this.store.isMathKeyboardOpen.set(true);
  }

  openMathKeyboard(target: HTMLInputElement | HTMLTextAreaElement | IVisualMathEditorTarget): void {
    this.store.mathKeyboardTarget.set(target);
    this.store.isMathKeyboardOpen.set(true);
  }

  onVisualAtomEditRequest(req: IVisualAtomEditRequest): void {
    this.store.mathKeyboardTarget.set(req.editor);
    this.store.isMathKeyboardOpen.set(true);
    this.mathKeyboardRef()?.openVisualAtomEditor(req.editor, req.atomId, req.latex);
  }

  editQuestion(q: IAdminAssessmentQuestion): void {
    this.viewTransition.run(() => this.store.editQuestion(q, this.cardIdPrefix));
  }

  cancelQuestionEdit(): void {
    this.viewTransition.run(() => this.store.cancelQuestionEdit(this.cardIdPrefix));
  }

  promptUndoComposerToOriginal(): void {
    if (!this.store.isComposerDirtyFromOriginal()) return;
    this.isUndoOriginalConfirmOpen.set(true);
  }

  confirmUndoComposerToOriginal(): void {
    this.isUndoOriginalConfirmOpen.set(false);
    this.store.undoComposerToOriginal();
  }

  cancelUndoComposerToOriginal(): void {
    this.isUndoOriginalConfirmOpen.set(false);
  }

  saveQuestion(): void {
    this.store.saveQuestion(true, this.cardIdPrefix);
  }

  generateAiStepByStepSolution(): void {
    const draft = this.store.composerDraft();
    const asm = this.store.activeAssessment();
    const trimmedText = draft.textAr.trim();
    const rawImageUrl = (draft.imageUrl || '').trim();
    if ((!trimmedText && !rawImageUrl) || this.isGeneratingAiSolution()) return;

    let questionImageUrl: string | undefined;
    let questionImageBase64: string | undefined;
    let questionImageMimeType: 'image/webp' | 'image/jpeg' | 'image/png' | undefined;
    if (rawImageUrl.startsWith('data:image/')) {
      questionImageBase64 = rawImageUrl;
      const mimeMatch = /^data:(image\/(?:webp|jpeg|png));base64,/i.exec(rawImageUrl);
      questionImageMimeType = mimeMatch
        ? (mimeMatch[1].toLowerCase() as 'image/webp' | 'image/jpeg' | 'image/png')
        : 'image/webp';
    } else if (rawImageUrl.startsWith('https://')) {
      questionImageUrl = rawImageUrl;
    }

    const sanitizedOptionImageUrls =
      draft.type === 'MCQ' && Array.isArray(draft.optionImageUrls)
        ? draft.optionImageUrls.map((u) => {
            const clean = (u || '').trim();
            return clean.startsWith('https://') ? clean : null;
          })
        : undefined;
    const optionImageUrls = sanitizedOptionImageUrls?.some(Boolean)
      ? sanitizedOptionImageUrls
      : undefined;

    this.isGeneratingAiSolution.set(true);
    this.store.api
      .generateAiStepByStepSolution({
        questionText: trimmedText,
        questionType: draft.type,
        options: draft.type === 'MCQ' ? draft.options : [],
        correctOptionIndex: draft.type === 'MCQ' ? draft.correctIndex : undefined,
        acceptedAnswers: draft.type === 'INPUT_TEXT' ? draft.acceptedAnswers : undefined,
        ...(questionImageUrl ? { questionImageUrl } : {}),
        ...(questionImageBase64 ? { questionImageBase64, questionImageMimeType } : {}),
        ...(optionImageUrls ? { optionImageUrls } : {}),
        curriculum: asm?.curriculum,
        gradeLevel: asm?.gradeLevel
      })
      .subscribe({
        next: (res) => {
          this.isGeneratingAiSolution.set(false);
          const text = (res?.data?.model_answer_text || '').trim();
          if (text) {
            this.store.applyComposerDraft({ ...this.store.composerDraft(), modelAnswerText: text });
          }
        },
        error: () => {
          this.isGeneratingAiSolution.set(false);
          this.store.editorErrorMessage.set(
            this.langService.isArabic()
              ? 'تعذر توليد الحل بالذكاء الاصطناعي حالياً، يمكنك كتابته يدوياً أو المحاولة مرة أخرى.'
              : 'Could not generate AI solution right now. You can edit manually or retry.'
          );
        }
      });
  }

  scrollToQuestion(index: number): void {
    this.store.isQuestionDrawerOpen.set(false);
    const questions = this.store.activeAssessment()?.questions || [];
    if (index >= 0 && index < questions.length) {
      const q = questions[index];
      this.store.scrollElementIntoView(`${this.cardIdPrefix}${q.id || index}`, 'center');
    }
  }

  scrollToComposer(): void {
    const targetId =
      this.testIdVariant() === 'curriculum' && !this.store.editingQuestionId()
        ? 'curriculumQuestionComposer'
        : 'questionComposerSection';
    this.store.scrollElementIntoView(targetId, 'start');
  }

  openImageLightbox(url: string | null | undefined): void {
    if (!url) return;
    this.lightboxImageUrl.set(url);
  }

  closeImageLightbox(): void {
    this.lightboxImageUrl.set(null);
  }

  applyMatchedAnswerKey(updates: readonly IAppliedAnswerKeyUpdate[]): void {
    if (!updates.length) return;
    const byId = new Map(updates.map((u) => [u.questionId, u]));
    this.store.activeAssessment.update((asm) => {
      if (!asm) return asm;
      return {
        ...asm,
        questions: asm.questions.map((q) => {
          const patch = byId.get(q.id);
          if (!patch) return q;
          return {
            ...q,
            ...(patch.correctOptionIndex !== undefined
              ? { correctOptionIndex: patch.correctOptionIndex }
              : {}),
            ...(patch.acceptedAnswers !== undefined
              ? { acceptedAnswers: patch.acceptedAnswers }
              : {}),
            ...(patch.explanationAr !== undefined
              ? { explanationAr: patch.explanationAr }
              : {})
          };
        })
      };
    });
    this.store.triggerDraftAutoSave(true);

    const storeWithCallbacks = this.store as unknown as {
      callbacks?: {
        onToast?: (toast: { text: string; type: 'success' | 'warning' | 'error' }) => void;
      } | null;
    };
    storeWithCallbacks.callbacks?.onToast?.({
      text: this.langService.isArabic()
        ? `تم تطبيق نموذج الإجابة على ${updates.length} سؤال — لا تنسي حفظ التعديلات`
        : `Applied answer key to ${updates.length} question(s) — remember to save`,
      type: 'success'
    });
  }

  async copyQuestionAndOptions(q: IAdminAssessmentQuestion): Promise<void> {
    const plainText = formatQuestionAndOptionsForExternalCopy(q);
    const rawPayload = formatQuestionAndOptionsRawPayload(q);
    const htmlText = buildSpiderMathClipboardHtml(plainText, rawPayload);

    const copied = await writeRichClipboardPayload(plainText, htmlText);
    if (!copied) return;

    this.copiedQuestionId.set(q.id);
    if (this.copiedResetTimer !== null) {
      clearTimeout(this.copiedResetTimer);
    }
    this.copiedResetTimer = setTimeout(() => {
      this.copiedQuestionId.set(null);
      this.copiedResetTimer = null;
    }, 1500);

    const storeWithCallbacks = this.store as unknown as {
      callbacks?: {
        onToast?: (toast: { text: string; type: 'success' | 'warning' | 'error' }) => void;
      } | null;
    };
    storeWithCallbacks.callbacks?.onToast?.({
      text: this.langService.isArabic()
        ? 'تم نسخ السؤال والخيارات'
        : 'Question and options copied',
      type: 'success'
    });
  }

  onSavedCardCopy(event: ClipboardEvent): void {
    if (event.defaultPrevented || typeof window === 'undefined') return;
    const target = event.target as HTMLElement | null;
    if (target?.closest('input, textarea, .vme-surface')) return;

    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0 || sel.isCollapsed) return;

    const result = serializeSelectionRangeWithMathTokens(sel.getRangeAt(0));
    if (!result || !result.hasMathTokens) return;

    event.preventDefault();
    event.clipboardData?.setData('text/plain', result.plainText);
    event.clipboardData?.setData(
      'text/html',
      buildSpiderMathClipboardHtml(result.plainText, result.rawText)
    );
  }
}
