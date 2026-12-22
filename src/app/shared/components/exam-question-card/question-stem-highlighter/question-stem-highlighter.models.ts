export interface IHighlightableStemSegment {
  readonly kind: 'WORD' | 'SPACE' | 'MATH';
  readonly text: string;
  readonly highlightIdx: number | null;
}
