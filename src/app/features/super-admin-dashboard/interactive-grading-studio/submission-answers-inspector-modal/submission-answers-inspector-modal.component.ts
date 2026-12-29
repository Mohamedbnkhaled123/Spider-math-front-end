import { ChangeDetectionStrategy, Component, computed, effect, inject, input, output, signal } from '@angular/core';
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
  getAssessmentTypeBadge,
  isEssayQuestionType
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

export type InspectorAnswerFilter = 'ALL' | 'ESSAY' | 'PENDING_ESSAY' | 'AUTO' | 'MISTAKES';

export interface IIndexedQuestionAnswer {
  question: QuestionAnswerDetail;
  questionOrder: number;
}

export interface IInspectorAnswerSection {
  key: 'ESSAY' | 'AUTO' | 'MISTAKES' | 'ALL_FLAT';
  entries: IIndexedQuestionAnswer[];
  earnedPoints: number;
  totalPoints: number;
}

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

  readonly answerViewFilter = signal<InspectorAnswerFilter>('ALL');
  private readonly expandedNoteKeys = signal<Set<string>>(new Set());
  private lastSubmissionId: string | null = null;

  // Floating non-blocking draggable preview window state
  readonly previewDragX = signal<number>(0);
  readonly previewDragY = signal<number>(0);
  readonly isDraggingPreview = signal<boolean>(false);
  private previewDragPointerId: number | null = null;
  private previewDragStartClientX = 0;
  private previewDragStartClientY = 0;
  private previewDragOriginX = 0;
  private previewDragOriginY = 0;
  private lastPreviewImageUrl: string | null = null;

  readonly indexedAnswers = computed<IIndexedQuestionAnswer[]>(() =>
    (this.submission()?.answers || []).map((question, idx) => ({
      question,
      questionOrder: idx + 1
    }))
  );

  readonly essayEntries = computed<IIndexedQuestionAnswer[]>(() =>
    this.indexedAnswers().filter((e) => this.isEssayQuestion(e.question))
  );

  readonly pendingEssayEntries = computed<IIndexedQuestionAnswer[]>(() =>
    this.essayEntries().filter((e) => Boolean(e.question.isPendingManualGrading))
  );

  readonly autoGradedEntries = computed<IIndexedQuestionAnswer[]>(() =>
    this.indexedAnswers().filter((e) => !this.isEssayQuestion(e.question))
  );

  readonly mistakeEntries = computed<IIndexedQuestionAnswer[]>(() => {
    if (this.submission()?.status === 'IN_PROGRESS') return [];
    return this.indexedAnswers().filter((e) => this.isMistakeQuestion(e.question));
  });

  readonly hasEssayQuestions = computed<boolean>(() => this.essayEntries().length > 0);
  readonly showFilterBar = computed<boolean>(
    () => this.hasEssayQuestions() || this.mistakeEntries().length > 0
  );

  readonly essayScoreSummary = computed(() => this.sumEntryPoints(this.essayEntries()));
  readonly autoScoreSummary = computed(() => this.sumEntryPoints(this.autoGradedEntries()));

  readonly visibleSections = computed<IInspectorAnswerSection[]>(() => {
    const all = this.indexedAnswers();
    const essays = this.essayEntries();
    const autos = this.autoGradedEntries();
    const filter = this.answerViewFilter();

    if (filter === 'MISTAKES') {
      const mistakes = this.mistakeEntries();
      const sum = this.sumEntryPoints(mistakes);
      return [{ key: 'MISTAKES', entries: mistakes, earnedPoints: sum.earned, totalPoints: sum.total }];
    }

    if (essays.length === 0) {
      const sum = this.sumEntryPoints(all);
      return [{ key: 'ALL_FLAT', entries: all, earnedPoints: sum.earned, totalPoints: sum.total }];
    }

    const sections: IInspectorAnswerSection[] = [];
    if (filter === 'ALL' || filter === 'ESSAY' || filter === 'PENDING_ESSAY') {
      const essayList = filter === 'PENDING_ESSAY' ? this.pendingEssayEntries() : essays;
      const sum = this.sumEntryPoints(essayList);
      sections.push({ key: 'ESSAY', entries: essayList, earnedPoints: sum.earned, totalPoints: sum.total });
    }
    if (autos.length > 0 && (filter === 'ALL' || filter === 'AUTO')) {
      const sum = this.sumEntryPoints(autos);
      sections.push({ key: 'AUTO', entries: autos, earnedPoints: sum.earned, totalPoints: sum.total });
    }
    return sections;
  });

  constructor() {
    effect(() => {
      const currentId = this.submission()?.id ?? null;
      if (currentId !== this.lastSubmissionId) {
        this.lastSubmissionId = currentId;
        this.answerViewFilter.set('ALL');
      }
    });

    effect(() => {
      const url = this.previewImageUrl();
      if (url !== this.lastPreviewImageUrl) {
        this.lastPreviewImageUrl = url;
        this.previewDragX.set(0);
        this.previewDragY.set(0);
        this.isDraggingPreview.set(false);
        this.previewDragPointerId = null;
      }
    });
  }

  onPreviewDragStart(event: PointerEvent): void {
    const target = event.target as HTMLElement | null;
    if (target?.closest('button')) return;
    if (event.button !== 0 && event.pointerType === 'mouse') return;

    event.preventDefault();
    this.previewDragPointerId = event.pointerId;
    this.previewDragStartClientX = event.clientX;
    this.previewDragStartClientY = event.clientY;
    this.previewDragOriginX = this.previewDragX();
    this.previewDragOriginY = this.previewDragY();
    this.isDraggingPreview.set(true);

    const handle = event.currentTarget as HTMLElement | null;
    try {
      handle?.setPointerCapture?.(event.pointerId);
    } catch {
      // Ignore synthetic events without active pointer capture
    }
  }

  onPreviewDragMove(event: PointerEvent): void {
    if (!this.isDraggingPreview() || this.previewDragPointerId !== event.pointerId) return;
    const rawX = this.previewDragOriginX + (event.clientX - this.previewDragStartClientX);
    const rawY = this.previewDragOriginY + (event.clientY - this.previewDragStartClientY);
    const maxOffsetX = typeof window !== 'undefined' ? Math.max(240, window.innerWidth - 140) : 900;
    const maxOffsetY = typeof window !== 'undefined' ? Math.max(200, window.innerHeight - 120) : 700;
    this.previewDragX.set(Math.max(-maxOffsetX, Math.min(maxOffsetX, rawX)));
    this.previewDragY.set(Math.max(-maxOffsetY, Math.min(maxOffsetY, rawY)));
  }

  onPreviewDragEnd(event: PointerEvent): void {
    if (this.previewDragPointerId !== event.pointerId) return;
    this.isDraggingPreview.set(false);
    this.previewDragPointerId = null;
    const handle = event.currentTarget as HTMLElement | null;
    try {
      if (handle?.hasPointerCapture?.(event.pointerId)) {
        handle.releasePointerCapture(event.pointerId);
      }
    } catch {
      // Ignore release errors on synthetic events
    }
  }

  setAnswerViewFilter(filter: InspectorAnswerFilter): void {
    this.answerViewFilter.set(filter);
  }

  isEssayQuestion(q: QuestionAnswerDetail): boolean {
    return isEssayQuestionType(q.questionType);
  }

  private sumEntryPoints(entries: IIndexedQuestionAnswer[]): { earned: number; total: number } {
    let earned = 0;
    let total = 0;
    for (const e of entries) {
      earned += Number(e.question.pointsEarned) || 0;
      total += Number(e.question.points) || 0;
    }
    return {
      earned: Math.round(earned * 100) / 100,
      total: Math.round(total * 100) / 100
    };
  }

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

  isMistakeQuestion(q: QuestionAnswerDetail): boolean {
    if (this.isEssayQuestion(q)) {
      if (q.isPendingManualGrading) return false;
      return (Number(q.pointsEarned) || 0) < (Number(q.points) || 1);
    }
    return !q.isCorrect;
  }

  isQuestionWrongOrIncomplete(q: QuestionAnswerDetail): boolean {
    if (this.isEssayQuestion(q)) {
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
