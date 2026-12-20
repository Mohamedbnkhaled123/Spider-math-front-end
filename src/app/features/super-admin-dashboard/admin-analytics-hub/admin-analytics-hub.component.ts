import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  PLATFORM_ID,
  computed,
  inject,
  input,
  output,
  signal
} from '@angular/core';
import { CommonModule, isPlatformBrowser } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { catchError, of } from 'rxjs';
import { AppIconComponent } from '../../../shared/components/app-icon/app-icon.component';
import { LangService } from '../../../core/seo-theme-i18n/lang.service';
import { CANONICAL_CURRICULUM_TREE } from '../../../core/constants/curriculum-tree.constant';
import {
  IAdminAnalyticsHubQuery,
  IAdminAnalyticsHubResponse
} from '../../../core/services/analytics.models';
import { AdminTab, AnalyticsSnapshot } from '../super-admin-dashboard.models';
import { AdminAnalyticsHubService } from '../services/admin-analytics-hub.service';
import { LiveGroupsApiService } from '../live-groups-studio/live-groups-api.service';
import { LiveGroupAdminItem } from '../live-groups-studio/live-groups.models';
import { AnalyticsHubAcademicPanelComponent } from './analytics-hub-academic-panel/analytics-hub-academic-panel.component';
import { AnalyticsHubUsagePanelComponent } from './analytics-hub-usage-panel/analytics-hub-usage-panel.component';
import { AnalyticsCategorySelectorComponent } from './charts/analytics-category-selector.component';
import { AnalyticsOperationsSummaryComponent } from './charts/analytics-operations-summary.component';
import {
  ALL_ANALYTICS_WIDGET_KEYS,
  AnalyticsCategoryKey,
  AnalyticsWidgetKey,
  hasAnyWidgetVisible,
  loadSavedAnalyticsSelection,
  saveAnalyticsSelection,
  toggleCategoryKeys,
  toggleWidgetKey
} from './analytics-hub-categories.config';

const ACADEMIC_PANEL_WIDGETS: readonly AnalyticsWidgetKey[] = [
  'TOP_MISTAKES',
  'CONTENT_TRACKER',
  'AT_RISK',
  'EXAM_INTEGRITY'
];

const USAGE_PANEL_WIDGETS: readonly AnalyticsWidgetKey[] = [
  'CURRICULUM_BREAKDOWN',
  'CONVERSION_FUNNEL',
  'LANDING_BOUNCE',
  'RESOURCE_ENGAGEMENT'
];

@Component({
  selector: 'app-admin-analytics-hub',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    AppIconComponent,
    AnalyticsCategorySelectorComponent,
    AnalyticsOperationsSummaryComponent,
    AnalyticsHubAcademicPanelComponent,
    AnalyticsHubUsagePanelComponent
  ],
  templateUrl: './admin-analytics-hub.component.html',
  styleUrl: './admin-analytics-hub.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' }
})
export class AdminAnalyticsHubComponent implements OnInit {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly hubService = inject(AdminAnalyticsHubService);
  private readonly liveGroupsApi = inject(LiveGroupsApiService);
  readonly langService = inject(LangService);

  readonly snapshot = input<AnalyticsSnapshot | null>(null);
  readonly isSnapshotLoading = input<boolean>(false);

  readonly tabRequested = output<AdminTab>();
  readonly socialProofToggled = output<boolean>();

  readonly isFiltersOpen = signal<boolean>(false);
  readonly selectedCurriculum = signal<string>('ALL');
  readonly selectedGrade = signal<string>('');
  readonly selectedGroupId = signal<string>('');
  readonly selectedDays = signal<7 | 30 | 90>(30);
  readonly selectedWidgets = signal<Set<AnalyticsWidgetKey>>(new Set(ALL_ANALYTICS_WIDGET_KEYS));

  readonly liveGroups = signal<LiveGroupAdminItem[]>([]);
  readonly hubData = signal<IAdminAnalyticsHubResponse | null>(null);
  readonly isLoading = signal<boolean>(true);
  readonly errorMessage = signal<string>('');

  readonly showPublicSocialProof = signal<boolean>(true);
  readonly isTogglingSocialProof = signal<boolean>(false);

  readonly totalWidgetsCount = ALL_ANALYTICS_WIDGET_KEYS.length;

  readonly showOperationsSummary = computed(
    () => this.selectedWidgets().has('OPERATIONS_SUMMARY') && this.snapshot() !== null
  );
  readonly hasAcademicPanelVisible = computed(() =>
    hasAnyWidgetVisible(this.selectedWidgets(), ACADEMIC_PANEL_WIDGETS)
  );
  readonly hasUsagePanelVisible = computed(() =>
    hasAnyWidgetVisible(this.selectedWidgets(), USAGE_PANEL_WIDGETS)
  );

  readonly activeFiltersCount = computed(() => {
    let count = 0;
    if (this.selectedCurriculum() !== 'ALL') count++;
    if (this.selectedGrade()) count++;
    if (this.selectedGroupId()) count++;
    if (this.selectedDays() !== 30) count++;
    if (this.selectedWidgets().size !== this.totalWidgetsCount) count++;
    return count;
  });

  readonly activeCurriculumLabel = computed(() => {
    const code = this.selectedCurriculum();
    const match = this.curriculumOptions.find((o) => o.value === code);
    if (!match) return '';
    return this.langService.isArabic() ? match.labelAr : match.labelEn;
  });

  readonly curriculumOptions = [
    { value: 'ALL', labelAr: 'كل المناهج', labelEn: 'All Curricula' },
    { value: 'EGYPTIAN', labelAr: 'المنهج المصري', labelEn: 'Egyptian' },
    { value: 'AMERICAN', labelAr: 'الدبلومة الأمريكية', labelEn: 'American Diploma' },
    { value: 'INTERNATIONAL', labelAr: 'المناهج الدولية', labelEn: 'International' },
    { value: 'GULF', labelAr: 'المنهج الخليجي', labelEn: 'Gulf' }
  ] as const;

  readonly gradeOptions = computed(() => {
    const curr = this.selectedCurriculum();
    if (!curr || curr === 'ALL') return [];
    const node = CANONICAL_CURRICULUM_TREE.find((c) => c.code === curr);
    return node?.grades ?? [];
  });

  ngOnInit(): void {
    if (!isPlatformBrowser(this.platformId)) {
      this.isLoading.set(false);
      return;
    }
    this.selectedWidgets.set(loadSavedAnalyticsSelection());
    this.loadLiveGroups();
    this.loadHub();
  }

  toggleFiltersPanel(): void {
    this.isFiltersOpen.update((v) => !v);
  }

  private persistSelection(next: Set<AnalyticsWidgetKey>): void {
    this.selectedWidgets.set(next);
    if (isPlatformBrowser(this.platformId)) {
      saveAnalyticsSelection(next);
    }
  }

  onToggleWidget(key: AnalyticsWidgetKey): void {
    this.persistSelection(toggleWidgetKey(this.selectedWidgets(), key));
  }

  onToggleCategory(category: AnalyticsCategoryKey): void {
    this.persistSelection(toggleCategoryKeys(this.selectedWidgets(), category));
  }

  onSelectAllWidgets(): void {
    this.persistSelection(new Set(ALL_ANALYTICS_WIDGET_KEYS));
  }

  onClearAllWidgets(): void {
    this.persistSelection(new Set<AnalyticsWidgetKey>());
  }

  private loadLiveGroups(): void {
    this.liveGroupsApi
      .listGroups()
      .pipe(catchError(() => of([] as LiveGroupAdminItem[])))
      .subscribe((groups) => this.liveGroups.set(groups));
  }

  loadHub(): void {
    this.isLoading.set(true);
    this.errorMessage.set('');
    const query: IAdminAnalyticsHubQuery = {
      days: this.selectedDays()
    };
    if (this.selectedCurriculum() !== 'ALL') {
      query.curriculum = this.selectedCurriculum();
    }
    if (this.selectedGrade()) {
      query.gradeLevel = this.selectedGrade();
    }
    if (this.selectedGroupId()) {
      query.groupId = this.selectedGroupId();
    }

    this.hubService.getAnalyticsHub(query).subscribe({
      next: (data) => {
        this.hubData.set(data);
        this.showPublicSocialProof.set(data?.socialProofToggle?.showPublicSocialProof ?? true);
        this.isLoading.set(false);
      },
      error: () => {
        this.isLoading.set(false);
        this.errorMessage.set(
          this.langService.isArabic()
            ? 'تعذر تحميل بيانات لوحة التحليلات حالياً، يرجى المحاولة مرة أخرى'
            : 'Unable to load analytics hub right now'
        );
      }
    });
  }

  onCurriculumChange(value: string): void {
    this.selectedCurriculum.set(value || 'ALL');
    this.selectedGrade.set('');
    this.loadHub();
  }

  onGradeChange(value: string): void {
    this.selectedGrade.set(value || '');
    this.loadHub();
  }

  onGroupChange(value: string): void {
    this.selectedGroupId.set(value || '');
    this.loadHub();
  }

  onDaysChange(days: 7 | 30 | 90): void {
    if (this.selectedDays() === days) return;
    this.selectedDays.set(days);
    this.loadHub();
  }

  onToggleSocialProof(): void {
    if (this.isTogglingSocialProof()) return;
    const nextValue = !this.showPublicSocialProof();
    this.isTogglingSocialProof.set(true);

    this.hubService.toggleSocialProof(nextValue).subscribe({
      next: (res) => {
        const applied = res?.showPublicSocialProof ?? nextValue;
        this.showPublicSocialProof.set(applied);
        this.isTogglingSocialProof.set(false);
        this.socialProofToggled.emit(applied);
      },
      error: () => {
        this.isTogglingSocialProof.set(false);
      }
    });
  }
}
