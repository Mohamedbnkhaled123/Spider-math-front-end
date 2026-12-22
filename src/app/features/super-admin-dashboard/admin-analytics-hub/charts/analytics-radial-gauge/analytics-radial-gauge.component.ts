import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { CommonModule } from '@angular/common';

@Component({
  selector: 'app-analytics-radial-gauge',
  standalone: true,
  imports: [CommonModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './analytics-radial-gauge.component.html',
  styleUrl: './analytics-radial-gauge.component.scss'
})
export class AnalyticsRadialGaugeComponent {
  readonly valuePct = input.required<number>();
  readonly valueLabel = input<string>('');
  readonly primaryLegendLabel = input<string>('');
  readonly secondaryLegendLabel = input<string>('');
  readonly ariaLabel = input<string>('Drop-off radial gauge');

  private readonly semiCircumference = Math.PI * 86;

  readonly clampedValue = computed(() =>
    Math.max(0, Math.min(100, Math.round(this.valuePct() || 0)))
  );

  readonly engagedPct = computed(() => Math.max(0, 100 - this.clampedValue()));

  readonly gaugeColor = computed(() => {
    const val = this.clampedValue();
    if (val >= 60) return 'var(--color-danger)';
    if (val >= 35) return 'var(--color-warning)';
    return 'var(--color-brand-primary)';
  });

  readonly bounceDashArray = computed(() => {
    const len = (this.clampedValue() / 100) * this.semiCircumference;
    return `${len.toFixed(2)} ${this.semiCircumference.toFixed(2)}`;
  });

  readonly engagedDashArray = computed(() => {
    return `${this.semiCircumference.toFixed(2)} ${this.semiCircumference.toFixed(2)}`;
  });

  readonly indicatorPoint = computed(() => {
    const angleRad = Math.PI * (1 - this.clampedValue() / 100);
    const x = 110 + 86 * Math.cos(angleRad);
    const y = 108 - 86 * Math.sin(angleRad);
    return { x: x.toFixed(1), y: y.toFixed(1) };
  });
}
