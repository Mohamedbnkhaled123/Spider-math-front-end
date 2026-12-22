import {
  ChangeDetectionStrategy,
  Component,
  inject,
  input,
  output
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { AppIconComponent } from '../../../../shared/components/app-icon/app-icon.component';
import { ClickOutsideDirective } from '../../../../shared/directives/click-outside.directive';
import { LangService } from '../../../../core/seo-theme-i18n/lang.service';
import { AdminUiTriggerService } from '../../../../core/services/admin-ui-trigger.service';
import { AdminTab, BatchedNotificationItem } from '../../super-admin-dashboard.models';

@Component({
  selector: 'app-admin-desktop-header',
  standalone: true,
  imports: [CommonModule, AppIconComponent, ClickOutsideDirective],
  templateUrl: './admin-desktop-header.component.html',
  styleUrl: './admin-desktop-header.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class AdminDesktopHeaderComponent {
  readonly langService = inject(LangService);
  private readonly adminUiTrigger = inject(AdminUiTriggerService);

  readonly activeTab = input.required<AdminTab>();
  readonly pendingGradingCount = input<number>(0);
  readonly notifications = input.required<BatchedNotificationItem[]>();
  readonly unreadCount = input<number>(0);
  readonly isExportingBackup = input<boolean>(false);
  readonly isPurgingHomework = input<boolean>(false);
  readonly isToolsOpen = input<boolean>(false);
  readonly isNotificationsOpen = input<boolean>(false);

  readonly tabSelected = output<AdminTab>();
  readonly toggleToolsRequested = output<void>();
  readonly closeToolsRequested = output<void>();
  readonly toggleNotificationsRequested = output<void>();
  readonly closeNotificationsRequested = output<void>();
  readonly closeFlyoutsRequested = output<void>();
  readonly notificationClicked = output<BatchedNotificationItem>();
  readonly markReadRequested = output<string>();
  readonly markAllReadRequested = output<void>();
  readonly backupRequested = output<void>();
  readonly purgeRequested = output<void>();
  readonly securityRequested = output<void>();

  requestStudentPromotion(): void {
    this.closeToolsRequested.emit();
    this.adminUiTrigger.requestStudentPromotion();
  }
}
