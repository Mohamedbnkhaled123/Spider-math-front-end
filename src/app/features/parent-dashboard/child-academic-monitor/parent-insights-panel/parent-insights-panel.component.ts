import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { CommonModule } from '@angular/common';
import { AppIconComponent } from '../../../../shared/components/app-icon/app-icon.component';
import { LangService } from '../../../../core/seo-theme-i18n/lang.service';
import { ChildAcademicReport, IParentInsights } from '../child-academic-monitor.models';

interface ITrendSvgPoint {
  x: number;
  y: number;
  pct: number;
  label: string;
  count: number;
}

@Component({
  selector: 'app-parent-insights-panel',
  standalone: true,
  imports: [CommonModule, AppIconComponent],
  templateUrl: './parent-insights-panel.component.html',
  styleUrl: './parent-insights-panel.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' }
})
export class ParentInsightsPanelComponent {
  readonly langService = inject(LangService);

  readonly report = input.required<ChildAcademicReport>();
  readonly shareFeedback = input<string | null>(null);

  readonly downloadReportRequested = output<void>();
  readonly shareReportRequested = output<void>();

  readonly insights = computed<IParentInsights | null>(() => this.report().insights ?? null);

  readonly showLiveAttendanceMetric = computed<boolean>(() => {
    const rep = this.report();
    const ins = this.insights();
    return Boolean(
      rep.liveAttendance &&
        ins?.commitment?.isLiveMember &&
        ins.commitment.liveAttendancePct !== null
    );
  });

  readonly gridLevels = [
    { pct: 100, y: 24 },
    { pct: 75, y: 58 },
    { pct: 50, y: 92 },
    { pct: 25, y: 126 },
    { pct: 0, y: 160 }
  ];

  readonly trendPoints = computed<ITrendSvgPoint[]>(() => {
    const trend = this.insights()?.progressAnalysis?.weeklyTrend ?? [];
    if (trend.length === 0) return [];
    const isAr = this.langService.isArabic();
    const leftPad = 48;
    const rightPad = 24;
    const usableW = 600 - leftPad - rightPad;
    const count = trend.length;

    return trend.map((item, idx) => {
      const pct = Math.max(0, Math.min(100, Math.round(item.avgPct)));
      const x = count === 1 ? leftPad + usableW / 2 : leftPad + (idx / (count - 1)) * usableW;
      const y = 160 - (pct / 100) * 136;
      const label = isAr ? item.weekLabelAr || item.weekLabelEn : item.weekLabelEn || item.weekLabelAr;
      return {
        x: Math.round(x * 10) / 10,
        y: Math.round(y * 10) / 10,
        pct,
        label,
        count: item.count
      };
    });
  });

  readonly polylinePoints = computed<string>(() =>
    this.trendPoints()
      .map((p) => `${p.x},${p.y}`)
      .join(' ')
  );

  readonly areaPoints = computed<string>(() => {
    const pts = this.trendPoints();
    if (pts.length < 2) return '';
    return `${pts[0].x},160 ${pts.map((p) => `${p.x},${p.y}`).join(' ')} ${pts[pts.length - 1].x},160`;
  });

  formatSignedDelta(delta: number | null | undefined): string {
    if (delta === null || delta === undefined || Number.isNaN(delta)) return '—';
    const rounded = Math.round(delta);
    return rounded > 0 ? `+${rounded}%` : `${rounded}%`;
  }

  getConsistencyLabel(status: string): string {
    const isAr = this.langService.isArabic();
    if (status === 'STABLE') return isAr ? 'أداء مستقر' : 'Stable';
    if (status === 'FLUCTUATING') return isAr ? 'أداء متذبذب' : 'Fluctuating';
    return isAr ? 'بيانات قيد التجميع' : 'Insufficient Data';
  }

  getConsistencyBadgeClass(status: string): string {
    if (status === 'STABLE') {
      return 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/25';
    }
    if (status === 'FLUCTUATING') {
      return 'bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/25';
    }
    return 'bg-surface-bg text-text-muted border-surface-border';
  }

  formatNoteDate(iso: string | null | undefined): string {
    if (!iso) return '';
    try {
      const d = new Date(iso);
      if (Number.isNaN(d.getTime())) return '';
      return new Intl.DateTimeFormat(this.langService.isArabic() ? 'ar-EG-u-nu-latn' : 'en-US', {
        year: 'numeric',
        month: 'short',
        day: 'numeric'
      }).format(d);
    } catch {
      return '';
    }
  }
}
