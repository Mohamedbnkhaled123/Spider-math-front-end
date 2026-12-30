import {
  Component,
  ChangeDetectionStrategy,
  ElementRef,
  computed,
  effect,
  input,
  output,
  inject,
  signal,
  viewChild
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { AppIconComponent } from '../app-icon/app-icon.component';
import { MathFormulaComponent } from '../math-formula/math-formula.component';
import { resolveMathTextDirection } from '../math-formula/math-formula.models';
import { QuestionStemHighlighterComponent } from './question-stem-highlighter/question-stem-highlighter.component';
import { ImageCompressorUploaderComponent } from '../image-compressor-uploader/image-compressor-uploader.component';
import { UploadedHomeworkImage } from '../image-compressor-uploader/image-compressor-uploader.models';
import { ImageLightboxModalComponent } from '../image-lightbox-modal/image-lightbox-modal.component';
import { ProgressiveBlurImgDirective } from '../../directives/progressive-blur-img.directive';
import { LangService } from '../../../core/seo-theme-i18n/lang.service';
import {
  clearHighlightsForQuestion,
  readExamStudyToolsState,
  setHighlightedTokensForQuestion,
  toggleCrossedOutOption,
  uncrossOption
} from '../../utils/exam-study-tools.util';

export type ExamQuestionCardType = 'MCQ' | 'INPUT_TEXT' | 'ESSAY' | 'ESSAY_PHOTO';

import type { IExamQuestionOption } from './exam-question-card.models';
export type { IExamQuestionOption } from './exam-question-card.models';

@Component({
  selector: 'app-exam-question-card',
  standalone: true,
  imports: [
    CommonModule,
    AppIconComponent,
    MathFormulaComponent,
    QuestionStemHighlighterComponent,
    ImageCompressorUploaderComponent,
    ImageLightboxModalComponent,
    ProgressiveBlurImgDirective
  ],
  templateUrl: './exam-question-card.component.html',
  styleUrl: './exam-question-card.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class ExamQuestionCardComponent {
  readonly langService = inject(LangService);

  readonly questionId = input.required<string>();
  readonly questionIndex = input<number>(0);
  readonly totalQuestions = input<number>(1);
  readonly questionType = input<ExamQuestionCardType>('MCQ');
  readonly questionText = input<string>('');
  readonly questionImageUrl = input<string | null>(null);
  readonly points = input<number>(1);
  readonly options = input<ReadonlyArray<IExamQuestionOption>>([]);
  readonly selectedOptionIndex = input<number | null | undefined>(undefined);
  readonly textAnswer = input<string>('');
  readonly uploadedImageUrls = input<ReadonlyArray<string>>([]);
  readonly requiresDesmos = input<boolean>(false);
  readonly moduleLabel = input<string | null>(null);
  readonly answeredCount = input<number | null>(null);
  readonly allowSupplementaryMcqPhoto = input<boolean>(false);
  readonly allowEssayTextNote = input<boolean>(false);
  readonly uploadSignatureUrl = input<string | null>(null);
  readonly warningMessage = input<string | null>(null);
  readonly maxEssayPhotos = input<number>(2);
  readonly testIdPrefix = input<string>('exam');
  readonly attemptToolsKey = input<string | null>(null);
  readonly enableStudyTools = input<boolean>(true);

  readonly optionSelected = output<number>();
  readonly optionCleared = output<void>();
  readonly textAnswerChanged = output<string>();
  readonly photosUploaded = output<UploadedHomeworkImage[]>();
  readonly photoRemoved = output<string>();

  readonly enlargedImageUrl = signal<string | null>(null);
  readonly isQuestionImageLoaded = signal<boolean>(false);
  readonly isQuestionImageError = signal<boolean>(false);
  readonly questionImgEl = viewChild<ElementRef<HTMLImageElement>>('questionImgEl');
  readonly crossedOutIndices = signal<number[]>([]);
  readonly highlightedTokenIndices = signal<number[]>([]);

  readonly resolvedToolsKey = computed<string>(() => {
    const key = (this.attemptToolsKey() || '').trim();
    return key || `ephemeral_${this.testIdPrefix()}`;
  });

  readonly textAnswerDir = computed<'rtl' | 'ltr'>(() =>
    resolveMathTextDirection(this.textAnswer(), 'auto')
  );

  constructor() {
    effect(() => {
      const qId = this.questionId();
      const toolsKey = this.resolvedToolsKey();
      const state = readExamStudyToolsState(toolsKey);
      this.crossedOutIndices.set(state.crossedOutOptions[qId] ?? []);
      this.highlightedTokenIndices.set(state.highlightedTokens[qId] ?? []);
    });

    effect(() => {
      const url = this.questionImageUrl();
      this.isQuestionImageLoaded.set(false);
      this.isQuestionImageError.set(false);
      if (!url) return;
      queueMicrotask(() => {
        const el = this.questionImgEl()?.nativeElement;
        if (el && el.complete && el.naturalWidth > 0) {
          this.isQuestionImageLoaded.set(true);
        }
      });
    });
  }

  onQuestionImageLoad(): void {
    this.isQuestionImageLoaded.set(true);
    this.isQuestionImageError.set(false);
  }

  onQuestionImageError(): void {
    this.isQuestionImageLoaded.set(false);
    this.isQuestionImageError.set(true);
  }

  readonly normalizedType = computed<'MCQ' | 'INPUT_TEXT' | 'ESSAY'>(() => {
    const raw = this.questionType();
    if (raw === 'INPUT_TEXT') return 'INPUT_TEXT';
    if (raw === 'ESSAY' || raw === 'ESSAY_PHOTO' || this.options().length === 0) return 'ESSAY';
    return 'MCQ';
  });

  getOptionBadgeLabel(index: number): string {
    return ['a', 'b', 'c', 'd'][index] || String(index + 1);
  }

  isOptionSelected(optionIndex: number): boolean {
    return this.selectedOptionIndex() === optionIndex;
  }

  isOptionCrossedOut(optionIndex: number): boolean {
    return this.crossedOutIndices().includes(optionIndex);
  }

  onToggleCrossOut(optionIndex: number, event: Event): void {
    event.stopPropagation();
    if (!this.enableStudyTools()) return;
    const next = toggleCrossedOutOption(this.resolvedToolsKey(), this.questionId(), optionIndex);
    this.crossedOutIndices.set(next);
    if (next.includes(optionIndex) && this.isOptionSelected(optionIndex)) {
      this.optionCleared.emit();
    }
  }

  onHighlightsChanged(indices: number[]): void {
    const next = setHighlightedTokensForQuestion(
      this.resolvedToolsKey(),
      this.questionId(),
      indices
    );
    this.highlightedTokenIndices.set(next);
  }

  onHighlightsCleared(): void {
    clearHighlightsForQuestion(this.resolvedToolsKey(), this.questionId());
    this.highlightedTokenIndices.set([]);
  }

  onSelectOption(optionIndex: number): void {
    if (this.isOptionCrossedOut(optionIndex)) {
      const next = uncrossOption(this.resolvedToolsKey(), this.questionId(), optionIndex);
      this.crossedOutIndices.set(next);
    }
    this.optionSelected.emit(optionIndex);
  }

  onClearOption(): void {
    this.optionCleared.emit();
  }

  onTextInput(event: Event): void {
    const value = (event.target as HTMLInputElement)?.value ?? '';
    this.textAnswerChanged.emit(value);
  }

  onPhotosUploaded(items: UploadedHomeworkImage[]): void {
    this.photosUploaded.emit(items);
  }

  onRemovePhoto(url: string): void {
    this.photoRemoved.emit(url);
  }

  openImageLightbox(url: string): void {
    this.enlargedImageUrl.set(url);
  }

  closeImageLightbox(): void {
    this.enlargedImageUrl.set(null);
  }
}
