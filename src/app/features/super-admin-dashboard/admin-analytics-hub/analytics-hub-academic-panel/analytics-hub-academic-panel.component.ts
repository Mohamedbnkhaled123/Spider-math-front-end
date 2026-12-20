import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { AppIconComponent } from '../../../../shared/components/app-icon/app-icon.component';
import { MathFormulaComponent } from '../../../../shared/components/math-formula/math-formula.component';
import { LangService } from '../../../../core/seo-theme-i18n/lang.service';
import {
  IAdminAtRiskStudent,
  IAdminContentTracker,
  IAdminExamIntegrityItem,
  IAdminTopMistakeItem
} from '../../../../core/services/analytics.models';
import {
  AnalyticsCompletenessChartComponent,
  ContentPillarKey,
  IContentPillarMetric
} from '../charts/analytics-completeness-chart.component';
import {
  AnalyticsSegmentedBarComponent,
  IAnalyticsSegmentBarItem
} from '../charts/analytics-segmented-bar.component';
import {
  ALL_ANALYTICS_WIDGET_KEYS,
  AnalyticsWidgetKey,
  resolveTwoColumnSpan
} from '../analytics-hub-categories.config';

@Component({
  selector: 'app-analytics-hub-academic-panel',
  standalone: true,
  imports: [
    CommonModule,
    AppIconComponent,
    MathFormulaComponent,
    AnalyticsCompletenessChartComponent,
    AnalyticsSegmentedBarComponent
  ],
  templateUrl: './analytics-hub-academic-panel.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' }
})
export class AnalyticsHubAcademicPanelComponent {
  readonly langService = inject(LangService);

  readonly topGroupMistakes = input.required<IAdminTopMistakeItem[]>();
  readonly contentTracker = input.required<IAdminContentTracker>();
  readonly atRiskStudents = input.required<IAdminAtRiskStudent[]>();
  readonly examIntegrity = input.required<IAdminExamIntegrityItem[]>();
  readonly selectedWidgets = input<ReadonlySet<AnalyticsWidgetKey>>(
    new Set(ALL_ANALYTICS_WIDGET_KEYS)
  );

  readonly activeContentTab = signal<ContentPillarKey>('MISSING_PDF');

  readonly showTopMistakes = computed(() => this.selectedWidgets().has('TOP_MISTAKES'));
  readonly showContentTracker = computed(() => this.selectedWidgets().has('CONTENT_TRACKER'));
  readonly showAtRisk = computed(() => this.selectedWidgets().has('AT_RISK'));
  readonly showIntegrity = computed(() => this.selectedWidgets().has('EXAM_INTEGRITY'));

  readonly row1SpanClass = computed(() =>
    resolveTwoColumnSpan(this.selectedWidgets(), 'TOP_MISTAKES', 'CONTENT_TRACKER')
  );
  readonly row2SpanClass = computed(() =>
    resolveTwoColumnSpan(this.selectedWidgets(), 'AT_RISK', 'EXAM_INTEGRITY')
  );

  readonly contentPillars = computed<IContentPillarMetric[]>(() => {
    const s = this.contentTracker().summary;
    const isAr = this.langService.isArabic();
    return [
      {
        key: 'MISSING_PDF',
        label: isAr ? 'ملفات الشرح للمحاضرات' : 'Lecture Handouts',
        total: s.totalLectures,
        missing: s.missingPdfCount
      },
      {
        key: 'MISSING_QUIZ',
        label: isAr ? 'الاختبارات المرتبطة بالمحاضرات' : 'Linked Lecture Quizzes',
        total: s.totalLectures,
        missing: s.missingQuizCount
      },
      {
        key: 'MISSING_MODEL_ANSWERS',
        label: isAr ? 'الإجابات النموذجية للاختبارات' : 'Assessment Model Answers',
        total: s.totalAssessments,
        missing: s.missingModelAnswersCount
      }
    ];
  });

  readonly atRiskBreakdown = computed<IAnalyticsSegmentBarItem[]>(() => {
    const list = this.atRiskStudents();
    const total = list.length;
    if (total === 0) return [];
    const isAr = this.langService.isArabic();
    const dropCount = list.filter((s) => s.reasonType === 'SCORE_DROP').length;
    const missedCount = list.filter((s) => s.reasonType === 'MISSED_HOMEWORKS').length;
    const bothCount = list.filter((s) => s.reasonType === 'BOTH').length;
    return [
      {
        key: 'SCORE_DROP',
        label: isAr ? 'تراجع درجات' : 'Score Drop',
        count: dropCount,
        pct: Math.round((dropCount / total) * 100),
        color: 'var(--color-danger)'
      },
      {
        key: 'MISSED_HOMEWORKS',
        label: isAr ? 'واجبات فائتة' : 'Missed Work',
        count: missedCount,
        pct: Math.round((missedCount / total) * 100),
        color: 'var(--color-warning)'
      },
      {
        key: 'BOTH',
        label: isAr ? 'تراجع وواجبات' : 'Both',
        count: bothCount,
        pct: Math.round((bothCount / total) * 100),
        color: 'var(--color-brand-secondary)'
      }
    ].filter((seg) => seg.count > 0);
  });

  readonly integrityBreakdown = computed<IAnalyticsSegmentBarItem[]>(() => {
    const list = this.examIntegrity();
    if (list.length === 0) return [];
    const isAr = this.langService.isArabic();
    const tabCount = list.filter((i) => i.tabSwitchCount > 0).length;
    const fastCount = list.filter((i) => i.isSuspiciousFastSolve).length;
    const clockCount = list.filter((i) => i.clockTamperDetected).length;
    const totalFlags = Math.max(1, tabCount + fastCount + clockCount);
    return [
      {
        key: 'TAB_SWITCH',
        label: isAr ? 'مغادرة نافذة' : 'Tab Switch',
        count: tabCount,
        pct: Math.round((tabCount / totalFlags) * 100),
        color: 'var(--color-warning)'
      },
      {
        key: 'FAST_SOLVE',
        label: isAr ? 'حل فائق السرعة' : 'Fast Solve',
        count: fastCount,
        pct: Math.round((fastCount / totalFlags) * 100),
        color: 'var(--color-danger)'
      },
      {
        key: 'CLOCK_TAMPER',
        label: isAr ? 'عدم تطابق التوقيت' : 'Clock Anomaly',
        count: clockCount,
        pct: Math.round((clockCount / totalFlags) * 100),
        color: 'var(--color-brand-secondary)'
      }
    ].filter((seg) => seg.count > 0);
  });

  getMissSeverityColor(missRatePct: number): string {
    if (missRatePct >= 70) return 'var(--color-danger)';
    if (missRatePct >= 40) return 'var(--color-warning)';
    return 'var(--color-brand-primary)';
  }

  formatDuration(sec: number): string {
    const safe = Math.max(0, Math.round(sec || 0));
    const isAr = this.langService.isArabic();
    if (safe < 60) return isAr ? `${safe} ث` : `${safe}s`;
    const mins = Math.floor(safe / 60);
    const rem = safe % 60;
    if (rem === 0) return isAr ? `${mins} د` : `${mins}m`;
    return isAr ? `${mins} د ${rem} ث` : `${mins}m ${rem}s`;
  }

  getCurriculumLabel(code: string): string {
    const isAr = this.langService.isArabic();
    switch (code) {
      case 'EGYPTIAN':
        return isAr ? 'المصري' : 'Egyptian';
      case 'AMERICAN':
        return isAr ? 'الدبلومة الأمريكية' : 'American Diploma';
      case 'INTERNATIONAL':
        return isAr ? 'الدولي' : 'International';
      case 'GULF':
        return isAr ? 'الخليجي' : 'Gulf';
      default:
        return code;
    }
  }

  getAtRiskReasonLabel(reason: IAdminAtRiskStudent['reasonType']): string {
    const isAr = this.langService.isArabic();
    if (reason === 'BOTH') {
      return isAr ? 'تراجع درجة وغياب واجبات' : 'Score Drop & Missed Work';
    }
    if (reason === 'SCORE_DROP') {
      return isAr ? 'تراجع ملحوظ في الدرجات' : 'Score Drop';
    }
    return isAr ? 'واجبات متأخرة' : 'Missed Homeworks';
  }
}
