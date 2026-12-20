import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { CommonModule } from '@angular/common';

@Component({
  selector: 'app-analytics-radial-gauge',
  standalone: true,
  imports: [CommonModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="flex flex-col items-center space-y-2" data-testid="landing-bounce-gauge">
      <div class="relative w-full max-w-[210px]">
        <svg
          viewBox="0 0 220 128"
          class="w-full h-auto overflow-visible"
          role="img"
          [attr.aria-label]="ariaLabel()"
        >
          <!-- Background 180-degree Track -->
          <path
            d="M 24 108 A 86 86 0 0 1 196 108"
            fill="none"
            stroke="var(--surface-border)"
            stroke-opacity="0.35"
            stroke-width="16"
            stroke-linecap="round"
          />

          <!-- Engaged Portion Arc (Left/Start Segment) -->
          @if (engagedPct() > 0) {
            <path
              d="M 24 108 A 86 86 0 0 1 196 108"
              fill="none"
              stroke="var(--color-success)"
              stroke-opacity="0.35"
              stroke-width="16"
              stroke-linecap="round"
              [attr.stroke-dasharray]="engagedDashArray()"
            />
          }

          <!-- Drop-off / Bounce Portion Arc -->
          @if (clampedValue() > 0) {
            <path
              d="M 24 108 A 86 86 0 0 1 196 108"
              fill="none"
              [attr.stroke]="gaugeColor()"
              stroke-width="16"
              stroke-linecap="round"
              [attr.stroke-dasharray]="bounceDashArray()"
              class="transition-[stroke-dasharray] duration-300"
            />
          }

          <!-- Precision Instrument Ticks (0%, 50%, 100%) -->
          <line x1="24" y1="120" x2="24" y2="124" stroke="var(--text-muted)" stroke-opacity="0.55" stroke-width="1.25" />
          <line x1="110" y1="10" x2="110" y2="15" stroke="var(--text-muted)" stroke-opacity="0.55" stroke-width="1.25" />
          <line x1="196" y1="120" x2="196" y2="124" stroke="var(--text-muted)" stroke-opacity="0.55" stroke-width="1.25" />

          <!-- Needle Indicator Dot -->
          <circle
            [attr.cx]="indicatorPoint().x"
            [attr.cy]="indicatorPoint().y"
            r="6"
            fill="var(--surface-bg-primary)"
            [attr.stroke]="gaugeColor()"
            stroke-width="3"
          />

          <!-- Center Metric Value -->
          <text
            x="110"
            y="88"
            text-anchor="middle"
            fill="var(--text-primary)"
            font-size="28"
            font-weight="600"
            class="font-numeric"
          >
            {{ clampedValue() }}%
          </text>
          <text
            x="110"
            y="107"
            text-anchor="middle"
            fill="var(--text-muted)"
            font-size="11"
          >
            {{ valueLabel() }}
          </text>
        </svg>
      </div>

      <!-- Engaged vs Bounce Quick Legend -->
      <div class="w-full flex items-center justify-between gap-2 text-xs px-1">
        <span class="inline-flex items-center gap-1.5 text-text-secondary">
          <span class="w-2 h-2 rounded-full" [style.background-color]="gaugeColor()" aria-hidden="true"></span>
          <span>{{ primaryLegendLabel() }}</span>
          <strong class="font-numeric text-text-primary">{{ clampedValue() }}%</strong>
        </span>
        <span class="inline-flex items-center gap-1.5 text-text-secondary">
          <span class="w-2 h-2 rounded-full bg-emerald-500" aria-hidden="true"></span>
          <span>{{ secondaryLegendLabel() }}</span>
          <strong class="font-numeric text-text-primary">{{ engagedPct() }}%</strong>
        </span>
      </div>
    </div>
  `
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
