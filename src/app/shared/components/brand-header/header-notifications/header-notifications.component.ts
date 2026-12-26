import {
  Component,
  ChangeDetectionStrategy,
  DestroyRef,
  OnInit,
  effect,
  inject,
  input,
  output,
  untracked
} from '@angular/core';
import { Router } from '@angular/router';

import { AppIconComponent } from '../../app-icon/app-icon.component';
import { ClickOutsideDirective } from '../../../directives/click-outside.directive';
import { AuthService } from '../../../../core/auth/auth.service';
import { LangService } from '../../../../core/seo-theme-i18n/lang.service';
import { NotificationsService } from '../../../../core/services/notifications.service';
import { INotificationItem } from '../../../../core/services/notifications.models';
import { sanitizeInternalPath } from '../../../../core/utils/safe-redirect.util';
import { AdminUiTriggerService } from '../../../../core/services/admin-ui-trigger.service';
import {
  buildAdminNotificationQueryParams,
  resolveAdminNotificationNavigation
} from '../../../../core/utils/admin-notification-target.util';

@Component({
  selector: 'app-header-notifications',
  standalone: true,
  imports: [AppIconComponent, ClickOutsideDirective],
  templateUrl: './header-notifications.component.html',
  styleUrl: './header-notifications.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class HeaderNotificationsComponent implements OnInit {
  readonly notificationsService = inject(NotificationsService);
  readonly authService = inject(AuthService);
  readonly langService = inject(LangService);
  private readonly router = inject(Router);
  private readonly adminUiTrigger = inject(AdminUiTriggerService);
  private readonly destroyRef = inject(DestroyRef);

  readonly toggleTrigger = input<number>(0);
  readonly openOnMount = input<boolean>(false);
  readonly activePortalRoute = input<string>('/student');
  readonly unreadCountChange = output<number>();

  private lastToggleTrigger = 0;
  private isDestroyed = false;

  constructor() {
    this.destroyRef.onDestroy(() => {
      this.isDestroyed = true;
    });

    effect(() => {
      const count = this.notificationsService.unreadCount();
      if (!this.isDestroyed) {
        this.unreadCountChange.emit(count);
      }
    });

    effect(() => {
      const trigger = this.toggleTrigger();
      if (trigger > this.lastToggleTrigger) {
        this.lastToggleTrigger = trigger;
        untracked(() => this.notificationsService.toggleDropdown());
      }
    });
  }

  ngOnInit(): void {
    if (this.authService.isAuthenticated()) {
      this.notificationsService.fetchNotifications();
    }
    if (this.openOnMount()) {
      this.notificationsService.toggleDropdown();
    }
  }

  async enableBackgroundPush(): Promise<void> {
    await this.notificationsService.enableBackgroundPush();
  }

  async disableBackgroundPush(): Promise<void> {
    await this.notificationsService.disableBackgroundPush();
  }

  async sendTestPush(): Promise<void> {
    await this.notificationsService.sendTestPushNotification();
  }

  onNotificationClick(notif: INotificationItem): void {
    this.notificationsService.markAsRead(notif._id).subscribe();
    this.notificationsService.closeDropdown();

    if (this.authService.isSuperAdmin()) {
      const target = resolveAdminNotificationNavigation({
        alertCategory: notif.alert_category,
        actionUrl: notif.action_url,
        titleAr: notif.title_ar,
        titleEn: notif.title_en,
        bodyAr: notif.body_ar,
        bodyEn: notif.body_en
      });
      if (target) {
        if (target.tab === 'students' && (target.studentCode || target.focusDevices)) {
          this.adminUiTrigger.requestStudentFocus(target.studentCode, target.focusDevices);
        } else if (target.tab === 'grading') {
          this.adminUiTrigger.requestGradingStudentFocus(target.studentCode);
        } else if (target.tab === 'assessments' && target.focusIssues) {
          this.adminUiTrigger.requestIssueReportsInbox();
        }
        this.router.navigate(['/admin'], {
          queryParams: buildAdminNotificationQueryParams(target, true)
        });
        return;
      }
    }

    if (notif.action_url) {
      const safeActionUrl = sanitizeInternalPath(notif.action_url, '/');
      if (safeActionUrl === '/dashboard') {
        this.router.navigateByUrl(sanitizeInternalPath(this.activePortalRoute(), '/student'));
        return;
      }
      if (this.authService.isParent() && safeActionUrl.startsWith('/student')) {
        this.router.navigateByUrl('/parent');
        return;
      }
      if (this.authService.isSuperAdmin() && safeActionUrl.startsWith('/admin/')) {
        this.router.navigate(['/admin']);
        return;
      }
      this.router.navigateByUrl(safeActionUrl);
    }
  }

  markAllRead(): void {
    this.notificationsService.markAllAsRead().subscribe();
  }

  toggleNotificationsEnabled(): void {
    this.notificationsService.toggleNotificationsEnabled();
  }

  dismissLiveToast(event?: Event): void {
    if (event) {
      event.stopPropagation();
    }
    this.notificationsService.dismissToast();
  }

  onLiveToastClick(notif: INotificationItem): void {
    this.notificationsService.dismissToast();
    if (notif.alert_category === 'BATCH_SUMMARY') {
      this.notificationsService.isDropdownOpen.set(true);
      return;
    }
    const hasAdminTarget =
      this.authService.isSuperAdmin() &&
      !!resolveAdminNotificationNavigation({
        alertCategory: notif.alert_category,
        actionUrl: notif.action_url,
        titleAr: notif.title_ar,
        titleEn: notif.title_en,
        bodyAr: notif.body_ar,
        bodyEn: notif.body_en
      });
    if (!notif.action_url && !hasAdminTarget) {
      this.notificationsService.isDropdownOpen.set(true);
      return;
    }
    this.onNotificationClick(notif);
  }

  formatNotificationTime(iso?: string): string {
    if (!iso) return '';
    const parsed = new Date(iso);
    if (Number.isNaN(parsed.getTime())) return '';
    return parsed.toLocaleString(this.langService.isArabic() ? 'ar-EG' : 'en-US', {
      dateStyle: 'short',
      timeStyle: 'short'
    });
  }
}
