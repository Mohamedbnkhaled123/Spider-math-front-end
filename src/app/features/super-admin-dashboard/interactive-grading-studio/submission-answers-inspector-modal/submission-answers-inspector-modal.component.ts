import { ChangeDetectionStrategy, Component, inject, input, output } from '@angular/core';
import { CommonModule } from '@angular/common';
import { AppIconComponent } from '../../../../shared/components/app-icon/app-icon.component';
import { MathFormulaComponent } from '../../../../shared/components/math-formula/math-formula.component';
import { LangService } from '../../../../core/seo-theme-i18n/lang.service';
import {
  AllQuizSubmissionItem,
  QuestionAnswerDetail,
  getAssessmentTypeBadge
} from '../interactive-grading-studio.models';

import type { EssayGradeRequest } from './submission-answers-inspector-modal.models';
export type { EssayGradeRequest } from './submission-answers-inspector-modal.models';

@Component({
  selector: 'app-submission-answers-inspector-modal',
  standalone: true,
  imports: [CommonModule, AppIconComponent, MathFormulaComponent],
  templateUrl: './submission-answers-inspector-modal.component.html',
  styleUrl: './submission-answers-inspector-modal.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class SubmissionAnswersInspectorModalComponent {
  readonly langService = inject(LangService);

  readonly isOpen = input.required<boolean>();
  readonly submission = input<AllQuizSubmissionItem | null>(null);
  readonly isSavingTeacherNote = input<boolean>(false);
  readonly isApprovingId = input<string | null>(null);

  // Fullscreen Image Lightbox Preview State
  readonly previewImageUrl = input<string | null>(null);
  readonly previewImageZoom = input<number>(1);
  readonly previewImageRotation = input<number>(0);

  readonly closeRequested = output<void>();
  readonly gradeEssayRequested = output<EssayGradeRequest>();
  readonly imagePreviewRequested = output<string>();
  readonly teacherNoteChanged = output<string>();
  readonly saveTeacherNoteRequested = output<AllQuizSubmissionItem>();
  readonly approveRequested = output<AllQuizSubmissionItem>();
  readonly editFinalScoreRequested = output<AllQuizSubmissionItem>();

  readonly previewCloseRequested = output<void>();
  readonly previewZoomInRequested = output<void>();
  readonly previewZoomOutRequested = output<void>();
  readonly previewRotateRequested = output<void>();

  getTypeBadge(type?: 'QUIZ' | 'EXAM' | 'HOMEWORK') {
    return getAssessmentTypeBadge(type, this.langService.isArabic());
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
