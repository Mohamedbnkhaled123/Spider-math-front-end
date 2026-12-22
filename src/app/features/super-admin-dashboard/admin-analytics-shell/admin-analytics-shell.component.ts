import {
  Component,
  ChangeDetectionStrategy,
  input,
  output,
  signal,
  computed,
  inject
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { AppIconComponent } from '../../../shared/components/app-icon/app-icon.component';
import { LangService } from '../../../core/seo-theme-i18n/lang.service';
import { AdminUiTriggerService } from '../../../core/services/admin-ui-trigger.service';
import { AdminCurriculumCatalogService } from '../shared/admin-curriculum-catalog.service';
import {
  AdminTab,
  AnalyticsSnapshot,
  BatchedNotificationItem
} from './admin-analytics-shell.models';

/**
 * Spider Math Educational Platform (v2.2)
 * Phase 14: Admin Analytics Shell Component
 * 
 * Sticky Sidebar Navigation, Batched Notification Center (5 submissions per alert),
 * Live KPI Analytics Cards, and 1-Click Database Backup + Ephemeral Homework Purge.
 */
@Component({
  selector: 'app-admin-analytics-shell',
  standalone: true,
  imports: [CommonModule, AppIconComponent],
  templateUrl: './admin-analytics-shell.component.html',
  styleUrl: './admin-analytics-shell.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class AdminAnalyticsShellComponent {
  readonly langService = inject(LangService);
  readonly catalog = inject(AdminCurriculumCatalogService);
  private readonly adminUiTrigger = inject(AdminUiTriggerService);
  readonly activeTab = input.required<AdminTab>();
  readonly tabChange = output<AdminTab>();

  readonly analytics = input.required<AnalyticsSnapshot>();
  readonly batchedNotifications = input<BatchedNotificationItem[]>([]);
  readonly unreadCount = input<number | undefined>(undefined);
  readonly effectiveUnreadCount = computed(() => {
    const explicit = this.unreadCount();
    return explicit !== undefined
      ? explicit
      : this.batchedNotifications().filter((n) => !n.isRead).length;
  });
  readonly isExporting = input<boolean>(false);
  readonly isPurging = input<boolean>(false);

  readonly backupExportRequested = output<void>();
  readonly purgeHomeworkRequested = output<void>();
  readonly securitySettingsRequested = output<void>();
  readonly notificationsOpened = output<void>();
  readonly notificationSelected = output<BatchedNotificationItem>();
  readonly markNotificationRead = output<string>();
  readonly markAllNotificationsRead = output<void>();

  // Notification Flyout State
  readonly isNotificationsOpen = signal<boolean>(false);
  // Mobile Quick Tools Drawer State
  readonly isMobileToolsOpen = signal<boolean>(false);

  // Milestone 2 (F2.1, F2.2): Collapsible Top Toolbar Architecture
  readonly isToolbarCollapsedInput = input<boolean | undefined>(undefined, { alias: 'isToolbarCollapsed' });
  private readonly _localToolbarCollapsed = signal<boolean>(false);
  readonly isToolbarCollapsed = computed(() => this.isToolbarCollapsedInput() ?? this._localToolbarCollapsed());
  readonly toolbarCollapsedChange = output<boolean>();

  selectTab(tab: AdminTab): void {
    this.tabChange.emit(tab);
  }

  toggleNotifications(): void {
    const next = !this.isNotificationsOpen();
    this.isNotificationsOpen.set(next);
    if (next) {
      this.notificationsOpened.emit();
    }
  }

  selectNotification(item: BatchedNotificationItem): void {
    this.isNotificationsOpen.set(false);
    this.notificationSelected.emit(item);
  }

  toggleMobileTools(): void {
    this.isMobileToolsOpen.update((open) => !open);
  }

  toggleToolbarCollapse(): void {
    const next = !this.isToolbarCollapsed();
    this._localToolbarCollapsed.set(next);
    this.toolbarCollapsedChange.emit(next);
  }

  triggerBackup(): void {
    this.backupExportRequested.emit();
  }

  triggerPurge(): void {
    this.purgeHomeworkRequested.emit();
  }

  triggerSecuritySettings(): void {
    this.isMobileToolsOpen.set(false);
    this.securitySettingsRequested.emit();
  }

  triggerStudentPromotion(): void {
    this.isMobileToolsOpen.set(false);
    this.adminUiTrigger.requestStudentPromotion();
  }
}
