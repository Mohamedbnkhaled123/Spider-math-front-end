export interface IComputedResourceBar {
  readonly resourceId: string;
  readonly title: string;
  readonly isHandout: boolean;
  readonly viewsCount: number;
  readonly uniqueStudentsCount: number;
  readonly conversionRatePct: number;
  readonly viewsWidthPct: number;
  readonly studentsWidthPct: number;
}
