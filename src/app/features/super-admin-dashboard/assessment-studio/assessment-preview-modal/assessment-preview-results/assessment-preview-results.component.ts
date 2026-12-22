import {
  ChangeDetectionStrategy,
  Component,
  inject,
  input,
  output
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { IAdminAssessmentQuestion } from '@core/models';
import { AppIconComponent } from '../../../../../shared/components/app-icon/app-icon.component';
import { MathFormulaComponent } from '../../../../../shared/components/math-formula/math-formula.component';
import { LangService } from '../../../../../core/seo-theme-i18n/lang.service';
import { extractYoutubeVideoId } from '../../../../../core/utils/youtube-url.util';
import {
  PreviewScoringSummary,
  getAcceptedAnswersForQuestion,
  isEssayQuestion,
  isInputTextQuestion,
  isMcqQuestion,
  isTextAnswerMatch
} from '../assessment-preview-modal.models';

@Component({
  selector: 'app-assessment-preview-results',
  standalone: true,
  imports: [CommonModule, AppIconComponent, MathFormulaComponent],
  templateUrl: './assessment-preview-results.component.html',
  styleUrl: './assessment-preview-results.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class AssessmentPreviewResultsComponent {
  readonly langService = inject(LangService);

  readonly questions = input.required<IAdminAssessmentQuestion[]>();
  readonly scoringSummary = input.required<PreviewScoringSummary>();
  readonly selectedMcqAnswers = input.required<Record<string, number>>();
  readonly textAnswers = input.required<Record<string, string>>();
  readonly essayAnswers = input.required<Record<string, string>>();
  readonly essayPhotoAttached = input.required<Record<string, boolean>>();
  readonly isCelebrationEligible = input.required<boolean>();
  readonly encouragingPhrase = input.required<string>();

  readonly celebrationRequested = output<void>();
  readonly encouragementRequested = output<void>();
  readonly retryRequested = output<void>();
  readonly closeRequested = output<void>();
  readonly openSolutionRequested = output<{ url: string; title: string }>();
  readonly imagePreviewRequested = output<string>();

  readonly optionLetters = ['a', 'b', 'c', 'd'];

  isQuestionEssayType(q: IAdminAssessmentQuestion): boolean {
    return isEssayQuestion(q);
  }

  isQuestionInputText(q: IAdminAssessmentQuestion): boolean {
    return isInputTextQuestion(q);
  }

  isQuestionMcq(q: IAdminAssessmentQuestion): boolean {
    return isMcqQuestion(q);
  }

  getAcceptedAnswersList(q: IAdminAssessmentQuestion): string[] {
    return getAcceptedAnswersForQuestion(q);
  }

  isInputTextCorrect(q: IAdminAssessmentQuestion): boolean {
    if (!q) return false;
    const studentText = (this.textAnswers()[q.id] || '').trim();
    if (!studentText) return false;
    const candidates = this.getAcceptedAnswersList(q);
    if (candidates.length === 0) return false;
    return candidates.some((cand) => isTextAnswerMatch(studentText, cand));
  }

  getEarnedPointsForQuestion(q: IAdminAssessmentQuestion): number {
    if (isEssayQuestion(q)) return 0;
    if (isInputTextQuestion(q)) {
      return this.isInputTextCorrect(q) ? Number(q.points || 1) : 0;
    }
    const selected = this.selectedMcqAnswers()[q.id];
    return selected === q.correctOptionIndex ? Number(q.points || 1) : 0;
  }

  isYoutubePost(url?: string | null): boolean {
    if (!url) return false;
    return !extractYoutubeVideoId(url) && (url.includes('/post/') || url.includes('/community'));
  }
}
