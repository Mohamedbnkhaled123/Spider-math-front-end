import type { AiExtractionMode } from '@core/models';
import type { AppIconName } from '../../../../../shared/components/app-icon/app-icon.component';

export interface ExtractionModeOption {
  readonly code: AiExtractionMode;
  readonly titleAr: string;
  readonly titleEn: string;
  readonly badgeAr?: string;
  readonly badgeEn?: string;
  readonly badgeClass?: string;
  readonly descAr: string;
  readonly descEn: string;
  readonly footerIcon: AppIconName;
  readonly footerAr: string;
  readonly footerEn: string;
  readonly footerTextClass: string;
  readonly activeClasses: string;
}
