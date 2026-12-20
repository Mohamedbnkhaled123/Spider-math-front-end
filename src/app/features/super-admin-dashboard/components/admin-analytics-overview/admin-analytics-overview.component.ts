import {
  ChangeDetectionStrategy,
  Component,
  inject,
  input,
  output
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import { AppIconComponent } from '../../../../shared/components/app-icon/app-icon.component';
import { LangService } from '../../../../core/seo-theme-i18n/lang.service';
import {
  AdminTab,
  AnalyticsSnapshot,
  PendingDeviceRequest
} from '../../super-admin-dashboard.models';
import { AdminAnalyticsHubComponent } from '../../admin-analytics-hub/admin-analytics-hub.component';

@Component({
  selector: 'app-admin-analytics-overview',
  standalone: true,
  imports: [CommonModule, RouterLink, AppIconComponent, AdminAnalyticsHubComponent],
  templateUrl: './admin-analytics-overview.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class AdminAnalyticsOverviewComponent {
  readonly langService = inject(LangService);

  readonly snapshot = input.required<AnalyticsSnapshot>();
  readonly pendingDevices = input.required<PendingDeviceRequest[]>();
  readonly isLoading = input<boolean>(false);

  readonly tabRequested = output<AdminTab>();
  readonly deviceApproved = output<PendingDeviceRequest>();
  readonly deviceRejected = output<PendingDeviceRequest>();
  readonly socialProofToggled = output<boolean>();
}
