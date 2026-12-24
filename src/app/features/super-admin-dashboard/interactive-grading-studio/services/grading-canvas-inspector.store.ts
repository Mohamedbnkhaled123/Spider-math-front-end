import { Injectable, inject, signal } from '@angular/core';
import { LangService } from '../../../../core/seo-theme-i18n/lang.service';
import {
  AllQuizSubmissionItem,
  GradingMistake,
  PendingEssayGrading,
  QuestionAnswerDetail
} from '../interactive-grading-studio.models';
import { EssayGradeRequest } from '../submission-answers-inspector-modal/submission-answers-inspector-modal.component';
import { GradingSubmissionsService } from './grading-submissions.service';
import {
  buildCustomMistakeCasesPayload,
  buildGradedEssayAnswersPayload,
  recalculateSubmissionTotalsForApproval,
  resolveEssayDecisionPoints
} from './grading-submissions-aggregator.util';
import { GradingSubmissionsStore, GradingToastPayload } from './grading-submissions.store';

export interface GradingCanvasCallbacks {
  onToast: (toast: GradingToastPayload) => void;
  onPendingQueueRefresh: () => void;
  onGradingSubmitted: (item: PendingEssayGrading) => void;
}

@Injectable()
export class GradingCanvasInspectorStore {
  private readonly langService = inject(LangService);
  private readonly gradingApi = inject(GradingSubmissionsService);
  private readonly submissionsStore = inject(GradingSubmissionsStore);

  private callbacks: GradingCanvasCallbacks = {
    onToast: () => {},
    onPendingQueueRefresh: () => {},
    onGradingSubmitted: () => {}
  };

  readonly isSubmittingCanvasGrade = signal<boolean>(false);

  // Answers Inspector, Approval & Lightbox Modal State
  readonly isAnswersModalOpen = signal<boolean>(false);
  readonly selectedSubmissionForReview = signal<AllQuizSubmissionItem | null>(null);
  readonly isApprovingId = signal<string | null>(null);
  readonly isSavingTeacherNote = signal<boolean>(false);
  readonly savingQuestionNoteId = signal<string | null>(null);
  readonly pendingApprovalSubmission = signal<AllQuizSubmissionItem | null>(null);
  readonly editingFinalScoreSubmission = signal<AllQuizSubmissionItem | null>(null);
  readonly editedFinalScoreInput = signal<number>(0);
  readonly isSavingFinalScore = signal<boolean>(false);
  readonly previewImageUrl = signal<string | null>(null);
  readonly previewImageZoom = signal<number>(1);
  readonly previewImageRotation = signal<number>(0);

  // Legacy Canvas Inspector State
  readonly isGradingModalOpen = signal<boolean>(false);
  readonly currentGradingItem = signal<PendingEssayGrading | null>(null);
  readonly canvasZoom = signal<number>(1);
  readonly canvasRotation = signal<number>(0);
  readonly panX = signal<number>(0);
  readonly panY = signal<number>(0);

  private isDragging = false;
  private startX = 0;
  private startY = 0;
  private mistakeSeq = 0;

  registerCallbacks(callbacks: GradingCanvasCallbacks): void {
    this.callbacks = callbacks;
  }

  openAnswersInspector(sub: AllQuizSubmissionItem): void {
    this.selectedSubmissionForReview.set(sub);
    this.isAnswersModalOpen.set(true);
  }

  closeAnswersInspector(): void {
    this.isAnswersModalOpen.set(false);
    this.selectedSubmissionForReview.set(null);
  }

  onEssayGradeRequested(req: EssayGradeRequest): void {
    this.gradeEssayQuestionInModal(req.submission, req.question, req.decision, req.customScore);
  }

  gradeEssayQuestionInModal(
    sub: AllQuizSubmissionItem,
    q: QuestionAnswerDetail,
    decision: 'FULL' | 'HALF' | 'ZERO' | 'CUSTOM',
    customScore?: number
  ): void {
    if (sub.status === 'IN_PROGRESS') {
      this.callbacks.onToast({
        text: this.langService.isArabic()
          ? 'لا يمكن تصحيح محاولة ما زالت قيد الحل ولم يسلّمها الطالب بعد.'
          : 'Cannot grade an attempt that is still in progress.',
        type: 'warning'
      });
      return;
    }

    const prevDecision = q.gradingDecision;
    const prevPoints = q.pointsEarned;
    const prevPending = q.isPendingManualGrading;
    const prevIsCorrect = q.isCorrect;
    const prevEssayManualScore = sub.essayManualScore;
    const prevFinalTotalScore = sub.finalTotalScore;
    const prevIsFinalScoreOverridden = sub.isFinalScoreOverridden;
    const prevScorePercentage = sub.scorePercentage;
    const prevStatus = sub.status;
    const pointsAwarded = resolveEssayDecisionPoints(q, decision, customScore);

    if (!q.isPendingManualGrading && q.gradingDecision === decision && q.pointsEarned === pointsAwarded) {
      return;
    }

    q.gradingDecision = decision;
    q.pointsEarned = pointsAwarded;
    q.isPendingManualGrading = false;
    q.isCorrect = pointsAwarded > 0;

    const autoScore = sub.answers
      .filter((a) => a.questionType !== 'ESSAY_PHOTO')
      .reduce((sum, a) => sum + (a.pointsEarned || 0), 0);
    const totalEssayScore = sub.answers
      .filter((a) => a.questionType === 'ESSAY_PHOTO' && !a.isPendingManualGrading)
      .reduce((sum, a) => sum + (a.pointsEarned || 0), 0);

    const newFinalScore = Math.round((autoScore + totalEssayScore) * 100) / 100;
    sub.essayManualScore = Math.round(totalEssayScore * 100) / 100;
    sub.finalTotalScore = newFinalScore;
    sub.isFinalScoreOverridden = false;
    sub.scorePercentage = sub.totalPoints > 0 ? Math.round((newFinalScore / sub.totalPoints) * 100) : 0;

    this.selectedSubmissionForReview.set({ ...sub });

    const payload = {
      essay_manual_score: sub.essayManualScore,
      essay_answers: buildGradedEssayAnswersPayload(sub.answers),
      teacher_feedback_notes: sub.teacherFeedbackNotes || '',
      custom_mistake_cases: buildCustomMistakeCasesPayload(sub),
      publish: false
    };

    this.gradingApi.gradeSubmission(sub.id, payload).subscribe({
      next: () => {
        const decisionLabel =
          decision === 'FULL'
            ? this.langService.isArabic() ? 'درجة كاملة' : 'Full Points'
            : decision === 'HALF'
              ? this.langService.isArabic() ? 'نصف درجة' : 'Half Points'
              : decision === 'ZERO'
                ? this.langService.isArabic() ? 'صفر / إجابة غير صحيحة' : 'Zero Points'
                : this.langService.isArabic() ? `درجة مخصصة (${pointsAwarded})` : `Custom (${pointsAwarded})`;

        this.callbacks.onToast({
          text: this.langService.isArabic()
            ? `تم رصد التقييم: ${decisionLabel} (${pointsAwarded} من ${q.points}). الدرجة الكلية: ${sub.finalTotalScore} / ${sub.totalPoints}`
            : `Essay graded: ${decisionLabel} (${pointsAwarded}/${q.points}). Total: ${sub.finalTotalScore}/${sub.totalPoints}`,
          type: 'success'
        });

        this.submissionsStore.allSubmissions.update((list) =>
          list.map((item) => (item.id === sub.id ? { ...sub } : item))
        );
        this.gradingApi.updateCachedSubmissions(this.submissionsStore.allSubmissions());
        this.callbacks.onPendingQueueRefresh();
      },
      error: () => {
        q.gradingDecision = prevDecision;
        q.pointsEarned = prevPoints;
        q.isPendingManualGrading = prevPending;
        q.isCorrect = prevIsCorrect;
        sub.essayManualScore = prevEssayManualScore;
        sub.finalTotalScore = prevFinalTotalScore;
        sub.isFinalScoreOverridden = prevIsFinalScoreOverridden;
        sub.scorePercentage = prevScorePercentage;
        sub.status = prevStatus;
        this.selectedSubmissionForReview.set({ ...sub });
        this.callbacks.onToast({
          text: this.langService.isArabic()
            ? 'تعذر حفظ تصحيح السؤال. يرجى إعادة المحاولة.'
            : 'Failed to persist grade decision. Please retry.',
          type: 'error'
        });
      }
    });
  }

  // Solution Image Lightbox Preview
  openImagePreview(url: string): void {
    this.previewImageUrl.set(url);
    this.previewImageZoom.set(1);
    this.previewImageRotation.set(0);
  }

  closeImagePreview(): void {
    this.previewImageUrl.set(null);
  }

  zoomInPreview(): void {
    this.previewImageZoom.update((z) => Math.min(3, Math.round((z + 0.25) * 100) / 100));
  }

  zoomOutPreview(): void {
    this.previewImageZoom.update((z) => Math.max(0.5, Math.round((z - 0.25) * 100) / 100));
  }

  rotatePreview(): void {
    this.previewImageRotation.update((r) => (r + 90) % 360);
  }

  // Direct Teacher Approval
  confirmAndApproveSubmission(sub: AllQuizSubmissionItem): void {
    if (sub.status === 'PUBLISHED' || sub.status === 'IN_PROGRESS') return;
    recalculateSubmissionTotalsForApproval(sub);
    this.pendingApprovalSubmission.set(sub);
  }

  cancelApprovalConfirmation(): void {
    this.pendingApprovalSubmission.set(null);
  }

  proceedWithApproval(): void {
    const sub = this.pendingApprovalSubmission();
    if (!sub) return;
    this.approveSubmissionDirectly(sub);
  }

  approveSubmissionDirectly(sub: AllQuizSubmissionItem): void {
    if (sub.status === 'PUBLISHED') {
      this.pendingApprovalSubmission.set(null);
      return;
    }
    if (this.isApprovingId() === sub.id) return;
    this.isApprovingId.set(sub.id);
    this.gradingApi.approveSubmission(sub.id).subscribe({
      next: () => {
        this.isApprovingId.set(null);
        this.pendingApprovalSubmission.set(null);
        sub.status = 'PUBLISHED';
        if (this.selectedSubmissionForReview()?.id === sub.id) {
          this.selectedSubmissionForReview.set({ ...sub, status: 'PUBLISHED' });
        }
        this.submissionsStore.allSubmissions.update((list) =>
          list.map((item) => (item.id === sub.id ? { ...sub, status: 'PUBLISHED' } : item))
        );
        this.gradingApi.updateCachedSubmissions(this.submissionsStore.allSubmissions());
        this.callbacks.onToast({
          text: this.langService.isArabic()
            ? `تم اعتماد ونشر نتيجة ${sub.studentName} بنجاح`
            : `Result for ${sub.studentName} successfully approved & published`,
          type: 'success'
        });
        this.callbacks.onPendingQueueRefresh();
        this.submissionsStore.fetchAllSubmissions(true);
      },
      error: (err) => {
        this.isApprovingId.set(null);
        this.pendingApprovalSubmission.set(null);
        this.callbacks.onToast({
          text:
            err?.error?.message ||
            (this.langService.isArabic() ? 'تعذر اعتماد النتيجة. أعد المحاولة.' : 'Failed to approve result.'),
          type: 'error'
        });
      }
    });
  }

  // Pre-Approval & Post-Approval Final Score Edit Modal
  openEditFinalScoreModal(sub: AllQuizSubmissionItem): void {
    if (!sub || sub.status === 'IN_PROGRESS') return;
    this.editingFinalScoreSubmission.set(sub);
    this.editedFinalScoreInput.set(sub.finalTotalScore);
  }

  closeEditFinalScoreModal(): void {
    if (this.isSavingFinalScore()) return;
    this.editingFinalScoreSubmission.set(null);
  }

  updateEditedFinalScoreInput(rawValue: string | number): void {
    const parsed = Number(rawValue);
    this.editedFinalScoreInput.set(Number.isFinite(parsed) ? parsed : 0);
  }

  getEditedFinalScorePercentage(sub: AllQuizSubmissionItem): number {
    const score = this.editedFinalScoreInput();
    if (!Number.isFinite(score) || sub.totalPoints <= 0) return 0;
    return Math.max(0, Math.min(100, Math.round((score / sub.totalPoints) * 100)));
  }

  saveEditedFinalScore(): void {
    const sub = this.editingFinalScoreSubmission();
    if (!sub || sub.status === 'IN_PROGRESS' || this.isSavingFinalScore()) return;

    const rawScore = Number(this.editedFinalScoreInput());
    if (!Number.isFinite(rawScore) || rawScore < 0 || (sub.totalPoints > 0 && rawScore > sub.totalPoints)) {
      this.callbacks.onToast({
        text: this.langService.isArabic()
          ? `الدرجة النهائية يجب أن تكون بين 0 و ${sub.totalPoints}`
          : `Final score must be between 0 and ${sub.totalPoints}`,
        type: 'error'
      });
      return;
    }

    const normalizedScore = Math.round(rawScore * 100) / 100;
    this.isSavingFinalScore.set(true);

    this.gradingApi.updateFinalScore(sub.id, normalizedScore).subscribe({
      next: () => {
        this.isSavingFinalScore.set(false);
        const newPercentage =
          sub.totalPoints > 0 ? Math.round((normalizedScore / sub.totalPoints) * 100) : 0;

        sub.finalTotalScore = normalizedScore;
        sub.scorePercentage = newPercentage;
        sub.isFinalScoreOverridden = true;

        if (this.selectedSubmissionForReview()?.id === sub.id) {
          this.selectedSubmissionForReview.set({
            ...sub,
            finalTotalScore: normalizedScore,
            scorePercentage: newPercentage,
            isFinalScoreOverridden: true
          });
        }

        this.submissionsStore.allSubmissions.update((list) =>
          list.map((item) =>
            item.id === sub.id
              ? {
                  ...item,
                  finalTotalScore: normalizedScore,
                  scorePercentage: newPercentage,
                  isFinalScoreOverridden: true
                }
              : item
          )
        );
        this.gradingApi.updateCachedSubmissions(this.submissionsStore.allSubmissions());
        this.editingFinalScoreSubmission.set(null);

        this.callbacks.onToast({
          text: this.langService.isArabic()
            ? `تم تعديل الدرجة النهائية لـ ${sub.studentName} إلى ${normalizedScore} / ${sub.totalPoints}`
            : `Final score for ${sub.studentName} updated to ${normalizedScore} / ${sub.totalPoints}`,
          type: 'success'
        });
      },
      error: (err) => {
        this.isSavingFinalScore.set(false);
        this.callbacks.onToast({
          text:
            err?.error?.error?.message ||
            err?.error?.message ||
            (this.langService.isArabic()
              ? 'تعذر تعديل الدرجة النهائية. أعد المحاولة.'
              : 'Failed to update final score. Please retry.'),
          type: 'error'
        });
      }
    });
  }

  updateSelectedTeacherNote(note: string): void {
    const sub = this.selectedSubmissionForReview();
    if (sub) sub.teacherFeedbackNotes = note;
  }

  saveTeacherNoteInModal(sub: AllQuizSubmissionItem): void {
    if (!sub || this.isSavingTeacherNote()) return;
    this.isSavingTeacherNote.set(true);

    const updatedNote = (sub.teacherFeedbackNotes || '').trim();
    const payload = {
      essay_manual_score: sub.essayManualScore || 0,
      essay_answers: buildGradedEssayAnswersPayload(sub.answers),
      teacher_feedback_notes: updatedNote,
      custom_mistake_cases: buildCustomMistakeCasesPayload(sub),
      publish: false,
      preserve_final_score: Boolean(sub.isFinalScoreOverridden)
    };

    this.gradingApi.gradeSubmission(sub.id, payload).subscribe({
      next: () => {
        this.isSavingTeacherNote.set(false);
        sub.teacherFeedbackNotes = updatedNote;
        this.selectedSubmissionForReview.set({ ...sub });
        this.submissionsStore.allSubmissions.update((list) =>
          list.map((item) => (item.id === sub.id ? { ...item, teacherFeedbackNotes: updatedNote } : item))
        );
        this.gradingApi.updateCachedSubmissions(this.submissionsStore.allSubmissions());
        this.callbacks.onPendingQueueRefresh();
        this.callbacks.onToast({
          text: this.langService.isArabic()
            ? 'تم حفظ ملاحظة المعلمة بنجاح'
            : 'Teacher feedback note saved successfully',
          type: 'success'
        });
      },
      error: (err) => {
        this.isSavingTeacherNote.set(false);
        this.callbacks.onToast({
          text:
            err?.error?.message ||
            (this.langService.isArabic() ? 'تعذر حفظ الملاحظة. أعد المحاولة.' : 'Failed to save teacher note.'),
          type: 'error'
        });
      }
    });
  }

  updateQuestionTeacherNote(sub: AllQuizSubmissionItem, questionId: string, note: string): void {
    const target = (sub.answers || []).find((a) => a.questionId === questionId);
    if (target) {
      target.teacherNote = note;
    }
  }

  saveQuestionTeacherNote(sub: AllQuizSubmissionItem, question: QuestionAnswerDetail): void {
    const qId = question.questionId || '';
    if (!sub || !qId || sub.status === 'IN_PROGRESS' || this.savingQuestionNoteId() === qId) return;
    const trimmed = (question.teacherNote || '').trim();
    question.teacherNote = trimmed;
    this.savingQuestionNoteId.set(qId);
    const payload = {
      essay_manual_score: sub.essayManualScore || 0,
      essay_answers: buildGradedEssayAnswersPayload(sub.answers),
      teacher_feedback_notes: (sub.teacherFeedbackNotes || '').trim(),
      custom_mistake_cases: buildCustomMistakeCasesPayload(sub),
      publish: false,
      preserve_final_score: Boolean(sub.isFinalScoreOverridden)
    };
    this.gradingApi.gradeSubmission(sub.id, payload).subscribe({
      next: () => {
        this.savingQuestionNoteId.set(null);
        this.selectedSubmissionForReview.set({ ...sub });
        this.submissionsStore.allSubmissions.update((list) =>
          list.map((item) => (item.id === sub.id ? { ...sub } : item))
        );
        this.gradingApi.updateCachedSubmissions(this.submissionsStore.allSubmissions());
        this.callbacks.onToast({
          text: trimmed
            ? (this.langService.isArabic() ? 'تم حفظ ملاحظة المعلمة على السؤال بنجاح' : 'Question note saved successfully')
            : (this.langService.isArabic() ? 'تم مسح ملاحظة السؤال بنجاح' : 'Question note cleared successfully'),
          type: 'success'
        });
      },
      error: (err) => {
        this.savingQuestionNoteId.set(null);
        this.callbacks.onToast({
          text:
            err?.error?.message ||
            (this.langService.isArabic() ? 'تعذر حفظ ملاحظة السؤال. أعد المحاولة.' : 'Failed to save question note.'),
          type: 'error'
        });
      }
    });
  }

  // Legacy Interactive Canvas Essay Grading Modal
  openGrading(item: PendingEssayGrading): void {
    this.currentGradingItem.set(JSON.parse(JSON.stringify(item)));
    this.resetCanvasView();
    this.isGradingModalOpen.set(true);
  }

  zoomIn(): void {
    this.canvasZoom.update((z) => Math.min(2.5, +(z + 0.25).toFixed(2)));
  }

  zoomOut(): void {
    this.canvasZoom.update((z) => Math.max(0.5, +(z - 0.25).toFixed(2)));
  }

  rotateCanvas(): void {
    this.canvasRotation.update((r) => (r + 90) % 360);
  }

  resetCanvasView(): void {
    this.canvasZoom.set(1);
    this.canvasRotation.set(0);
    this.panX.set(0);
    this.panY.set(0);
  }

  onMouseDown(event: MouseEvent): void {
    this.isDragging = true;
    this.startX = event.clientX - this.panX();
    this.startY = event.clientY - this.panY();
  }

  onMouseMove(event: MouseEvent): void {
    if (!this.isDragging) return;
    this.panX.set(event.clientX - this.startX);
    this.panY.set(event.clientY - this.startY);
  }

  onMouseUp(): void {
    this.isDragging = false;
  }

  addMistakeCase(): void {
    const item = this.currentGradingItem();
    if (!item) return;
    const newMistake: GradingMistake = {
      id: `mistake_${Date.now()}_${++this.mistakeSeq}`,
      questionOrder: item.questionNumber || 1,
      questionPromptText: item.questionText || '',
      errorNote: '',
      youtubeSolutionUrl: ''
    };
    this.currentGradingItem.set({
      ...item,
      mistakes: [...item.mistakes, newMistake]
    });
  }

  removeMistakeCase(index: number): void {
    const item = this.currentGradingItem();
    if (!item) return;
    this.currentGradingItem.set({
      ...item,
      mistakes: item.mistakes.filter((_, idx) => idx !== index)
    });
  }

  publishFinalGrade(): void {
    const item = this.currentGradingItem();
    if (!item || this.isSubmittingCanvasGrade()) return;

    if (item.awardedScore < 0 || item.awardedScore > item.maxScore) {
      this.callbacks.onToast({
        text: `الدرجة يجب أن تكون بين 0 و ${item.maxScore}`,
        type: 'error'
      });
      return;
    }

    this.isSubmittingCanvasGrade.set(true);
    const payload = {
      essay_manual_score: item.awardedScore,
      teacher_feedback_notes: item.generalTeacherNote,
      custom_mistake_cases: item.mistakes.map((m) => ({
        question_order: m.questionOrder,
        question_prompt_text: m.questionPromptText,
        error_note: m.errorNote,
        youtube_solution_url: m.youtubeSolutionUrl || null
      })),
      publish: true
    };

    this.gradingApi.gradeSubmission(item.id, payload).subscribe({
      next: () => {
        this.isSubmittingCanvasGrade.set(false);
        this.callbacks.onGradingSubmitted({ ...item, status: 'PUBLISHED' });
        this.isGradingModalOpen.set(false);
        this.submissionsStore.fetchAllSubmissions(true);
        this.callbacks.onToast({
          text: this.langService.isArabic()
            ? `تم اعتماد نتيجة ${item.studentName}`
            : `Grade approved for ${item.studentName}`,
          type: 'success'
        });
      },
      error: (err) => {
        this.isSubmittingCanvasGrade.set(false);
        const msg =
          err?.error?.error?.message ||
          err?.error?.message ||
          (this.langService.isArabic()
            ? 'تعذر حفظ نتيجة التصحيح. يرجى المحاولة مرة أخرى.'
            : 'Failed to save grading result. Please try again.');
        this.callbacks.onToast({ text: msg, type: 'error' });
      }
    });
  }
}
