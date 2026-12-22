export type ContentPillarKey = 'MISSING_PDF' | 'MISSING_QUIZ' | 'MISSING_MODEL_ANSWERS';

export interface IContentPillarMetric {
  readonly key: ContentPillarKey;
  readonly label: string;
  readonly total: number;
  readonly missing: number;
}

export interface IComputedPillar extends IContentPillarMetric {
  readonly completed: number;
  readonly completePct: number;
  readonly missingPct: number;
}
