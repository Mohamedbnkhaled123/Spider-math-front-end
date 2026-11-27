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
  template: `
    <div class="flex items-center gap-1.5">
      @if (allowToggle()) {
        <button
          type="button"
          data-testid="exam-timer-toggle-btn"
          (click)="onToggleVisibility()"
          class="p-2 rounded-xl border border-surface-border bg-surface-card hover:bg-surface-secondary text-text-muted hover:text-text-primary transition-all shadow-sm cursor-pointer"
          [title]="isVisible() ? (langService.isArabic() ? 'إخفاء المؤقت' : 'Hide timer') : (langService.isArabic() ? 'إظهار المؤقت' : 'Show timer')"
          [attr.aria-label]="isVisible() ? (langService.isArabic() ? 'إخفاء المؤقت' : 'Hide timer') : (langService.isArabic() ? 'إظهار المؤقت' : 'Show timer')"
        >
          <app-icon [name]="isVisible() ? 'eye-off' : 'eye'" [size]="14" />
        </button>
      }

      @if (isVisible()) {
        <div
          data-testid="exam-timer-display"
          class="timer-badge px-3.5 py-2 rounded-xl border font-numeric font-black text-xs sm:text-sm flex items-center gap-2 shadow-sm transition-all duration-300"
          [class.border-surface-border]="urgencyState() === 'CALM'"
          [class.bg-surface-card]="urgencyState() === 'CALM'"
          [class.text-text-primary]="urgencyState() === 'CALM'"
          [class.border-amber-400]="urgencyState() === 'WARNING'"
          [class.bg-amber-400/10]="urgencyState() === 'WARNING'"
          [class.text-amber-500]="urgencyState() === 'WARNING'"
          [class.border-orange-500]="urgencyState() === 'ORANGE_WARNING'"
          [class.bg-orange-500/10]="urgencyState() === 'ORANGE_WARNING'"
          [class.text-orange-500]="urgencyState() === 'ORANGE_WARNING'"
          [class.border-rose-500]="urgencyState() === 'CRITICAL' || urgencyState() === 'EXPIRED'"
          [class.bg-rose-500/10]="urgencyState() === 'CRITICAL' || urgencyState() === 'EXPIRED'"
          [class.text-rose-500]="urgencyState() === 'CRITICAL' || urgencyState() === 'EXPIRED'"
          [class.animate-pulse]="urgencyState() === 'ORANGE_WARNING'"
          [class.animate-timer-urgency]="urgencyState() === 'CRITICAL'"
        >
          <app-icon name="clock" [size]="14" />
          <span dir="ltr">{{ formattedTime() }}</span>
        </div>
      } @else {
        <button
          type="button"
          data-testid="exam-timer-hidden-chip"
          (click)="onToggleVisibility()"
          class="px-2.5 py-2 rounded-xl border border-surface-border bg-surface-card/60 hover:bg-surface-card text-text-muted text-[11px] font-bold cursor-pointer transition-all flex items-center gap-1.5"
          [title]="langService.isArabic() ? 'إظهار المؤقت' : 'Show timer'"
        >
          <app-icon name="clock" [size]="12" />
          <span>{{ langService.isArabic() ? 'مخفي' : 'Hidden' }}</span>
        </button>
      }
    </div>
  `,
  styles: [`
    .animate-timer-urgency {
      animation: timerUrgencyPulse 1s ease-in-out infinite;
    }

    @keyframes timerUrgencyPulse {
      0%, 100% {
        border-color: rgba(239, 68, 68, 0.4);
        box-shadow: 0 0 0 rgba(239, 68, 68, 0);
      }
      50% {
        border-color: rgba(239, 68, 68, 0.95);
        box-shadow: 0 0 12px rgba(239, 68, 68, 0.45);
      }
    }
  `],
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
