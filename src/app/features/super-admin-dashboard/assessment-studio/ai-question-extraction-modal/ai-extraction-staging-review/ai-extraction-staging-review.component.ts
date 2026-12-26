import { ChangeDetectionStrategy, Component, computed, inject, input, output, signal, viewChildren } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { IStagedQuestion } from '@core/models';
import { AppIconComponent } from '../../../../../shared/components/app-icon/app-icon.component';
import { ImageCompressorUploaderComponent } from '../../../../../shared/components/image-compressor-uploader/image-compressor-uploader.component';
import { MathFormulaComponent } from '../../../../../shared/components/math-formula/math-formula.component';
import {
  IVisualAtomEditRequest,
  VisualMathEditorComponent
} from '../../../../../shared/components/visual-math-editor/visual-math-editor.component';
import { IVisualMathEditorTarget } from '../../../../../shared/components/math-virtual-keyboard/math-virtual-keyboard.models';
import { LangService } from '../../../../../core/seo-theme-i18n/lang.service';
import { MathTopicsService } from '../../../../../core/services/math-topics.service';
import { AiExtractionWizardStore } from '../services/ai-extraction-wizard.store';
import {
  formatStagedQuestionNumberLabel,
  isCheckedUnmatchedMcq,
  scrollToStagedQuestionCard
} from '../services/ai-extraction-runner.helper';

@Component({
  selector: 'app-ai-extraction-staging-review',
  standalone: true,
  imports: [CommonModule, FormsModule, AppIconComponent, MathFormulaComponent, VisualMathEditorComponent, ImageCompressorUploaderComponent],
  templateUrl: './ai-extraction-staging-review.component.html',
  styleUrl: './ai-extraction-staging-review.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class AiExtractionStagingReviewComponent {
  readonly langService = inject(LangService);
  readonly store = inject(AiExtractionWizardStore);
  readonly topicsService = inject(MathTopicsService);
  readonly visualEditors = viewChildren(VisualMathEditorComponent);

  readonly isMultiModule = input<boolean>(false);

  readonly toggleAllRequested = output<boolean>();
  readonly toggleQuestionRequested = output<string>();
  readonly setAllModuleRequested = output<1 | 2>();
  readonly setQuestionModuleRequested = output<{ question: IStagedQuestion; moduleIndex: 1 | 2 }>();
  readonly toggleMathKeyboardRequested = output<void>();
  readonly anotherPageRequested = output<void>();
  readonly pointsChanged = output<{ question: IStagedQuestion; value: string }>();
  readonly deleteQuestionRequested = output<string>();
  readonly questionTypeChanged = output<{ question: IStagedQuestion; type: 'MCQ' | 'ESSAY' | 'INPUT_TEXT' }>();
  readonly questionTextChanged = output<{ question: IStagedQuestion; value: string }>();
  readonly optionChanged = output<{ question: IStagedQuestion; index: number; value: string }>();
  readonly correctOptionChanged = output<{ question: IStagedQuestion; index: number }>();
  readonly addAcceptedAnswerRequested = output<IStagedQuestion>();
  readonly removeAcceptedAnswerRequested = output<{ question: IStagedQuestion; index: number }>();
  readonly acceptedAnswerChanged = output<{ question: IStagedQuestion; index: number; value: string }>();
  readonly openManualSlicerRequested = output<IStagedQuestion>();
  readonly openOptionSlicerRequested = output<{ question: IStagedQuestion; index: number }>();
  readonly optionImageChanged = output<void>();
  readonly removeCroppedImageRequested = output<IStagedQuestion>();
  readonly undoToOriginalRequested = output<IStagedQuestion>();
  readonly aiFallbackWarningDismissed = output<IStagedQuestion>();
  readonly imagePreviewRequested = output<string>();
  readonly editorFocused = output<IVisualMathEditorTarget>();
  readonly keyboardRequested = output<IVisualMathEditorTarget>();
  readonly atomEditRequested = output<IVisualAtomEditRequest>();

  readonly optionPrefixes = ['a:', 'b:', 'c:', 'd:'];
  readonly openOptionUploaderKey = signal<string | null>(null);

  readonly unmatchedCheckedMcqs = computed<Array<{ id: string; order: number; label: string }>>(() => {
    const isAr = this.langService.isArabic();
    const list = this.store.stagedQuestions();
    const result: Array<{ id: string; order: number; label: string }> = [];
    for (let i = 0; i < list.length; i++) {
      const q = list[i];
      if (isCheckedUnmatchedMcq(q)) {
        result.push({
          id: q.id,
          order: i + 1,
          label: formatStagedQuestionNumberLabel(i + 1, q.source_question_number, isAr)
        });
      }
    }
    return result;
  });

  isUnmatchedCheckedMcq(q: IStagedQuestion): boolean {
    return isCheckedUnmatchedMcq(q);
  }

  hasActiveAiFallbackWarning(q: IStagedQuestion): boolean {
    return Boolean(q.ai_fallback_solved && !q.ai_fallback_warning_dismissed);
  }

  dismissAiFallbackWarning(q: IStagedQuestion): void {
    this.aiFallbackWarningDismissed.emit(q);
  }

  scrollToStagedQuestion(questionId: string): void {
    scrollToStagedQuestionCard(questionId);
  }

  getStagedOptionImage(q: IStagedQuestion, index: number): string | null {
    return q.option_image_urls?.[index] || q.localOptionCropPreviewUrls?.[index] || null;
  }

  toggleStagedOptionUploader(q: IStagedQuestion, index: number): void {
    const key = `${q.id}:${index}`;
    this.openOptionUploaderKey.update((cur) => (cur === key ? null : key));
  }

  onStagedOptionImageUploaded(q: IStagedQuestion, index: number, url: string | null): void {
    const len = Math.max(4, q.options.length, index + 1);
    const nextUrls = Array.from({ length: len }, (_, i) => q.option_image_urls?.[i] || null);
    nextUrls[index] = url || null;
    q.option_image_urls = nextUrls.some(Boolean) ? nextUrls : undefined;
    if (q.localOptionCropPreviewUrls) {
      q.localOptionCropPreviewUrls[index] = null;
    }
    if (q.localOptionCropBlobs) {
      q.localOptionCropBlobs[index] = null;
    }
    if (url) {
      this.openOptionUploaderKey.set(null);
    }
    this.optionImageChanged.emit();
  }

  isQuestionModified(q: IStagedQuestion): boolean {
    const snap = q.originalSnapshot;
    if (!snap) return false;
    if (q.type !== snap.type) return true;
    if ((q.question_text || '') !== (snap.question_text || '')) return true;
    if ((q.points ?? 1) !== (snap.points ?? 1)) return true;
    if ((q.moduleIndex === 2 ? 2 : 1) !== (snap.moduleIndex === 2 ? 2 : 1)) return true;
    if (Boolean(q.has_geometry_diagram) !== Boolean(snap.has_geometry_diagram)) return true;
    if ((q.localCropPreviewUrl || null) !== (snap.localCropPreviewUrl || null)) return true;
    if ((q.question_image_url || null) !== (snap.question_image_url || null)) return true;

    if ((q.correct_option_index ?? 0) !== (snap.correct_option_index ?? 0)) return true;
    const curOpts = Array.isArray(q.options) ? q.options : [];
    const snapOpts = Array.isArray(snap.options) ? snap.options : [];
    if (curOpts.length !== snapOpts.length) return true;
    for (let i = 0; i < curOpts.length; i++) {
      if ((curOpts[i] || '') !== (snapOpts[i] || '')) return true;
    }
    const curOptUrls = q.option_image_urls || [];
    const curOptPrevs = q.localOptionCropPreviewUrls || [];
    const snapOptUrls = snap.option_image_urls || [];
    const snapOptPrevs = snap.localOptionCropPreviewUrls || [];
    const maxOptImgLen = Math.max(curOptUrls.length, curOptPrevs.length, snapOptUrls.length, snapOptPrevs.length);
    for (let i = 0; i < maxOptImgLen; i++) {
      if ((curOptUrls[i] || curOptPrevs[i] || null) !== (snapOptUrls[i] || snapOptPrevs[i] || null)) {
        return true;
      }
    }

    if (q.type === 'INPUT_TEXT' || snap.type === 'INPUT_TEXT') {
      const curAccepted = q.acceptedAnswers || q.accepted_answers || [];
      const snapAccepted = snap.acceptedAnswers || [];
      if (curAccepted.length !== snapAccepted.length) return true;
      for (let i = 0; i < curAccepted.length; i++) {
        if ((curAccepted[i] || '') !== (snapAccepted[i] || '')) return true;
      }
    }

    return false;
  }

  getModeLabel(): string {
    const mode = this.store.extractionMode();
    if (this.langService.isArabic()) {
      if (mode === 'SMART_HYBRID') return 'النمط الهجين';
      if (mode === 'TEXT_LATEX_ONLY') return 'نصوص ومعادلات';
      if (mode === 'MANUAL_CROP') return 'القص اليدوي';
      return 'قص كامل';
    }
    if (mode === 'SMART_HYBRID') return 'Smart Hybrid';
    if (mode === 'TEXT_LATEX_ONLY') return 'Text & Formulas';
    if (mode === 'MANUAL_CROP') return 'Manual Crop';
    return 'Full Image';
  }

  onStagedTopicChanged(q: IStagedQuestion, topicKey: string): void {
    const cleanKey = (topicKey || '').trim() || null;
    const matched = cleanKey ? this.topicsService.topics().find((t) => t.key === cleanKey) : null;
    q.topicKey = cleanKey;
    q.topicId = matched?.id || null;
  }

  onStagedModelAnswerChanged(q: IStagedQuestion, text: string): void {
    q.model_answer_text = text;
  }
}
