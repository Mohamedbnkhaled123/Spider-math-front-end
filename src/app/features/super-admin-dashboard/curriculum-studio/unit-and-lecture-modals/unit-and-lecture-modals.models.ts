export interface UnitFormValue {
  titleAr: string;
  titleEn: string;
  priceEgp: number;
  originalPriceEgp: number | null;
  discountPercentage: number | null;
  isDiscounted: boolean;
  type: 'STUDY_UNIT';
}

export interface LecturePdfFormItem {
  title: string;
  fileId: string;
}

export interface LectureFormValue {
  titleAr: string;
  youtubeUrl: string;
  googleDrivePdfFileId: string;
  pdfMaterials?: LecturePdfFormItem[];
  isPrintAllowed: boolean;
  durationMinutes?: number;
  isFreeTrial: boolean;
  xpReward: number | null;
}
