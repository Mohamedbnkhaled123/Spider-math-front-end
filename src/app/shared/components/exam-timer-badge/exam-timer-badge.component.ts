import {
  Component,
  ChangeDetectionStrategy,
  input,
  output,
  inject
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { AppIconComponent } from '../app-icon/app-icon.component';
import { LangService } from '../../../core/seo-theme-i18n/lang.service';

export type ExamTimerUrgencyState = 'CALM' | 'WARNING' | 'ORANGE_WARNING' | 'CRITICAL' | 'EXPIRED';

@Component({
  selector: 'app-exam-timer-badge',
  standalone: true,
  imports: [CommonModule, AppIconComponent],
  templateUrl: './exam-timer-badge.component.html',
  styleUrl: './exam-timer-badge.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class ExamTimerBadgeComponent {
  readonly langService = inject(LangService);

  readonly formattedTime = input<string>('00:00');
  readonly urgencyState = input<ExamTimerUrgencyState>('CALM');
  readonly isVisible = input<boolean>(true);
  readonly allowToggle = input<boolean>(true);

  readonly visibilityToggled = output<boolean>();

  onToggleVisibility(): void {
    this.visibilityToggled.emit(!this.isVisible());
  }
}
