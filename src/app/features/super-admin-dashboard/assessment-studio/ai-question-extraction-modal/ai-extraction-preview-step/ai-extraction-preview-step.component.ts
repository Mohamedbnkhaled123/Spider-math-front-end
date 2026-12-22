import { ChangeDetectionStrategy, Component, inject, input, output, viewChild } from '@angular/core';
import { CommonModule } from '@angular/common';
import { PageScopeMode } from '@core/models';
import { AppIconComponent } from '../../../../../shared/components/app-icon/app-icon.component';
import { PdfPageViewerComponent } from '../../../../../shared/components/pdf-page-viewer/pdf-page-viewer.component';
import { IPdfPageRenderEvent } from '../../../../../shared/components/pdf-page-viewer/pdf-page-viewer.models';
import { LangService } from '../../../../../core/seo-theme-i18n/lang.service';
import { AiExtractionWizardStore } from '../services/ai-extraction-wizard.store';

@Component({
  selector: 'app-ai-extraction-preview-step',
  standalone: true,
  imports: [CommonModule, AppIconComponent, PdfPageViewerComponent],
  templateUrl: './ai-extraction-preview-step.component.html',
  styleUrl: './ai-extraction-preview-step.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class AiExtractionPreviewStepComponent {
  readonly langService = inject(LangService);
  readonly store = inject(AiExtractionWizardStore);
  readonly pdfViewer = viewChild<PdfPageViewerComponent>(PdfPageViewerComponent);

  readonly isMultiModule = input<boolean>(false);

  readonly changeFileRequested = output<void>();
  readonly manualSliceRequested = output<void>();
  readonly startAiExtractionRequested = output<void>();
  readonly targetModuleChange = output<1 | 2>();
  readonly pageScopeModeChange = output<PageScopeMode>();
  readonly startPageInput = output<string>();
  readonly startPageCommitted = output<{ value: string; inputEl?: HTMLInputElement }>();
  readonly endPageInput = output<string>();
  readonly endPageCommitted = output<{ value: string; inputEl?: HTMLInputElement }>();
  readonly retryRemoteDownload = output<void>();
  readonly pdfPageRendered = output<IPdfPageRenderEvent>();
  readonly pdfPageChanged = output<number>();
  readonly imagePageChange = output<number>();

  getModeLabel(): string {
    const mode = this.store.extractionMode();
    if (this.langService.isArabic()) {
      if (mode === 'SMART_HYBRID') return 'النمط الهجين';
      if (mode === 'TEXT_LATEX_ONLY') return 'نصوص ومعادلات';
      if (mode === 'MANUAL_CROP') return 'القص اليدوي';
      return 'قص كامل';
    }
    if (mode === 'SMART_HYBRID') return 'Smart Hybrid';
    if (mode === 'TEXT_LATEX_ONLY') return 'Text & Formulas';
    if (mode === 'MANUAL_CROP') return 'Manual Crop';
    return 'Full Image';
  }
}
