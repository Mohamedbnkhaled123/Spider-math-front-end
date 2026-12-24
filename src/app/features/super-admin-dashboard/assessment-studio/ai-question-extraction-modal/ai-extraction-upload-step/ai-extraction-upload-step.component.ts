import { ChangeDetectionStrategy, Component, inject, output } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { AppIconComponent } from '../../../../../shared/components/app-icon/app-icon.component';
import { LangService } from '../../../../../core/seo-theme-i18n/lang.service';
import { AiExtractionApiService } from '../services/ai-extraction-api.service';
import { AiExtractionWizardStore } from '../services/ai-extraction-wizard.store';
import { getCloudFileReadErrorMessage } from '../services/ai-extraction-staging-actions.helper';
import { computeSourceFileFingerprint } from '../services/ai-extraction-answer-key.helper';
import { AiExtractionAnswerKeyPanelComponent } from '../ai-extraction-answer-key-panel/ai-extraction-answer-key-panel.component';

import type { ExtractionModeOption } from './ai-extraction-upload-step.models';

@Component({
  selector: 'app-ai-extraction-upload-step',
  standalone: true,
  imports: [CommonModule, FormsModule, AppIconComponent, AiExtractionAnswerKeyPanelComponent],
  templateUrl: './ai-extraction-upload-step.component.html',
  styleUrl: './ai-extraction-upload-step.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class AiExtractionUploadStepComponent {
  readonly langService = inject(LangService);
  readonly store = inject(AiExtractionWizardStore);
  readonly extractionApi = inject(AiExtractionApiService);

  readonly isReadingAnswerKey = this.extractionApi.isReadingAnswerKey;
  readonly answerKeyError = this.extractionApi.answerKeyError;

  clearAnswerKeySelection(): void {
    this.extractionApi.clearAnswerKey();
  }

  async onAnswerKeyFileSelected(event: Event): Promise<void> {
    const inputEl = event.target as HTMLInputElement | null;
    const rawFile = inputEl?.files?.[0];
    if (inputEl) inputEl.value = '';
    if (!rawFile) return;

    const isAr = this.langService.isArabic();
    await this.extractionApi.attachAnswerKeyFile(
      rawFile,
      isAr,
      this.store.fileCloud,
      this.store.getEffectiveAssessmentId(),
      this.store.fileName(),
      getCloudFileReadErrorMessage(isAr),
      computeSourceFileFingerprint(this.store.uploadedFile())
    );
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
