/**
 * Spider Math Educational Platform
 * Core Domain Models — AI Question Extraction Persistence Contracts
 * Owned by core so Dexie IndexedDB & session services never import from features/.
 */

import { ModuleIndex, StudentQuestionType } from './academic.models';

export type AiExtractionMode =
  | 'TEXT_LATEX_ONLY'
  | 'FULL_IMAGE_CROP'
  | 'SMART_HYBRID'
  | 'MANUAL_CROP';

export type PageScopeMode = 'CURRENT_PAGE' | 'PAGE_RANGE';

export type AiExtractionStep = 'UPLOAD_AND_SELECT' | 'PREVIEW_AND_PAGE' | 'STAGING_REVIEW';

export interface IPageRangeConfig {
  mode: PageScopeMode;
  startPage: number;
  endPage: number;
  pageCount: number;
}

export interface IStagedQuestionOriginalSnapshot {
  type: StudentQuestionType;
  question_text: string;
  options: string[];
  option_boxes_2d?: Array<[number, number, number, number] | null>;
  option_image_urls?: (string | null)[];
  localOptionCropBlobs?: (Blob | null)[];
  localOptionCropPreviewUrls?: (string | null)[];
  correct_option_index: number;
  acceptedAnswers?: string[];
  points: number;
  moduleIndex?: ModuleIndex;
  model_answer_text?: string;
  topicId?: string | null;
  topicKey?: string | null;
  source_question_number?: string;
  answer_key_value?: string;
  answer_key_matched?: boolean;
  ai_fallback_solved?: boolean;
  has_geometry_diagram: boolean;
  box_2d?: [number, number, number, number];
  localCropBlob?: Blob | null;
  localCropPreviewUrl?: string | null;
  question_image_url?: string | null;
  isManualCrop?: boolean;
}

export interface IStagedQuestion {
  id: string;
  checked: boolean;
  pageNumber?: number;
  pageDataUrl?: string | null;
  question_text: string;
  type: StudentQuestionType;
  options: string[];
  option_boxes_2d?: Array<[number, number, number, number] | null>;
  option_image_urls?: (string | null)[];
  localOptionCropBlobs?: (Blob | null)[];
  localOptionCropPreviewUrls?: (string | null)[];
  correct_option_index: number;
  accepted_answers?: string[];
  acceptedAnswers?: string[];
  points: number;
  has_geometry_diagram: boolean;
  box_2d?: [number, number, number, number];
  localCropBlob?: Blob | null;
  localCropPreviewUrl?: string | null;
  question_image_url?: string | null;
  isManualCrop?: boolean;
  moduleIndex?: ModuleIndex;
  model_answer_text?: string;
  topicId?: string | null;
  topicKey?: string | null;
  source_question_number?: string;
  answer_key_value?: string;
  answer_key_matched?: boolean;
  ai_fallback_solved?: boolean;
  ai_fallback_warning_dismissed?: boolean;
  originalSnapshot?: IStagedQuestionOriginalSnapshot;
}

export interface IPersistedImageEntry {
  fileName: string;
  dataUrl: string;
  remoteUrl?: string;
  publicId?: string;
}

export interface IAssessmentExtractionSource {
  fileUrl: string;
  fileUrls?: string[];
  fileNames?: string[];
  publicId?: string | null;
  publicIds?: string[];
  resourceType?: 'raw' | 'image';
  fileName: string;
  fileType: 'pdf' | 'image';
  pageNumber: number;
  totalPages: number;
  updatedAt?: string | null;
}

export function mapBackendExtractionSource(raw: any): IAssessmentExtractionSource | null {
  if (!raw || typeof raw !== 'object') return null;
  const rawUrls: string[] = Array.isArray(raw.file_urls || raw.fileUrls)
    ? (raw.file_urls || raw.fileUrls).filter((u: any) => typeof u === 'string' && u.trim().length > 0)
    : [];
  const fileUrl = String(raw.file_url || raw.fileUrl || rawUrls[0] || '').trim();
  if (!fileUrl) return null;

  const fileType: 'pdf' | 'image' = (raw.file_type || raw.fileType) === 'image' ? 'image' : 'pdf';
  const rawNames: string[] = Array.isArray(raw.file_names || raw.fileNames)
    ? (raw.file_names || raw.fileNames).filter((n: any) => typeof n === 'string')
    : [];
  const rawPublicIds: string[] = Array.isArray(raw.public_ids || raw.publicIds)
    ? (raw.public_ids || raw.publicIds).filter((p: any) => typeof p === 'string' && p.trim().length > 0)
    : [];
  const totalPages = Math.max(
    1,
    Number(raw.total_pages ?? raw.totalPages ?? (fileType === 'image' && rawUrls.length > 0 ? rawUrls.length : 1)) || 1
  );
  const pageNumber = Math.max(1, Math.min(totalPages, Number(raw.page_number ?? raw.pageNumber ?? 1) || 1));

  return {
    fileUrl,
    ...(rawUrls.length > 0 ? { fileUrls: rawUrls } : {}),
    ...(rawNames.length > 0 ? { fileNames: rawNames } : {}),
    publicId: raw.public_id ?? raw.publicId ?? rawPublicIds[0] ?? null,
    ...(rawPublicIds.length > 0 ? { publicIds: rawPublicIds } : {}),
    resourceType: (raw.resource_type || raw.resourceType) === 'image' || fileType === 'image' ? 'image' : 'raw',
    fileName: String(raw.file_name || raw.fileName || (fileType === 'pdf' ? 'document.pdf' : 'image.webp')).trim(),
    fileType,
    pageNumber,
    totalPages,
    updatedAt: raw.updated_at ? new Date(raw.updated_at).toISOString() : (raw.updatedAt || null)
  };
}

export function toBackendExtractionSourcePayload(
  source: IAssessmentExtractionSource | null | undefined
): Record<string, any> | null {
  if (!source || !source.fileUrl) return null;
  return {
    file_url: source.fileUrl,
    ...(source.fileUrls && source.fileUrls.length > 0 ? { file_urls: source.fileUrls } : {}),
    ...(source.fileNames && source.fileNames.length > 0 ? { file_names: source.fileNames } : {}),
    public_id: source.publicId ?? null,
    ...(source.publicIds && source.publicIds.length > 0 ? { public_ids: source.publicIds } : {}),
    resource_type: source.resourceType || (source.fileType === 'image' ? 'image' : 'raw'),
    file_name: source.fileName || (source.fileType === 'image' ? 'image.webp' : 'document.pdf'),
    file_type: source.fileType,
    page_number: Math.max(1, Number(source.pageNumber) || 1),
    total_pages: Math.max(1, Number(source.totalPages) || 1)
  };
}

export interface ICachedFileSession {
  fileName: string;
  fileType: 'pdf' | 'image';
  file: File | Blob | null;
  pageNumber: number;
  canvas: HTMLCanvasElement | null;
  dataUrl: string | null;
  totalPages?: number;
  lastSelectedRange?: { startPage: number; endPage: number };
  uploadedImages?: IPersistedImageEntry[];
  pageScopeMode?: PageScopeMode;
  extractionMode?: AiExtractionMode;
  stagedQuestions?: IStagedQuestion[];
  targetModuleIndex?: ModuleIndex;
  remoteFileUrl?: string | null;
  remoteFileUrls?: string[];
  remoteFileNames?: string[];
  remotePublicId?: string | null;
  remotePublicIds?: string[];
  remoteResourceType?: 'raw' | 'image';
  remoteUpdatedAt?: string | null;
}

export interface IAiExtractionSessionRecord {
  assessmentId: string;
  fileName: string;
  fileType: 'pdf' | 'image';
  fileBlob: File | Blob | null;
  fileBytes?: ArrayBuffer | null;
  fileMimeType?: string;
  uploadedImages: IPersistedImageEntry[];
  pageNumber: number;
  totalPages: number;
  currentDataUrl: string | null;
  lastSelectedRange?: { startPage: number; endPage: number };
  pageScopeMode: PageScopeMode;
  extractionMode: AiExtractionMode;
  stagedQuestions: IStagedQuestion[];
  targetModuleIndex?: ModuleIndex;
  currentStep: AiExtractionStep;
  remoteFileUrl?: string | null;
  remoteFileUrls?: string[];
  remoteFileNames?: string[];
  remotePublicId?: string | null;
  remotePublicIds?: string[];
  remoteResourceType?: 'raw' | 'image';
  remoteUpdatedAt?: string | null;
  updatedAt: number;
}
