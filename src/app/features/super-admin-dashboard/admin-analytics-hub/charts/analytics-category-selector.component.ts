import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { CommonModule } from '@angular/common';
import { AppIconComponent } from '../../../../shared/components/app-icon/app-icon.component';
import { LangService } from '../../../../core/seo-theme-i18n/lang.service';
import { IAdminAnalyticsHubResponse } from '../../../../core/services/analytics.models';
import { AnalyticsSnapshot } from '../../super-admin-dashboard.models';
import {
  ALL_ANALYTICS_WIDGET_KEYS,
  ANALYTICS_CATEGORIES,
  AnalyticsCategoryKey,
  AnalyticsWidgetKey,
  getAnalyticsWidgetBadgeCount,
  getCategorySelectionState,
  getWidgetsForCategory
} from '../analytics-hub-categories.config';

@Component({
  selector: 'app-analytics-category-selector',
  standalone: true,
  imports: [CommonModule, AppIconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <div
      class="pt-3 border-t border-surface-border/70 space-y-3"
      data-testid="analytics-category-selector"
    >
      <!-- Header Row: Title + Category Multi-Select Pills + Select All / Clear -->
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div class="flex items-center gap-2 flex-wrap">
          <span class="text-xs font-medium text-text-secondary">
            {{ langService.isArabic() ? 'تصنيفات التحليلات:' : 'Analytics Categories:' }}
          </span>

          <!-- Select All Pill -->
          <button
            type="button"
            data-testid="analytics-select-all"
            (click)="selectAllRequested.emit()"
            class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-semibold transition-colors cursor-pointer"
            [class.border-brand-primary]="isAllSelected()"
            [class.bg-brand-primary]="isAllSelected()"
            [class.text-white]="isAllSelected()"
            [class.border-surface-border]="!isAllSelected()"
            [class.bg-surface-bg]="!isAllSelected()"
            [class.text-text-secondary]="!isAllSelected()"
          >
            <span>{{ langService.isArabic() ? 'الكل' : 'All' }}</span>
            <span class="font-numeric text-xs opacity-85">
              {{ selectedCount() }}/{{ totalCount }}
            </span>
          </button>

          <!-- Category Multi-Select Toggle Pills -->
          @for (cat of categories; track cat.key) {
            @let state = getCategoryState(cat.key);
            <button
              type="button"
              [attr.data-testid]="'analytics-cat-' + cat.key"
              [attr.aria-pressed]="state !== 'NONE'"
              (click)="categoryToggled.emit(cat.key)"
              class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-medium transition-colors cursor-pointer"
              [class.border-brand-primary]="state === 'ALL'"
              [class.bg-brand-primary/15]="state === 'ALL'"
              [class.text-text-primary]="state !== 'NONE'"
              [class.border-amber-500/60]="state === 'PARTIAL'"
              [class.bg-amber-500/10]="state === 'PARTIAL'"
              [class.border-surface-border]="state === 'NONE'"
              [class.bg-surface-bg]="state === 'NONE'"
              [class.text-text-secondary]="state === 'NONE'"
            >
              <app-icon [name]="cat.icon" [size]="14" [strokeWidth]="1.75" />
              <span>{{ langService.isArabic() ? cat.labelAr : cat.labelEn }}</span>
              <span class="font-numeric text-xs text-text-muted">
                ({{ getCategorySelectedCount(cat.key) }}/{{ getCategoryTotalCount(cat.key) }})
              </span>
            </button>
          }
        </div>

        @if (selectedCount() > 0 && !isAllSelected()) {
          <button
            type="button"
            data-testid="analytics-clear-selection"
            (click)="clearAllRequested.emit()"
            class="text-xs font-medium text-text-muted hover:text-rose-500 transition-colors cursor-pointer px-2 py-1"
          >
            {{ langService.isArabic() ? 'إلغاء التحديد' : 'Clear' }}
          </button>
        }
      </div>

      <!-- Individual Widget Multi-Select Checkboxes Grouped by Category -->
      <div class="grid grid-cols-1 md:grid-cols-3 gap-2.5">
        @for (cat of categories; track cat.key) {
          <div class="p-3 rounded-xl border border-surface-border/70 bg-surface-bg/50 space-y-2 text-start">
            <span class="text-xs font-semibold text-text-secondary block">
              {{ langService.isArabic() ? cat.labelAr : cat.labelEn }}
            </span>
            <div class="flex flex-wrap gap-1.5">
              @for (widget of getWidgets(cat.key); track widget.key) {
                @let active = selectedWidgets().has(widget.key);
                @let badge = getBadge(widget.key);
                <button
                  type="button"
                  role="checkbox"
                  [attr.aria-checked]="active"
                  [attr.data-testid]="'analytics-widget-toggle-' + widget.key"
                  (click)="widgetToggled.emit(widget.key)"
                  class="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs transition-colors cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-brand-primary"
                  [class.border-brand-primary]="active"
                  [class.bg-brand-primary/10]="active"
                  [class.text-text-primary]="active"
                  [class.font-medium]="active"
                  [class.border-surface-border]="!active"
                  [class.bg-surface-card]="!active"
                  [class.text-text-muted]="!active"
                >
                  <span
                    class="w-3.5 h-3.5 rounded flex items-center justify-center border shrink-0 transition-colors"
                    [class.border-brand-primary]="active"
                    [class.bg-brand-primary]="active"
                    [class.text-white]="active"
                    [class.border-surface-border]="!active"
                    aria-hidden="true"
                  >
                    @if (active) {
                      <app-icon name="check" [size]="10" [strokeWidth]="2.5" />
                    }
                  </span>
                  <span>{{ langService.isArabic() ? widget.labelAr : widget.labelEn }}</span>
                  @if (badge !== null) {
                    <span class="font-numeric text-xs text-text-muted">{{ badge }}</span>
                  }
                </button>
              }
            </div>
          </div>
        }
      </div>
    </div>
  `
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
