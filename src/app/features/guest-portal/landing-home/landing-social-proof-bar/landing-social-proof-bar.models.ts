import type { AppIconName } from '../../../../shared/components/app-icon/app-icon.component';

export interface ISocialProofMetricItem {
  key: string;
  icon: AppIconName;
  value: number;
  labelAr: string;
  labelEn: string;
}
