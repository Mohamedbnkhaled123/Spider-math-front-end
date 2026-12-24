import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { AppIconComponent } from '../../../../../shared/components/app-icon/app-icon.component';
import { LangService } from '../../../../../core/seo-theme-i18n/lang.service';
import { AiExtractionApiService } from '../services/ai-extraction-api.service';
import { AiExtractionWizardStore } from '../services/ai-extraction-wizard.store';
import { getCloudFileReadErrorMessage } from '../services/ai-extraction-staging-actions.helper';
import { computeSourceFileFingerprint } from '../services/ai-extraction-answer-key.helper';

export type AnswerKeyPanelVariant = 'full' | 'dropzone' | 'options' | 'compact';

@Component({
  selector: 'app-ai-extraction-answer-key-panel',
  standalone: true,
  imports: [CommonModule, AppIconComponent],
  templateUrl: './ai-extraction-answer-key-panel.component.html',
  styleUrl: './ai-extraction-answer-key-panel.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class AiExtractionAnswerKeyPanelComponent {
  readonly langService = inject(LangService);
  readonly store = inject(AiExtractionWizardStore);
  readonly extractionApi = inject(AiExtractionApiService);

  readonly compact = input<boolean>(false);
  readonly variant = input<AnswerKeyPanelVariant>('full');
  readonly isDragging = signal<boolean>(false);

  readonly resolvedVariant = computed<AnswerKeyPanelVariant>(() =>
    this.compact() ? 'compact' : this.variant()
  );

  readonly pageNumbers = computed(() => {
    const total = this.extractionApi.answerKeyTotalPages();
    return total > 1 ? Array.from({ length: total }, (_, idx) => idx + 1) : [];
  });

  readonly selectedPageSelectValue = computed(() => {
    const sel = this.extractionApi.answerKeySelectedPage();
    return sel === 'ALL' ? 'ALL' : String(sel);
  });

  clearAnswerKeySelection(): void {
    this.extractionApi.clearAnswerKey();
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
    await this.attachAnswerKeyRawFile(rawFile);
  }

  async onAnswerKeyFileSelected(event: Event): Promise<void> {
    const inputEl = event.target as HTMLInputElement | null;
    const rawFile = inputEl?.files?.[0];
    if (inputEl) inputEl.value = '';
    if (!rawFile) return;
    await this.attachAnswerKeyRawFile(rawFile);
  }

  private async attachAnswerKeyRawFile(rawFile: File): Promise<void> {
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

  async onAnswerKeyPageSelectChanged(rawValue: string): Promise<void> {
    const isAr = this.langService.isArabic();
    if (rawValue === 'ALL') {
      await this.extractionApi.selectAnswerKeyPage('ALL', isAr);
      return;
    }
    const pageNum = parseInt(rawValue, 10);
    if (!Number.isNaN(pageNum) && pageNum >= 1) {
      await this.extractionApi.selectAnswerKeyPage(pageNum, isAr);
    }
  }
}
