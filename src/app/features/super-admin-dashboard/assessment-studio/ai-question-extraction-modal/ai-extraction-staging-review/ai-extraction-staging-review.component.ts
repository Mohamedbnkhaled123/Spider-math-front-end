import { ChangeDetectionStrategy, Component, inject, input, output, viewChildren } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { IStagedQuestion } from '@core/models';
import { AppIconComponent } from '../../../../../shared/components/app-icon/app-icon.component';
import {
  IVisualAtomEditRequest,
  VisualMathEditorComponent
} from '../../../../../shared/components/visual-math-editor/visual-math-editor.component';
import { IVisualMathEditorTarget } from '../../../../../shared/components/math-virtual-keyboard/math-virtual-keyboard.models';
import { LangService } from '../../../../../core/seo-theme-i18n/lang.service';
import { MathTopicsService } from '../../../../../core/services/math-topics.service';
import { AiExtractionWizardStore } from '../services/ai-extraction-wizard.store';

@Component({
  selector: 'app-ai-extraction-staging-review',
  standalone: true,
  imports: [CommonModule, FormsModule, AppIconComponent, VisualMathEditorComponent],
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
  readonly removeCroppedImageRequested = output<IStagedQuestion>();
  readonly undoToOriginalRequested = output<IStagedQuestion>();
  readonly imagePreviewRequested = output<string>();
  readonly editorFocused = output<IVisualMathEditorTarget>();
  readonly keyboardRequested = output<IVisualMathEditorTarget>();
  readonly atomEditRequested = output<IVisualAtomEditRequest>();

  readonly optionPrefixes = ['a:', 'b:', 'c:', 'd:'];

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
