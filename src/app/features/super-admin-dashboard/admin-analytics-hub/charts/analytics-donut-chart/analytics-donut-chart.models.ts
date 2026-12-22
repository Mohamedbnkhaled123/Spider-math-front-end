export interface IDonutChartSlice {
  readonly key: string;
  readonly label: string;
  readonly value: number;
  readonly pct: number;
  readonly color: string;
}

export interface IComputedDonutArc extends IDonutChartSlice {
  readonly dashArray: string;
  readonly dashOffset: number;
}
