export interface IEnrolledUnitLectureRow {
  readonly id: string;
  readonly order: number;
  readonly titleAr?: string | null;
  readonly titleEn?: string | null;
  readonly hasVideo?: boolean;
  readonly hasPdf?: boolean;
  readonly pdfPagesCount?: number;
  readonly videoDurationSec?: number | null;
  readonly watchPercentage: number;
  readonly isCompleted: boolean;
}

export interface IEnrolledUnitCardData {
  readonly id: string;
  readonly titleAr?: string | null;
  readonly titleEn?: string | null;
  readonly watchPercentage: number;
  readonly completedLectures: number;
  readonly totalLectures: number;
  readonly totalQuizzes?: number;
  readonly isExpired?: boolean;
  readonly accessScope?: string | null;
  readonly lectures?: ReadonlyArray<IEnrolledUnitLectureRow>;
}
