import type { StageFilterType } from '../curriculum-grade-resolver.util';

export interface IStageFilterButton {
  readonly value: StageFilterType;
  readonly mobileLabel: string;
  readonly desktopLabel: string;
}
