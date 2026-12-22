import { ChangeDetectionStrategy, Component, inject, output, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { AiExtractionMode } from '@core/models';
import { AppIconComponent, AppIconName } from '../../../../../shared/components/app-icon/app-icon.component';
import { LangService } from '../../../../../core/seo-theme-i18n/lang.service';
import { AiExtractionApiService } from '../services/ai-extraction-api.service';
import { AiExtractionWizardStore } from '../services/ai-extraction-wizard.store';
import { getCloudFileReadErrorMessage } from '../services/ai-extraction-staging-actions.helper';

const MAX_ANSWER_KEY_PDF_BYTES = 2.5 * 1024 * 1024;
const MAX_ANSWER_KEY_IMAGE_DATA_URL_LEN = 4_000_000;

interface ExtractionModeOption {
  readonly code: AiExtractionMode;
  readonly titleAr: string;
  readonly titleEn: string;
  readonly badgeAr?: string;
  readonly badgeEn?: string;
  readonly badgeClass?: string;
  readonly descAr: string;
  readonly descEn: string;
  readonly footerIcon: AppIconName;
  readonly footerAr: string;
  readonly footerEn: string;
  readonly footerTextClass: string;
  readonly activeClasses: string;
}

@Component({
  selector: 'app-ai-extraction-upload-step',
  standalone: true,
  imports: [CommonModule, FormsModule, AppIconComponent],
  templateUrl: './ai-extraction-upload-step.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class AiExtractionUploadStepComponent {
  readonly langService = inject(LangService);
  readonly store = inject(AiExtractionWizardStore);
  readonly extractionApi = inject(AiExtractionApiService);

  readonly isReadingAnswerKey = signal<boolean>(false);
  readonly answerKeyError = signal<string | null>(null);

  clearAnswerKeySelection(): void {
    this.answerKeyError.set(null);
    this.extractionApi.clearAnswerKey();
  }

  private buildPdfTooLargeError(isAr: boolean): string {
    return isAr
      ? 'حجم ملف PDF لنموذج الإجابة يتجاوز الحد المسموح (2.5 ميجابايت). يرجى ضغط الملف أو إرفاق صورة لصفحة الإجابة.'
      : 'Answer key PDF exceeds the 2.5 MB limit. Please compress it or attach an image of the answer page.';
  }

  async onAnswerKeyFileSelected(event: Event): Promise<void> {
    const inputEl = event.target as HTMLInputElement | null;
    const rawFile = inputEl?.files?.[0];
    if (inputEl) inputEl.value = '';
    if (!rawFile) return;

    const isAr = this.langService.isArabic();
    this.answerKeyError.set(null);

    const rawMime = (rawFile.type || '').toLowerCase();
    const rawName = (rawFile.name || '').toLowerCase();
    const looksLikePdf = rawMime === 'application/pdf' || rawName.endsWith('.pdf');
    if (looksLikePdf && rawFile.size > MAX_ANSWER_KEY_PDF_BYTES) {
      this.answerKeyError.set(this.buildPdfTooLargeError(isAr));
      return;
    }

    this.isReadingAnswerKey.set(true);

    try {
      const [file] = await this.store.fileCloud.materializeUserFiles([rawFile]);
      const mime = (file.type || '').toLowerCase();
      const lowerName = (file.name || '').toLowerCase();
      const isPdf = mime === 'application/pdf' || lowerName.endsWith('.pdf');
      const isImage =
        mime.startsWith('image/') || /\.(png|jpe?g|webp|bmp|gif)$/i.test(lowerName);

      if (isPdf) {
        if (file.size > MAX_ANSWER_KEY_PDF_BYTES) {
          this.answerKeyError.set(this.buildPdfTooLargeError(isAr));
          return;
        }
        const dataUrl = await this.store.fileCloud.readBlobAsDataUrl(file);
        if (!dataUrl || dataUrl.length < 20) {
          throw new Error('EMPTY_ANSWER_KEY_PDF');
        }
        this.extractionApi.answerKeyImageBase64.set(dataUrl);
        this.extractionApi.answerKeyMimeType.set('application/pdf');
        this.extractionApi.answerKeyFileName.set(file.name);
        this.extractionApi.includeStepByStepSolutions.set(true);
        return;
      }

      if (isImage) {
        const rendered = await this.store.fileCloud.loadImageFileToCanvas(file);
        let optimized = this.extractionApi.getOptimizedAiBase64(
          rendered.canvas,
          rendered.dataUrl,
          1800,
          0.85
        );
        if (optimized.length > MAX_ANSWER_KEY_IMAGE_DATA_URL_LEN) {
          optimized = this.extractionApi.getOptimizedAiBase64(
            rendered.canvas,
            rendered.dataUrl,
            1400,
            0.72
          );
        }
        if (!optimized || optimized.length < 20) {
          throw new Error('INVALID_ANSWER_KEY_IMAGE');
        }
        this.extractionApi.answerKeyImageBase64.set(optimized);
        this.extractionApi.answerKeyMimeType.set('image/webp');
        this.extractionApi.answerKeyFileName.set(file.name);
        this.extractionApi.includeStepByStepSolutions.set(true);
        return;
      }

      this.answerKeyError.set(
        isAr
          ? 'يرجى اختيار ملف PDF أو صورة صالحة لنموذج الإجابة.'
          : 'Please choose a valid PDF file or image for the answer key.'
      );
    } catch {
      this.answerKeyError.set(getCloudFileReadErrorMessage(isAr));
    } finally {
      this.isReadingAnswerKey.set(false);
    }
  }

  readonly dragOverEvent = output<DragEvent>();
  readonly dragLeaveEvent = output<DragEvent>();
  readonly fileDroppedEvent = output<DragEvent>();
  readonly fileInputChangedEvent = output<Event>();
  readonly customApiKeyChange = output<string>();
  readonly continueRequested = output<void>();

  readonly modeOptions: readonly ExtractionModeOption[] = [
    {
      code: 'SMART_HYBRID',
      titleAr: 'النمط الهجين الذكي',
      titleEn: 'Smart Hybrid',
      badgeAr: 'موصى به',
      badgeEn: 'Recommended',
      badgeClass: 'bg-amber-500/20 text-amber-500',
      descAr: 'استخراج النصوص والمعادلات الرياضية مع قص تلقائي للرسومات.',
      descEn: 'Extracts text and math formulas with auto-cropped diagrams.',
      footerIcon: 'check',
      footerAr: 'معادلات رياضية ورسومات',
      footerEn: 'Math Formulas + Diagrams',
      footerTextClass: 'text-amber-500',
      activeClasses: 'border-amber-500 bg-amber-500/10 ring-2 ring-amber-500/20'
    },
    {
      code: 'TEXT_LATEX_ONLY',
      titleAr: 'نصوص ومعادلات فقط',
      titleEn: 'Text & Math Only',
      descAr: 'للجبر والمعادلات دون رسومات.',
      descEn: 'For equations without diagrams.',
      footerIcon: 'calculator',
      footerAr: 'نصوص وخيارات رياضية',
      footerEn: 'Text & Math Options',
      footerTextClass: 'text-brand-primary',
      activeClasses: 'border-brand-primary bg-brand-primary/10 ring-2 ring-brand-primary/20'
    },
    {
      code: 'FULL_IMAGE_CROP',
      titleAr: 'قص السؤال كصورة كاملة',
      titleEn: 'Full Question Image',
      descAr: 'قص السؤال بالكامل كصورة عالية الدقة دون كتابة نصه.',
      descEn: 'Crops the entire question as a high-res image without transcribing text.',
      footerIcon: 'image',
      footerAr: 'صور مقصوصة بالكامل',
      footerEn: 'Full Image Cards',
      footerTextClass: 'text-cyan-600',
      activeClasses: 'border-cyan-500 bg-cyan-500/10 ring-2 ring-cyan-500/20'
    },
    {
      code: 'MANUAL_CROP',
      titleAr: 'القص اليدوي',
      titleEn: 'Manual Crop',
      badgeAr: 'بدون AI',
      badgeEn: 'No AI',
      badgeClass: 'bg-emerald-500/20 text-emerald-500',
      descAr: 'رفع ملف وقص الأسئلة والمسائل يدوياً بدقة تامة.',
      descEn: 'Upload file and manually crop questions with precision.',
      footerIcon: 'image',
      footerAr: 'قص يدوي مباشر',
      footerEn: 'Direct Manual Crop',
      footerTextClass: 'text-emerald-500',
      activeClasses: 'border-emerald-500 bg-emerald-500/10 ring-2 ring-emerald-500/20'
    }
  ];
}
