import { AppIconComponent, AppIconName } from '../../../../../shared/components/app-icon/app-icon.component';
import { AdminTab, AnalyticsSnapshot } from '../../../super-admin-dashboard.models';

export interface IOperationMetricCard {
  readonly key: string;
  readonly labelAr: string;
  readonly labelEn: string;
  readonly value: number;
  readonly icon: AppIconName;
  readonly targetTab: AdminTab;
  readonly accentClass: string;
  readonly badgeBgClass: string;
}
