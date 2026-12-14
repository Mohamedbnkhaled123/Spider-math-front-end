import {
  Component,
  ChangeDetectionStrategy,
  computed,
  input,
  output,
  inject,
  signal
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { AppIconComponent } from '../app-icon/app-icon.component';
import { MathFormulaComponent } from '../math-formula/math-formula.component';
import { ImageCompressorUploaderComponent } from '../image-compressor-uploader/image-compressor-uploader.component';
import { ImageLightboxModalComponent } from '../image-lightbox-modal/image-lightbox-modal.component';
import { ProgressiveBlurImgDirective } from '../../directives/progressive-blur-img.directive';
import { LangService } from '../../../core/seo-theme-i18n/lang.service';

export type ExamQuestionCardType = 'MCQ' | 'INPUT_TEXT' | 'ESSAY' | 'ESSAY_PHOTO';

export interface IExamQuestionOption {
  readonly optionIndex: number;
  readonly text: string;
}

@Component({
  selector: 'app-exam-question-card',
  standalone: true,
  imports: [
    CommonModule,
    AppIconComponent,
    MathFormulaComponent,
    ImageCompressorUploaderComponent,
    ImageLightboxModalComponent,
    ProgressiveBlurImgDirective
  ],
  templateUrl: './exam-question-card.component.html',
  styles: [`
    .question-container {
      animation: questionSlideIn 0.18s cubic-bezier(0.22, 1, 0.36, 1) both;
    }

    @keyframes questionSlideIn {
      from {
        opacity: 0;
        transform: translateY(10px);
      }
      to {
        opacity: 1;
        transform: none;
      }
    }

    .mcq-option-card {
      transition: transform 0.12s cubic-bezier(0.2, 0.9, 0.3, 1),
                  background-color 0.15s ease,
                  border-color 0.15s ease;
    }

    .mcq-option-card:active {
      transform: scale(0.985);
    }
  `],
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

  readonly optionSelected = output<number>();
  readonly optionCleared = output<void>();
  readonly textAnswerChanged = output<string>();
  readonly photosUploaded = output<string[]>();
  readonly photoRemoved = output<string>();

  readonly enlargedImageUrl = signal<string | null>(null);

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

  onSelectOption(optionIndex: number): void {
    this.optionSelected.emit(optionIndex);
  }

  onClearOption(): void {
    this.optionCleared.emit();
  }

  onTextInput(event: Event): void {
    const value = (event.target as HTMLInputElement)?.value ?? '';
    this.textAnswerChanged.emit(value);
  }

  onPhotosUploaded(urls: string[]): void {
    this.photosUploaded.emit(urls);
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
