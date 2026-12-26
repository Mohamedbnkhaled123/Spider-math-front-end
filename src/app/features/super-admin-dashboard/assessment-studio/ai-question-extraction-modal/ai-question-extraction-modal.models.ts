/**
 * Spider Math Educational Platform (v2.2)
 * Phase 18 (Final Phase): AI Question Extraction Modal Models
 */

import type { AppIconName } from '../../../../shared/components/app-icon/app-icon.component';
import type { AdminConfirmTone } from '../../shared/admin-confirm-dialog/admin-confirm-dialog.component';

export type {
  AiExtractionMode,
  AiExtractionStep,
  IAiExtractionSessionRecord,
  ICachedFileSession,
  IPageRangeConfig,
  IPersistedImageEntry,
  IStagedQuestion,
  IStagedQuestionOriginalSnapshot,
  PageScopeMode
} from '@core/models';

export interface IConfirmationDialogState {
  title: string;
  message: string;
  confirmText: string;
  cancelText: string;
  tone?: AdminConfirmTone;
  icon?: AppIconName;
  dialogTestId?: string;
  confirmTestId?: string;
  cancelTestId?: string;
  onConfirm: () => void;
}

export interface IAiExtractionBackendResponse {
  success: boolean;
  data: {
    questions: Array<{
      question_text: string;
      options: string[];
      option_boxes_2d?: Array<[number, number, number, number] | null>;
      correct_option_index: number;
      has_geometry_diagram: boolean;
      box_2d?: [number, number, number, number];
      points: number;
      model_answer_text?: string;
      topic_key?: string;
      source_question_number?: string;
      answer_key_value?: string;
      answer_key_matched?: boolean;
      ai_fallback_solved?: boolean;
    }>;
    count: number;
  };
}

