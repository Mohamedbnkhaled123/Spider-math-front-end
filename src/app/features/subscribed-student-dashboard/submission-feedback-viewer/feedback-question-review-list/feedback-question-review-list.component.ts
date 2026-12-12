import {
  Component,
  ChangeDetectionStrategy,
  inject,
  input,
  output
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { AppIconComponent } from '../../../../shared/components/app-icon/app-icon.component';
import { MathFormulaComponent } from '../../../../shared/components/math-formula/math-formula.component';
import { LangService } from '../../../../core/seo-theme-i18n/lang.service';
import { isYoutubeCommunityPost } from '../../../../core/utils/youtube-url.util';
import { CustomMistakeItem, QuestionReviewItem } from '../submission-feedback-viewer.models';

export interface ISolutionModalRequest {
  readonly url: string;
  readonly title?: string;
}

@Component({
  selector: 'app-feedback-question-review-list',
  standalone: true,
  imports: [CommonModule, AppIconComponent, MathFormulaComponent],
  templateUrl: './feedback-question-review-list.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' }
})
export class FeedbackQuestionReviewListComponent {
  readonly langService = inject(LangService);

  readonly activeReviewTab = input<'ALL_QUESTIONS' | 'MISTAKES_ONLY'>('ALL_QUESTIONS');
  readonly questionsReview = input<ReadonlyArray<QuestionReviewItem>>([]);
  readonly customMistakeCases = input<ReadonlyArray<CustomMistakeItem>>([]);
  readonly unlinkedCustomMistakes = input<ReadonlyArray<CustomMistakeItem>>([]);

  readonly imagePreviewRequested = output<string>();
  readonly solutionRequested = output<ISolutionModalRequest>();

  isYoutubePost(url?: string | null): boolean {
    return isYoutubeCommunityPost(url);
  }

  requestImagePreview(url: string): void {
    this.imagePreviewRequested.emit(url);
  }

  requestSolution(url: string, title?: string): void {
    this.solutionRequested.emit({ url, title });
  }
}
