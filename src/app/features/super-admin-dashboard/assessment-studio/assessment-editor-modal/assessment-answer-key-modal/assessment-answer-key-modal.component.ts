import {
  ChangeDetectionStrategy,
  Component,
  PLATFORM_ID,
  computed,
  effect,
  inject,
  input,
  model,
  output,
  signal,
  untracked
} from '@angular/core';
import { CommonModule, isPlatformBrowser } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { IAdminAssessmentQuestion } from '@core/models';
import { LangService } from '../../../../../core/seo-theme-i18n/lang.service';
import { AppIconComponent } from '../../../../../shared/components/app-icon/app-icon.component';
import { MathFormulaComponent } from '../../../../../shared/components/math-formula/math-formula.component';
import { AssessmentStudioService } from '../../services/assessment-studio.service';
import { AiExtractionFileCloudService } from '../../ai-question-extraction-modal/services/ai-extraction-file-cloud.service';
import {
  detectAnswerKeyPdfPageCount,
  detectImageMimeFromDataUrl,
  readAndValidateAnswerKeyFile,
  renderAnswerKeyPdfPageToDataUrl
} from '../../ai-question-extraction-modal/services/ai-extraction-answer-key.helper';
import { optimizeCanvasForAiPayload } from '../../ai-question-extraction-modal/services/ai-extraction-insertion.helper';
import {
  IAppliedAnswerKeyUpdate,
  IReviewableMatchedAnswer
} from './assessment-answer-key-modal.models';

const OPTION_LETTERS = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];

@Component({
  selector: 'app-assessment-answer-key-modal',
  standalone: true,
  imports: [CommonModule, FormsModule, AppIconComponent, MathFormulaComponent],
  templateUrl: './assessment-answer-key-modal.component.html',
  styleUrl: './assessment-answer-key-modal.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class AssessmentAnswerKeyModalComponent {
  readonly langService = inject(LangService);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly studioService = inject(AssessmentStudioService);
  private readonly fileCloud = inject(AiExtractionFileCloudService);

  private readonly optimizeForAnswerKey = (
    canvas: HTMLCanvasElement | null,
    fallbackDataUrl: string | null,
    maxDim?: number,
    quality?: number
  ): string =>
    optimizeCanvasForAiPayload(
      canvas,
      fallbackDataUrl,
      isPlatformBrowser(this.platformId),
      maxDim,
      quality
    );

  readonly isOpen = model<boolean>(false);
  readonly questions = input<readonly IAdminAssessmentQuestion[]>([]);
  readonly curriculum = input<string>('EGYPTIAN');
  readonly gradeLevel = input<string>('SEC_3');

  readonly answersApplied = output<readonly IAppliedAnswerKeyUpdate[]>();

  readonly isDragging = signal<boolean>(false);
  readonly fileName = signal<string | null>(null);
  readonly mimeType = signal<'image/webp' | 'image/jpeg' | 'image/png' | 'application/pdf'>('image/webp');
  readonly base64Data = signal<string | null>(null);
  readonly pdfFile = signal<File | null>(null);
  readonly pdfTotalPages = signal<number>(0);
  readonly selectedPdfPage = signal<'ALL' | number>('ALL');
  readonly renderedPageBase64 = signal<string | null>(null);

  readonly isReadingFile = signal<boolean>(false);
  readonly isRenderingPage = signal<boolean>(false);
  readonly isMatching = signal<boolean>(false);
  readonly errorMessage = signal<string | null>(null);
  readonly reviewItems = signal<readonly IReviewableMatchedAnswer[]>([]);

  readonly pageNumbers = computed<number[]>(() => {
    const total = this.pdfTotalPages();
    return total > 1 ? Array.from({ length: total }, (_, idx) => idx + 1) : [];
  });

  readonly selectedPageValue = computed<string>(() => {
    const sel = this.selectedPdfPage();
    return sel === 'ALL' ? 'ALL' : String(sel);
  });

  readonly matchedCount = computed<number>(
    () => this.reviewItems().filter((item) => item.matched).length
  );

  readonly checkedCount = computed<number>(
    () => this.reviewItems().filter((item) => item.matched && item.checked).length
  );

  readonly canRunMatch = computed<boolean>(
    () =>
      Boolean(this.base64Data()) &&
      this.questions().length > 0 &&
      !this.isReadingFile() &&
      !this.isRenderingPage() &&
      !this.isMatching()
  );

  constructor() {
    effect(() => {
      if (!this.isOpen()) {
        untracked(() => this.resetState());
      }
    });
  }

  close(): void {
    if (this.isMatching()) return;
    this.isOpen.set(false);
  }

  resetState(): void {
    this.isDragging.set(false);
    this.fileName.set(null);
    this.mimeType.set('image/webp');
    this.base64Data.set(null);
    this.pdfFile.set(null);
    this.pdfTotalPages.set(0);
    this.selectedPdfPage.set('ALL');
    this.renderedPageBase64.set(null);
    this.isReadingFile.set(false);
    this.isRenderingPage.set(false);
    this.isMatching.set(false);
    this.errorMessage.set(null);
    this.reviewItems.set([]);
  }

  clearFile(): void {
    this.fileName.set(null);
    this.base64Data.set(null);
    this.pdfFile.set(null);
    this.pdfTotalPages.set(0);
    this.selectedPdfPage.set('ALL');
    this.renderedPageBase64.set(null);
    this.errorMessage.set(null);
    this.reviewItems.set([]);
  }

  onDragOver(event: DragEvent): void {
    event.preventDefault();
    event.stopPropagation();
    this.isDragging.set(true);
  }

  onDragLeave(event: DragEvent): void {
    event.preventDefault();
    event.stopPropagation();
    this.isDragging.set(false);
  }

  async onFileDropped(event: DragEvent): Promise<void> {
    event.preventDefault();
    event.stopPropagation();
    this.isDragging.set(false);
    const rawFile = event.dataTransfer?.files?.[0];
    if (!rawFile) return;
    await this.processSelectedFile(rawFile);
  }

  async onFileSelected(event: Event): Promise<void> {
    const inputEl = event.target as HTMLInputElement | null;
    const rawFile = inputEl?.files?.[0];
    if (inputEl) inputEl.value = '';
    if (!rawFile) return;
    await this.processSelectedFile(rawFile);
  }

  private async processSelectedFile(rawFile: File): Promise<void> {
    const isAr = this.langService.isArabic();
    this.isReadingFile.set(true);
    this.errorMessage.set(null);
    this.reviewItems.set([]);

    try {
      const res = await readAndValidateAnswerKeyFile({
        rawFile,
        isArabic: isAr,
        fileCloud: this.fileCloud,
        optimizeFn: this.optimizeForAnswerKey
      });

      if (res.kind === 'error') {
        this.errorMessage.set(res.message);
        return;
      }

      if (res.kind === 'pdf') {
        this.fileName.set(res.fileName);
        this.mimeType.set('application/pdf');
        this.base64Data.set(res.dataUrl);
        this.pdfFile.set(res.file);
        this.selectedPdfPage.set('ALL');
        this.renderedPageBase64.set(null);
        const totalPages = await detectAnswerKeyPdfPageCount(res.file);
        this.pdfTotalPages.set(totalPages);
      } else {
        this.fileName.set(res.fileName);
        this.mimeType.set(detectImageMimeFromDataUrl(res.dataUrl));
        this.base64Data.set(res.dataUrl);
        this.pdfFile.set(null);
        this.pdfTotalPages.set(0);
        this.selectedPdfPage.set('ALL');
        this.renderedPageBase64.set(null);
      }
    } catch {
      this.errorMessage.set(
        isAr
          ? 'تعذر قراءة ملف نموذج الإجابة. يرجى اختيار ملف PDF أو صورة صالحة.'
          : 'Failed to read answer key file. Please select a valid PDF or image.'
      );
    } finally {
      this.isReadingFile.set(false);
    }
  }

  async onPdfPageChanged(rawValue: string): Promise<void> {
    if (rawValue === 'ALL') {
      this.selectedPdfPage.set('ALL');
      this.renderedPageBase64.set(null);
      return;
    }

    const pageNum = parseInt(rawValue, 10);
    const file = this.pdfFile();
    if (Number.isNaN(pageNum) || pageNum < 1 || !file) return;

    this.selectedPdfPage.set(pageNum);
    this.isRenderingPage.set(true);
    this.errorMessage.set(null);
    try {
      const rendered = await renderAnswerKeyPdfPageToDataUrl(
        file,
        pageNum,
        this.optimizeForAnswerKey
      );
      if (rendered) {
        this.renderedPageBase64.set(rendered);
      } else {
        this.selectedPdfPage.set('ALL');
        this.renderedPageBase64.set(null);
        this.errorMessage.set(
          this.langService.isArabic()
            ? 'تعذر تحويل صفحة نموذج الإجابة. سيتم استخدام الملف بالكامل.'
            : 'Could not render answer key page. Using full PDF instead.'
        );
      }
    } finally {
      this.isRenderingPage.set(false);
    }
  }

  async runAnswerKeyMatch(): Promise<void> {
    if (!this.canRunMatch()) return;
    const isAr = this.langService.isArabic();
    const qs = this.questions();
    const useRenderedPage =
      this.mimeType() === 'application/pdf' &&
      this.selectedPdfPage() !== 'ALL' &&
      Boolean(this.renderedPageBase64());

    const payloadBase64 = useRenderedPage ? this.renderedPageBase64()! : this.base64Data()!;
    const payloadMime = useRenderedPage
      ? detectImageMimeFromDataUrl(payloadBase64)
      : this.mimeType();

    this.isMatching.set(true);
    this.errorMessage.set(null);

    try {
      const response = await firstValueFrom(
        this.studioService.matchAnswerKeyToExistingQuestions({
          answerKeyImageBase64: payloadBase64,
          answerKeyMimeType: payloadMime,
          curriculum: this.curriculum(),
          gradeLevel: this.gradeLevel(),
          questions: qs.map((q, idx) => ({
            questionId: q.id,
            order: q.order || idx + 1,
            questionType: q.type,
            questionText: q.textAr || '',
            options: q.type === 'MCQ' ? (q.options || []) : []
          }))
        })
      );

      const matchesById = new Map(response.matches.map((m) => [m.questionId, m]));
      const built: IReviewableMatchedAnswer[] = qs.map((q, idx) => {
        const match = matchesById.get(q.id);
        return {
          questionId: q.id,
          order: q.order || idx + 1,
          questionType: q.type,
          questionText: q.textAr || '',
          options: q.options || [],
          matched: Boolean(match?.matched),
          checked: Boolean(match?.matched),
          correctOptionIndex: match?.correct_option_index,
          acceptedAnswers: match?.accepted_answers,
          modelAnswerText: match?.model_answer_text,
          answerKeyValue: match?.answer_key_value
        };
      });

      this.reviewItems.set(built);
      if (built.every((item) => !item.matched)) {
        this.errorMessage.set(
          isAr
            ? 'لم يتم العثور على إجابات مطابقة لأرقام الأسئلة في هذا الملف. تأكدي من اختيار الصفحة الصحيحة لنموذج الإجابة.'
            : 'No matching answers found for the saved question numbers. Please verify the selected answer key page.'
        );
      }
    } catch (err) {
      this.errorMessage.set(
        this.studioService.extractHttpError(
          err,
          isAr
            ? 'تعذر مطابقة نموذج الإجابة حالياً. يرجى المحاولة مرة أخرى.'
            : 'Could not match the answer key right now. Please try again.',
          isAr
        )
      );
    } finally {
      this.isMatching.set(false);
    }
  }

  toggleItemChecked(questionId: string): void {
    this.reviewItems.update((list) =>
      list.map((item) =>
        item.questionId === questionId && item.matched
          ? { ...item, checked: !item.checked }
          : item
      )
    );
  }

  toggleAllMatched(checked: boolean): void {
    this.reviewItems.update((list) =>
      list.map((item) => (item.matched ? { ...item, checked } : item))
    );
  }

  getOptionLetter(index: number | undefined): string {
    if (index === undefined || index < 0) return '—';
    return OPTION_LETTERS[index] || String(index + 1);
  }

  applySelectedAnswers(): void {
    const updates: IAppliedAnswerKeyUpdate[] = this.reviewItems()
      .filter((item) => item.matched && item.checked)
      .map((item) => ({
        questionId: item.questionId,
        ...(item.questionType === 'MCQ' && item.correctOptionIndex !== undefined
          ? { correctOptionIndex: item.correctOptionIndex }
          : {}),
        ...(item.questionType === 'INPUT_TEXT' && item.acceptedAnswers?.length
          ? { acceptedAnswers: item.acceptedAnswers }
          : {}),
        ...(item.modelAnswerText ? { explanationAr: item.modelAnswerText } : {})
      }));

    if (updates.length === 0) return;
    this.answersApplied.emit(updates);
    this.isOpen.set(false);
  }
}
