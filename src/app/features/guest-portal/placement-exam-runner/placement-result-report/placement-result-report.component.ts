import { Component, ChangeDetectionStrategy, inject, input, output } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import { AppIconComponent } from '../../../../shared/components/app-icon/app-icon.component';
import { LangService } from '../../../../core/seo-theme-i18n/lang.service';

export interface IPlacementFinalResult {
  readonly score: number;
  readonly maxScore: number;
  readonly percentage: number;
  readonly passed: boolean;
  readonly correctAnswersCount: number;
  readonly totalQuestions: number;
}

@Component({
  selector: 'app-placement-result-report',
  standalone: true,
  imports: [CommonModule, RouterLink, AppIconComponent],
  templateUrl: './placement-result-report.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class PlacementResultReportComponent {
  readonly langService = inject(LangService);

  readonly studentName = input.required<string>();
  readonly result = input.required<IPlacementFinalResult>();
  readonly encouragingPhrase = input<string>('');

  readonly openCelebrationRequested = output<void>();
  readonly openEncouragementRequested = output<void>();
  readonly retakeRequested = output<void>();
}
