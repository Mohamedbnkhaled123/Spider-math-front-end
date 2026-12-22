export interface IFunnelStageItem {
  readonly key: string;
  readonly label: string;
  readonly count: number;
  readonly conversionPct: number;
  readonly color: string;
}

export interface IComputedFunnelTrapezoid extends IFunnelStageItem {
  readonly polygonPoints: string;
  readonly centerY: number;
  readonly dropOffFromPrev: number | null;
}
