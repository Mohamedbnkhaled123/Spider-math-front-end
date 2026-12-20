import { ChangeDetectionStrategy, Component, inject, output } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { AiExtractionMode } from '@core/models';
import { AppIconComponent, AppIconName } from '../../../../../shared/components/app-icon/app-icon.component';
import { LangService } from '../../../../../core/seo-theme-i18n/lang.service';
import { AiExtractionApiService } from '../services/ai-extraction-api.service';
import { AiExtractionWizardStore } from '../services/ai-extraction-wizard.store';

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

  onAnswerKeyFileSelected(event: Event): void {
    const inputEl = event.target as HTMLInputElement | null;
    const file = inputEl?.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) return;
    const mime: 'image/webp' | 'image/jpeg' | 'image/png' =
      file.type === 'image/png'
        ? 'image/png'
        : file.type === 'image/jpeg' || file.type === 'image/jpg'
          ? 'image/jpeg'
          : 'image/webp';
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      if (dataUrl) {
        this.extractionApi.answerKeyImageBase64.set(dataUrl);
        this.extractionApi.answerKeyMimeType.set(mime);
        this.extractionApi.answerKeyFileName.set(file.name);
        this.extractionApi.includeStepByStepSolutions.set(true);
      }
    };
    reader.readAsDataURL(file);
    if (inputEl) inputEl.value = '';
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
