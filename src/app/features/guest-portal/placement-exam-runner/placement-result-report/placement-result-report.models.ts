export interface IPlacementFinalResult {
  readonly score: number;
  readonly maxScore: number;
  readonly percentage: number;
  readonly passed: boolean;
  readonly correctAnswersCount: number;
  readonly totalQuestions: number;
}
