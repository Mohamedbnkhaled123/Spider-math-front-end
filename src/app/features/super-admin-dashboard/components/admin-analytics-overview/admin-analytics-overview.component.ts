import {
  ChangeDetectionStrategy,
  Component,
  input,
  output
} from '@angular/core';
import {
  AdminTab,
  AnalyticsSnapshot
} from '../../super-admin-dashboard.models';
import { AdminAnalyticsHubComponent } from '../../admin-analytics-hub/admin-analytics-hub.component';

@Component({
  selector: 'app-admin-analytics-overview',
  standalone: true,
  imports: [AdminAnalyticsHubComponent],
  templateUrl: './admin-analytics-overview.component.html',
  styleUrl: './admin-analytics-overview.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' }
})
export class AdminAnalyticsOverviewComponent {
  readonly snapshot = input.required<AnalyticsSnapshot>();
  readonly isLoading = input<boolean>(false);

  readonly tabRequested = output<AdminTab>();
  readonly socialProofToggled = output<boolean>();
}
