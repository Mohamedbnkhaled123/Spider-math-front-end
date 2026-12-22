import { ChangeDetectionStrategy, Component, inject, input, output, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { AppIconComponent } from '../../../../shared/components/app-icon/app-icon.component';
import {
  IQuestionReviewCardItem,
  QuestionReviewCardComponent
} from '../../../../shared/components/question-review-card/question-review-card.component';
import { LangService } from '../../../../core/seo-theme-i18n/lang.service';
import {
  AllQuizSubmissionItem,
  QuestionAnswerDetail,
  getAssessmentTypeBadge
} from '../interactive-grading-studio.models';

import type {
  EssayGradeRequest,
  QuestionNoteChangeRequest,
  QuestionNoteSaveRequest
} from './submission-answers-inspector-modal.models';
export type {
  EssayGradeRequest,
  QuestionNoteChangeRequest,
  QuestionNoteSaveRequest
} from './submission-answers-inspector-modal.models';

@Component({
  selector: 'app-submission-answers-inspector-modal',
  standalone: true,
  imports: [CommonModule, AppIconComponent, QuestionReviewCardComponent],
  templateUrl: './submission-answers-inspector-modal.component.html',
  styleUrl: './submission-answers-inspector-modal.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class SubmissionAnswersInspectorModalComponent {
  readonly langService = inject(LangService);

  readonly isOpen = input.required<boolean>();
  readonly submission = input<AllQuizSubmissionItem | null>(null);
  readonly isSavingTeacherNote = input<boolean>(false);
  readonly savingQuestionNoteId = input<string | null>(null);
  readonly isApprovingId = input<string | null>(null);

  // Fullscreen Image Lightbox Preview State
  readonly previewImageUrl = input<string | null>(null);
  readonly previewImageZoom = input<number>(1);
  readonly previewImageRotation = input<number>(0);

  readonly closeRequested = output<void>();
  readonly gradeEssayRequested = output<EssayGradeRequest>();
  readonly questionNoteChanged = output<QuestionNoteChangeRequest>();
  readonly saveQuestionNoteRequested = output<QuestionNoteSaveRequest>();
  readonly imagePreviewRequested = output<string>();
  readonly teacherNoteChanged = output<string>();
  readonly saveTeacherNoteRequested = output<AllQuizSubmissionItem>();
  readonly approveRequested = output<AllQuizSubmissionItem>();
  readonly editFinalScoreRequested = output<AllQuizSubmissionItem>();

  readonly previewCloseRequested = output<void>();
  readonly previewZoomInRequested = output<void>();
  readonly previewZoomOutRequested = output<void>();
  readonly previewRotateRequested = output<void>();

  private readonly expandedNoteKeys = signal<Set<string>>(new Set());

  getTypeBadge(type?: 'QUIZ' | 'EXAM' | 'HOMEWORK') {
    return getAssessmentTypeBadge(type, this.langService.isArabic());
  }

  toReviewCardItem(q: QuestionAnswerDetail, questionOrder: number): IQuestionReviewCardItem {
    return {
      questionId: q.questionId,
      questionOrder,
      questionType: q.questionType,
      questionText: q.questionText,
      questionImageUrl: q.imageUrl,
      points: q.points,
      pointsEarned: q.pointsEarned,
      isCorrect: q.isCorrect,
      options: q.options,
      optionImageUrls: q.optionImageUrls,
      selectedOptionIndex: q.selectedOptionIndex,
      correctOptionIndex: q.correctOptionIndex,
      studentTextAnswer: q.studentTextAnswer,
      acceptedAnswers: q.acceptedAnswers,
      isPendingManualGrading: q.isPendingManualGrading,
      gradingDecision: q.gradingDecision,
      studentSolutionImages: q.studentSolutionImages,
      modelAnswerText: q.modelAnswerText
    };
  }

  isQuestionWrongOrIncomplete(q: QuestionAnswerDetail): boolean {
    if (q.questionType === 'ESSAY_PHOTO') {
      return Boolean(q.isPendingManualGrading) || (Number(q.pointsEarned) || 0) < (Number(q.points) || 1);
    }
    return !q.isCorrect;
  }

  shouldShowQuestionNoteEditor(submissionId: string, q: QuestionAnswerDetail): boolean {
    if (this.isQuestionWrongOrIncomplete(q)) return true;
    if (Boolean(q.teacherNote?.trim())) return true;
    return this.expandedNoteKeys().has(`${submissionId}:${q.questionId || ''}`);
  }

  expandQuestionNoteEditor(submissionId: string, questionId?: string): void {
    if (!questionId) return;
    const key = `${submissionId}:${questionId}`;
    this.expandedNoteKeys.update((prev) => {
      const next = new Set(prev);
      next.add(key);
      return next;
    });
  }

  onQuestionNoteInput(submission: AllQuizSubmissionItem, question: QuestionAnswerDetail, value: string): void {
    if (!question.questionId) return;
    this.questionNoteChanged.emit({ submission, questionId: question.questionId, note: value });
  }

  emitSaveQuestionNote(submission: AllQuizSubmissionItem, question: QuestionAnswerDetail): void {
    this.saveQuestionNoteRequested.emit({ submission, question });
  }

  emitGrade(
    submission: AllQuizSubmissionItem,
    question: QuestionAnswerDetail,
    decision: 'FULL' | 'HALF' | 'ZERO' | 'CUSTOM',
    customScore?: number
  ): void {
    this.gradeEssayRequested.emit({ submission, question, decision, customScore });
  }
}
