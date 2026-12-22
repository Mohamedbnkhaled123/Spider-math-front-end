import type { IHonorBoardItem } from '../../../../core/services/public-discovery.models';

export interface IPodiumSlotView {
  readonly position: 1 | 2 | 3;
  readonly item: IHonorBoardItem;
  readonly cardClass: string;
  readonly rankClass: string;
  readonly badgeClass: string;
  readonly avatarRingClass: string;
  readonly avatarInnerBorderClass: string;
  readonly avatarIconSize: number;
  readonly avatarIconClass: string;
  readonly nameClass: string;
  readonly systemClass: string;
  readonly achievementClass: string;
  readonly statBoxClass: string;
  readonly statValueClass: string;
  readonly statLabelClass: string;
  readonly defaultBadgeAr: string;
  readonly defaultBadgeEn: string;
  readonly fallbackAccuracy: number;
}
