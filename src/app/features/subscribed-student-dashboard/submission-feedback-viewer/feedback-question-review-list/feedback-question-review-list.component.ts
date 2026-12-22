import {
  Component,
  ChangeDetectionStrategy,
  inject,
  input,
  output,
  signal
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { StudentAssessmentApiService } from '../../services/student-assessment-api.service';
import { AppIconComponent } from '../../../../shared/components/app-icon/app-icon.component';
import { MathFormulaComponent } from '../../../../shared/components/math-formula/math-formula.component';
import { LangService } from '../../../../core/seo-theme-i18n/lang.service';
import { isYoutubeCommunityPost } from '../../../../core/utils/youtube-url.util';
import { CustomMistakeItem, QuestionReviewItem } from '../submission-feedback-viewer.models';

import type { ISolutionModalRequest } from './feedback-question-review-list.models';
export type { ISolutionModalRequest } from './feedback-question-review-list.models';

@Component({
  selector: 'app-feedback-question-review-list',
  standalone: true,
  imports: [CommonModule, FormsModule, AppIconComponent, MathFormulaComponent],
  templateUrl: './feedback-question-review-list.component.html',
  styleUrl: './feedback-question-review-list.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' }
})
export class FeedbackQuestionReviewListComponent {
  readonly langService = inject(LangService);
  private readonly studentAssessmentApi = inject(StudentAssessmentApiService);

  readonly activeReviewTab = input<'ALL_QUESTIONS' | 'MISTAKES_ONLY'>('ALL_QUESTIONS');
  readonly questionsReview = input<ReadonlyArray<QuestionReviewItem>>([]);
  readonly customMistakeCases = input<ReadonlyArray<CustomMistakeItem>>([]);
  readonly unlinkedCustomMistakes = input<ReadonlyArray<CustomMistakeItem>>([]);
  readonly assessmentId = input<string>('');
  readonly submissionId = input<string>('');
  readonly canReportIssue = input<boolean>(false);

  readonly imagePreviewRequested = output<string>();
  readonly solutionRequested = output<ISolutionModalRequest>();

  // R2: Expandable model answers for correct questions (wrong questions auto-expanded)
  readonly expandedSolutionIds = signal<Set<string>>(new Set());

  // R4: Post-exam question issue report state
  readonly reportingQuestionId = signal<string | null>(null);
  readonly reportNoteText = signal<string>('');
  readonly reportSubmittingId = signal<string | null>(null);
  readonly reportedQuestionIds = signal<Set<string>>(new Set());
  readonly reportErrorText = signal<string | null>(null);

  isYoutubePost(url?: string | null): boolean {
    return isYoutubeCommunityPost(url);
  }

  requestImagePreview(url: string): void {
    this.imagePreviewRequested.emit(url);
  }

  requestSolution(url: string, title?: string): void {
    this.solutionRequested.emit({ url, title });
  }

  isModelAnswerExpanded(q: QuestionReviewItem): boolean {
    if (q.isCorrect === false) return true;
    return this.expandedSolutionIds().has(q.questionId);
  }

  toggleModelAnswer(questionId: string): void {
    this.expandedSolutionIds.update((prev) => {
      const next = new Set(prev);
      if (next.has(questionId)) next.delete(questionId);
      else next.add(questionId);
      return next;
    });
  }

  isEssayWithPhotos(q: QuestionReviewItem): boolean {
    const isEssay = q.questionType === 'ESSAY' || q.questionType === 'ESSAY_PHOTO';
    return isEssay && (q.studentSolutionImages?.length ?? 0) > 0;
  }

  openReportForm(questionId: string): void {
    this.reportingQuestionId.set(questionId);
    this.reportNoteText.set('');
    this.reportErrorText.set(null);
  }

  cancelReportForm(): void {
    this.reportingQuestionId.set(null);
    this.reportNoteText.set('');
    this.reportErrorText.set(null);
  }

  submitIssueReport(questionId: string): void {
    const asmId = this.assessmentId().trim();
    const note = this.reportNoteText().trim();
    if (!asmId) return;
    if (note.length < 5) {
      this.reportErrorText.set(
        this.langService.isArabic()
          ? 'يرجى كتابة وصف واضح للمشكلة (5 أحرف على الأقل).'
          : 'Please describe the issue clearly (at least 5 characters).'
      );
      return;
    }

    this.reportSubmittingId.set(questionId);
    this.reportErrorText.set(null);
    this.studentAssessmentApi
      .reportQuestionIssue(asmId, {
        question_id: questionId,
        submission_id: this.submissionId() || undefined,
        note
      })
      .subscribe({
        next: () => {
          this.reportSubmittingId.set(null);
          this.reportingQuestionId.set(null);
          this.reportNoteText.set('');
          this.reportedQuestionIds.update((prev) => new Set(prev).add(questionId));
        },
        error: (err) => {
          this.reportSubmittingId.set(null);
          this.reportErrorText.set(
            err?.error?.error?.message ||
              err?.error?.message ||
              (this.langService.isArabic()
                ? 'تعذر إرسال البلاغ حالياً، حاول مرة أخرى.'
                : 'Could not submit issue report right now.')
          );
        }
      });
  }
}
