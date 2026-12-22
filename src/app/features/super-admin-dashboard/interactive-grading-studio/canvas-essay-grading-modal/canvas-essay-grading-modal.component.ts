import { ChangeDetectionStrategy, Component, inject, input, output } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { AppIconComponent } from '../../../../shared/components/app-icon/app-icon.component';
import { MathFormulaComponent } from '../../../../shared/components/math-formula/math-formula.component';
import { LangService } from '../../../../core/seo-theme-i18n/lang.service';
import {
  PendingEssayGrading,
  getAssessmentTypeBadge
} from '../interactive-grading-studio.models';

@Component({
  selector: 'app-canvas-essay-grading-modal',
  standalone: true,
  imports: [CommonModule, FormsModule, AppIconComponent, MathFormulaComponent],
  templateUrl: './canvas-essay-grading-modal.component.html',
  styleUrl: './canvas-essay-grading-modal.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class CanvasEssayGradingModalComponent {
  readonly langService = inject(LangService);

  readonly isOpen = input.required<boolean>();
  readonly item = input<PendingEssayGrading | null>(null);
  readonly canvasZoom = input.required<number>();
  readonly canvasRotation = input.required<number>();
  readonly panX = input.required<number>();
  readonly panY = input.required<number>();
  readonly isSubmitting = input<boolean>(false);

  readonly closeRequested = output<void>();
  readonly zoomInRequested = output<void>();
  readonly zoomOutRequested = output<void>();
  readonly rotateRequested = output<void>();
  readonly resetViewRequested = output<void>();
  readonly panMouseDown = output<MouseEvent>();
  readonly panMouseMove = output<MouseEvent>();
  readonly panMouseUp = output<void>();
  readonly addMistakeRequested = output<void>();
  readonly removeMistakeRequested = output<number>();
  readonly publishRequested = output<void>();
  readonly draftChanged = output<void>();

  getTypeBadge(type?: 'QUIZ' | 'EXAM' | 'HOMEWORK') {
    return getAssessmentTypeBadge(type, this.langService.isArabic());
  }
}
