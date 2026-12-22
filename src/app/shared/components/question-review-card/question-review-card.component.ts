import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
  signal
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { LangService } from '../../../core/seo-theme-i18n/lang.service';
import { AppIconComponent } from '../app-icon/app-icon.component';
import { MathFormulaComponent } from '../math-formula/math-formula.component';
import { IQuestionReviewCardItem, QuestionReviewCardMode } from './question-review-card.models';

export type { IQuestionReviewCardItem, QuestionReviewCardMode } from './question-review-card.models';

@Component({
  selector: 'app-question-review-card',
  standalone: true,
  imports: [CommonModule, AppIconComponent, MathFormulaComponent],
  templateUrl: './question-review-card.component.html',
  styleUrl: './question-review-card.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' }
})
export class QuestionReviewCardComponent {
  readonly langService = inject(LangService);

  readonly item = input.required<IQuestionReviewCardItem>();
  readonly mode = input<QuestionReviewCardMode>('STUDENT');
  readonly isInProgress = input<boolean>(false);
  readonly imageTriggerTestId = input<string>('feedback-review-question-image-trigger');

  readonly imagePreviewRequested = output<string>();

  private readonly manualExpandOverride = signal<boolean | null>(null);

  readonly isEssayType = computed(() => {
    const t = this.item().questionType;
    return t === 'ESSAY' || t === 'ESSAY_PHOTO';
  });

  readonly isEssayWithPhotos = computed(() => {
    return this.isEssayType() && (this.item().studentSolutionImages?.length ?? 0) > 0;
  });

  readonly trimmedModelAnswer = computed(() => {
    const raw = this.item().modelAnswerText;
    return typeof raw === 'string' ? raw.trim() : '';
  });

  readonly isEssayPending = computed(() => {
    const q = this.item();
    if (q.isPendingManualGrading === true) return true;
    return q.pointsEarned === undefined || q.pointsEarned === null;
  });

  readonly isModelAnswerAutoExpanded = computed(() => {
    if (this.mode() === 'TEACHER') return true;
    return this.item().isCorrect === false;
  });

  readonly isModelAnswerExpanded = computed(() => {
    const override = this.manualExpandOverride();
    if (override !== null) return override;
    return this.isModelAnswerAutoExpanded();
  });

  readonly canToggleModelAnswer = computed(() => {
    return !this.isModelAnswerAutoExpanded();
  });

  toggleModelAnswer(): void {
    this.manualExpandOverride.set(!this.isModelAnswerExpanded());
  }

  requestImagePreview(url: string): void {
    if (url) {
      this.imagePreviewRequested.emit(url);
    }
  }

  getOptionLabel(index: number): string {
    return ['a:', 'b:', 'c:', 'd:', 'e:'][index] || `${index + 1}:`;
  }
}
