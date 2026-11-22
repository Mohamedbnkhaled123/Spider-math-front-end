/**
 * Spider Math Educational Platform (v2.2)
 * Phase 18 (Final Phase): AI Question Extraction Modal Models
 */

export type {
  AiExtractionMode,
  AiExtractionStep,
  IAiExtractionSessionRecord,
  ICachedFileSession,
  IPageRangeConfig,
  IPersistedImageEntry,
  IStagedQuestion,
  PageScopeMode
} from '@core/models';

export interface IConfirmationDialogState {
  title: string;
  message: string;
  confirmText: string;
  cancelText: string;
  onConfirm: () => void;
}

export interface IAiExtractionBackendResponse {
  success: boolean;
  data: {
    questions: Array<{
      question_text: string;
      options: string[];
      correct_option_index: number;
      has_geometry_diagram: boolean;
      box_2d?: [number, number, number, number];
      points: number;
    }>;
    count: number;
  };
}

