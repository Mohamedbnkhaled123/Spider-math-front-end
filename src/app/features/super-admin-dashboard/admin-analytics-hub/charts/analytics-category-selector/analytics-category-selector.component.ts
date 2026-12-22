import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { CommonModule } from '@angular/common';
import { AppIconComponent } from '../../../../../shared/components/app-icon/app-icon.component';
import { LangService } from '../../../../../core/seo-theme-i18n/lang.service';
import { IAdminAnalyticsHubResponse } from '../../../../../core/services/analytics.models';
import { AnalyticsSnapshot } from '../../../super-admin-dashboard.models';
import {
  ALL_ANALYTICS_WIDGET_KEYS,
  ANALYTICS_CATEGORIES,
  AnalyticsCategoryKey,
  AnalyticsWidgetKey,
  getAnalyticsWidgetBadgeCount,
  getCategorySelectionState,
  getWidgetsForCategory
} from '../../analytics-hub-categories.config';

@Component({
  selector: 'app-analytics-category-selector',
  standalone: true,
  imports: [CommonModule, AppIconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  templateUrl: './analytics-category-selector.component.html',
  styleUrl: './analytics-category-selector.component.scss'
})
export class AnalyticsCategorySelectorComponent {
  readonly langService = inject(LangService);

  readonly selectedWidgets = input.required<ReadonlySet<AnalyticsWidgetKey>>();
  readonly hubData = input<IAdminAnalyticsHubResponse | null>(null);
  readonly snapshot = input<AnalyticsSnapshot | null>(null);

  readonly widgetToggled = output<AnalyticsWidgetKey>();
  readonly categoryToggled = output<AnalyticsCategoryKey>();
  readonly selectAllRequested = output<void>();
  readonly clearAllRequested = output<void>();

  readonly categories = ANALYTICS_CATEGORIES;
  readonly totalCount = ALL_ANALYTICS_WIDGET_KEYS.length;

  readonly selectedCount = computed(() => this.selectedWidgets().size);
  readonly isAllSelected = computed(() => this.selectedWidgets().size === this.totalCount);

  getWidgets(category: AnalyticsCategoryKey) {
    return getWidgetsForCategory(category);
  }

  getCategoryState(category: AnalyticsCategoryKey) {
    return getCategorySelectionState(this.selectedWidgets(), category);
  }

  getCategorySelectedCount(category: AnalyticsCategoryKey): number {
    const selected = this.selectedWidgets();
    return getWidgetsForCategory(category).filter((w) => selected.has(w.key)).length;
  }

  getCategoryTotalCount(category: AnalyticsCategoryKey): number {
    return getWidgetsForCategory(category).length;
  }

  getBadge(key: AnalyticsWidgetKey): number | null {
    return getAnalyticsWidgetBadgeCount(key, this.hubData(), this.snapshot());
  }
}
