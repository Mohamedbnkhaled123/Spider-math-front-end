import {
  ChangeDetectionStrategy,
  Component,
  inject,
  input,
  output,
  signal,
  viewChildren
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { AppIconComponent } from '../../../../shared/components/app-icon/app-icon.component';
import { ImageCompressorUploaderComponent } from '../../../../shared/components/image-compressor-uploader/image-compressor-uploader.component';
import { ImageLightboxModalComponent } from '../../../../shared/components/image-lightbox-modal/image-lightbox-modal.component';
import {
  IVisualAtomEditRequest,
  VisualMathEditorComponent
} from '../../../../shared/components/visual-math-editor/visual-math-editor.component';
import { IVisualMathEditorTarget } from '../../../../shared/components/math-virtual-keyboard/math-virtual-keyboard.models';
import { LangService } from '../../../../core/seo-theme-i18n/lang.service';
import { IMathTopicItem } from '../../../../core/services/math-topics.service';

export type AdminQuestionComposerMode = 'create' | 'inline-edit';
export type AdminQuestionDraftType = 'MCQ' | 'INPUT_TEXT' | 'ESSAY';
export type AdminSolutionLinkType = 'VIDEO' | 'POST';

export interface AdminQuestionComposerDraft {
  type: AdminQuestionDraftType;
  textAr: string;
  imageUrl: string | null;
  options: string[];
  correctIndex: number;
  acceptedAnswers: string[];
  youtubeUrl: string;
  solutionType: AdminSolutionLinkType;
  modelAnswerText?: string;
  topicId?: string | null;
  topicKey?: string | null;
  points: number;
  moduleIndex: 1 | 2;
}

@Component({
  selector: 'app-admin-question-composer',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    AppIconComponent,
    VisualMathEditorComponent,
    ImageCompressorUploaderComponent,
    ImageLightboxModalComponent
  ],
  templateUrl: './admin-question-composer.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class AdminQuestionComposerComponent {
  readonly langService = inject(LangService);

  readonly mode = input<AdminQuestionComposerMode>('create');
  readonly draft = input.required<AdminQuestionComposerDraft>();
  readonly questionNumber = input<number | null>(null);
  readonly isMultiModule = input<boolean>(false);
  readonly cachedFilePageNumber = input<number | null>(null);
  readonly showTypeSwitcher = input<boolean>(false);
  readonly radioGroupName = input<string>('correctChoice');
  readonly useExternalLightbox = input<boolean>(false);
  readonly originalSnapshot = input<AdminQuestionComposerDraft | null>(null);
  readonly canUndoToOriginal = input<boolean>(false);
  readonly hideYoutubeSolutionInput = input<boolean>(false);
  readonly hideQuestionImageInput = input<boolean>(false);
  readonly topics = input<ReadonlyArray<IMathTopicItem>>([]);
  readonly isGeneratingSolution = input<boolean>(false);

  readonly draftChange = output<AdminQuestionComposerDraft>();
  readonly saveRequested = output<void>();
  readonly cancelRequested = output<void>();
  readonly undoToOriginalRequested = output<void>();
  readonly generateAiSolutionRequested = output<void>();
  readonly pasted = output<string>();
  readonly mcqKeyChanged = output<void>();
  readonly manualSliceRequested = output<void>();
  readonly changeCachedFileRequested = output<void>();
  readonly editorFocused = output<IVisualMathEditorTarget>();
  readonly keyboardRequested = output<IVisualMathEditorTarget>();
  readonly atomEditRequested = output<IVisualAtomEditRequest>();
  readonly imagePreviewRequested = output<string>();

  readonly localLightboxUrl = signal<string | null>(null);

  readonly visualEditors = viewChildren(VisualMathEditorComponent);
  readonly optionLetters = ['a', 'b', 'c', 'd'];

  updateField<K extends keyof AdminQuestionComposerDraft>(
    key: K,
    value: AdminQuestionComposerDraft[K]
  ): void {
    this.draftChange.emit({
      ...this.draft(),
      [key]: value
    });
  }

  onOptionChange(index: number, value: string): void {
    const nextOptions = [...this.draft().options];
    nextOptions[index] = value;
    this.updateField('options', nextOptions);
  }

  onCorrectIndexChange(index: number): void {
    this.updateField('correctIndex', index);
    this.mcqKeyChanged.emit();
  }

  onAcceptedAnswerChange(index: number, value: string): void {
    const nextAnswers = [...this.draft().acceptedAnswers];
    nextAnswers[index] = value;
    this.updateField('acceptedAnswers', nextAnswers);
  }

  addAcceptedAnswer(): void {
    this.updateField('acceptedAnswers', [...this.draft().acceptedAnswers, '']);
  }

  removeAcceptedAnswer(index: number): void {
    const current = this.draft().acceptedAnswers;
    if (current.length <= 1) return;
    this.updateField(
      'acceptedAnswers',
      current.filter((_, i) => i !== index)
    );
  }

  onPointsChange(raw: number | string): void {
    const parsed = Number(raw);
    const normalized = Number.isFinite(parsed) ? Math.max(1, Math.min(50, parsed)) : 1;
    this.updateField('points', normalized);
  }

  onTopicSelected(topicKey: string): void {
    const cleanKey = (topicKey || '').trim() || null;
    const matched = cleanKey ? this.topics().find((t) => t.key === cleanKey) : null;
    this.draftChange.emit({
      ...this.draft(),
      topicKey: cleanKey,
      topicId: matched?.id || null
    });
  }

  getOptionPrefix(index: number): string {
    const letter = this.optionLetters[index];
    return letter ? `${letter}:` : `${index + 1}:`;
  }

  getOptionPlaceholder(index: number): string {
    const label = this.optionLetters[index] || String(index + 1);
    return this.langService.isArabic() ? `الخيار (${label})` : `Option (${label})`;
  }

  onPreviewAttachedImage(url: string | null | undefined): void {
    if (!url) return;
    if (this.useExternalLightbox()) {
      this.imagePreviewRequested.emit(url);
    } else {
      this.localLightboxUrl.set(url);
    }
  }
}
