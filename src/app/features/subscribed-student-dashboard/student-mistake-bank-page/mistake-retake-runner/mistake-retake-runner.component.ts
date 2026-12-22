import {
  Component,
  ChangeDetectionStrategy,
  computed,
  inject,
  input,
  output,
  signal
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { AppIconComponent } from '../../../../shared/components/app-icon/app-icon.component';
import { MathFormulaComponent } from '../../../../shared/components/math-formula/math-formula.component';
import {
  ExamQuestionCardComponent,
  ExamQuestionCardType,
  IExamQuestionOption
} from '../../../../shared/components/exam-question-card/exam-question-card.component';
import { GraphCalculatorModalComponent } from '../../../../shared/components/graph-calculator-modal/graph-calculator-modal.component';
import { LangService } from '../../../../core/seo-theme-i18n/lang.service';
import { MistakeBankService } from '../../../../core/services/mistake-bank.service';
import {
  IMistakePracticeQuestion,
  IMistakePracticeSessionResponse,
  IMistakeRetakeSubmitResponse,
  IRetakeAnswerSubmission
} from '../../../../core/services/mistake-bank.models';
import { clearExamStudyToolsState } from '../../../../shared/utils/exam-study-tools.util';

@Component({
  selector: 'app-mistake-retake-runner',
  standalone: true,
  imports: [
    CommonModule,
    AppIconComponent,
    MathFormulaComponent,
    ExamQuestionCardComponent,
    GraphCalculatorModalComponent
  ],
  templateUrl: './mistake-retake-runner.component.html',
  styleUrl: './mistake-retake-runner.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class MistakeRetakeRunnerComponent {
  readonly langService = inject(LangService);
  private readonly mistakeBankService = inject(MistakeBankService);

  readonly session = input.required<IMistakePracticeSessionResponse>();
  readonly closed = output<{ didSubmit: boolean }>();

  readonly activeIdx = signal<number>(0);
  readonly selectedMcqAnswers = signal<Record<string, number>>({});
  readonly textAnswers = signal<Record<string, string>>({});
  readonly essaySelfChecks = signal<Record<string, boolean>>({});
  readonly isSubmitting = signal<boolean>(false);
  readonly submitError = signal<string>('');
  readonly retakeResult = signal<IMistakeRetakeSubmitResponse | null>(null);
  readonly isDesmosOpen = signal<boolean>(false);

  readonly questions = computed<IMistakePracticeQuestion[]>(() => this.session().questions || []);
  readonly totalQuestions = computed<number>(() => this.questions().length);
  readonly currentQuestion = computed<IMistakePracticeQuestion | null>(
    () => this.questions()[this.activeIdx()] ?? null
  );
  readonly hasDesmos = computed<boolean>(() =>
    this.questions().some((q) => q.graphCalculator === 'DESMOS')
  );
  readonly attemptToolsKey = computed<string>(() => `mistake_retake_${this.session().sessionId}`);

  readonly currentCardType = computed<ExamQuestionCardType>(() => {
    const q = this.currentQuestion();
    if (!q) return 'MCQ';
    if (q.questionType === 'INPUT_TEXT') return 'INPUT_TEXT';
    if (q.questionType === 'ESSAY_PHOTO') return 'ESSAY_PHOTO';
    return 'MCQ';
  });

  readonly currentOptions = computed<IExamQuestionOption[]>(() => {
    const q = this.currentQuestion();
    if (!q) return [];
    return (q.options || []).map((text, idx) => ({
      optionIndex: idx,
      text,
      ...(q.optionImageUrls?.[idx] ? { imageUrl: q.optionImageUrls[idx] } : {})
    }));
  });

  readonly answeredCount = computed<number>(() =>
    this.questions().filter((q) => this.isQuestionAnswered(q)).length
  );

  isQuestionAnswered(q: IMistakePracticeQuestion): boolean {
    if (q.questionType === 'MCQ') {
      return this.selectedMcqAnswers()[q.questionId] !== undefined;
    }
    if (q.questionType === 'INPUT_TEXT') {
      return Boolean((this.textAnswers()[q.questionId] || '').trim());
    }
    return (
      this.essaySelfChecks()[q.questionId] !== undefined ||
      Boolean((this.textAnswers()[q.questionId] || '').trim())
    );
  }

  selectMcqOption(optionIndex: number): void {
    const q = this.currentQuestion();
    if (!q) return;
    this.submitError.set('');
    this.selectedMcqAnswers.update((prev) => ({ ...prev, [q.questionId]: optionIndex }));
  }

  clearMcqOption(): void {
    const q = this.currentQuestion();
    if (!q) return;
    this.selectedMcqAnswers.update((prev) => {
      const next = { ...prev };
      delete next[q.questionId];
      return next;
    });
  }

  onTextChanged(questionId: string, val: string): void {
    this.submitError.set('');
    this.textAnswers.update((prev) => ({ ...prev, [questionId]: val }));
  }

  setEssaySelfCheck(questionId: string, mastered: boolean): void {
    this.submitError.set('');
    this.essaySelfChecks.update((prev) => ({ ...prev, [questionId]: mastered }));
  }

  prevQuestion(): void {
    if (this.activeIdx() > 0) this.activeIdx.update((i) => i - 1);
  }

  nextQuestion(): void {
    if (this.activeIdx() < this.totalQuestions() - 1) this.activeIdx.update((i) => i + 1);
  }

  jumpToQuestion(idx: number): void {
    if (idx >= 0 && idx < this.totalQuestions()) this.activeIdx.set(idx);
  }

  getOptionLetter(index: number | null): string {
    if (index === null || index < 0) return '—';
    return ['A', 'B', 'C', 'D', 'E', 'F'][index] || String(index + 1);
  }

  submitRetake(): void {
    if (this.isSubmitting()) return;
    const answers: IRetakeAnswerSubmission[] = this.questions().map((q) => {
      if (q.questionType === 'MCQ') {
        return {
          mistake_id: q.mistakeId,
          assessment_id: q.assessmentId,
          question_id: q.questionId,
          selected_option_index: this.selectedMcqAnswers()[q.questionId] ?? null
        };
      }
      if (q.questionType === 'INPUT_TEXT') {
        return {
          mistake_id: q.mistakeId,
          assessment_id: q.assessmentId,
          question_id: q.questionId,
          text_answer: (this.textAnswers()[q.questionId] || '').trim()
        };
      }
      return {
        mistake_id: q.mistakeId,
        assessment_id: q.assessmentId,
        question_id: q.questionId,
        text_answer: (this.textAnswers()[q.questionId] || '').trim(),
        self_marked_correct: Boolean(this.essaySelfChecks()[q.questionId])
      };
    });

    if (answers.length === 0) return;

    this.isSubmitting.set(true);
    this.submitError.set('');
    this.mistakeBankService.submitRetake(answers).subscribe({
      next: (res) => {
        clearExamStudyToolsState(this.attemptToolsKey());
        this.retakeResult.set(res);
        this.isSubmitting.set(false);
      },
      error: (err) => {
        this.isSubmitting.set(false);
        const msg =
          err?.error?.error?.message ||
          (this.langService.isArabic()
            ? 'تعذر تصحيح جلسة التدريب حالياً، يرجى المحاولة مرة أخرى.'
            : 'Unable to grade practice session right now. Please try again.');
        this.submitError.set(msg);
      }
    });
  }

  exitRunner(): void {
    clearExamStudyToolsState(this.attemptToolsKey());
    this.closed.emit({ didSubmit: Boolean(this.retakeResult()) });
  }
}
