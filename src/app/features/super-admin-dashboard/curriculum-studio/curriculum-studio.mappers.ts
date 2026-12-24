import { AcademicTermCode, CurriculumCode, IAssessmentExtractionSource } from '@core/models';
import {
  CurriculumTrackTermMeta,
  curriculumHasTerms
} from '../../../core/constants/curriculum-tree.constant';
import { AssessmentDraft } from '../../../core/offline-db/assessment-draft.models';
import {
  AssessmentItem,
  AssessmentSettingsFormValue
} from '../assessment-studio/assessment-studio.models';
import { AssessmentAdminItem, UnitPackageAdminItem } from './curriculum-studio.models';
import {
  LectureFormValue,
  UnitFormValue
} from './unit-and-lecture-modals/unit-and-lecture-modals.component';

export interface NewAssessmentFormState {
  titleAr: string;
  type: 'QUIZ' | 'HOMEWORK' | 'COMPREHENSIVE_EXAM';
  durationMinutes: number;
  passPercentage?: number;
  maxAttempts?: number;
  calculatorType: 'NONE' | 'DESMOS';
  xpReward: number | null;
  referenceSheetUrl: string | null;
  requiresTeacherReview: boolean;
  requiresPassToUnlockNext: boolean;
  lectureId: string | null;
  isMultiModule: boolean;
  module1TimeMinutes: number;
  module2TimeMinutes: number;
  isScheduled?: boolean;
  availableFrom?: string | null;
  availableUntil?: string | null;
  isFree?: boolean;
}

export interface CurriculumScope {
  curriculum: CurriculumCode;
  gradeLevel: string;
  term: AcademicTermCode;
}

export function emptyUnitForm(price: number): UnitFormValue {
  return {
    titleAr: '',
    titleEn: '',
    priceEgp: price,
    originalPriceEgp: null,
    discountPercentage: null,
    isDiscounted: false,
    type: 'STUDY_UNIT'
  };
}

export function emptyLectureForm(): LectureFormValue {
  return {
    titleAr: '',
    youtubeUrl: '',
    googleDrivePdfFileId: '',
    pdfMaterials: [{ title: '', fileId: '' }],
    isPrintAllowed: true,
    durationMinutes: 0,
    isFreeTrial: false,
    xpReward: null
  };
}

export function emptyNewAssessmentForm(targetLectureId?: string | null): NewAssessmentFormState {
  return {
    titleAr: '',
    type: 'QUIZ',
    durationMinutes: 20,
    passPercentage: 60,
    maxAttempts: 3,
    calculatorType: 'NONE',
    xpReward: null,
    referenceSheetUrl: null,
    requiresTeacherReview: false,
    requiresPassToUnlockNext: true,
    lectureId: targetLectureId || null,
    isMultiModule: false,
    module1TimeMinutes: 35,
    module2TimeMinutes: 35,
    isScheduled: false,
    availableFrom: null,
    availableUntil: null,
    isFree: false
  };
}

export function mapNewAssessmentFormToSettings(
  f: NewAssessmentFormState,
  unit: UnitPackageAdminItem | null,
  scope: CurriculumScope,
  tracks?: readonly CurriculumTrackTermMeta[]
): AssessmentSettingsFormValue {
  const curriculum = unit?.curriculum || scope.curriculum;
  const gradeLevel = unit?.gradeLevel || scope.gradeLevel;
  const hasTerms = curriculumHasTerms(curriculum, gradeLevel, tracks);
  return {
    assessmentType: f.type,
    titleAr: f.titleAr,
    titleEn: f.titleAr,
    curriculum,
    gradeLevel,
    term: hasTerms ? (unit?.term ?? scope.term) : null,
    unitPackageId: unit?.id || null,
    lectureId: f.lectureId,
    durationMinutes: f.durationMinutes,
    isMultiModule: f.isMultiModule,
    module1TimeMinutes: f.module1TimeMinutes,
    module2TimeMinutes: f.module2TimeMinutes,
    passPercentage: f.passPercentage ?? 60,
    maxAttempts: f.maxAttempts ?? (f.type === 'HOMEWORK' ? 5 : 3),
    isScheduled: !!f.isScheduled,
    availableFrom: f.availableFrom ?? null,
    availableUntil: f.availableUntil ?? null,
    calculatorType: f.calculatorType,
    referenceSheetUrl: f.referenceSheetUrl,
    isPlacementTest: false,
    isFree: f.type === 'HOMEWORK' ? false : !!f.isFree,
    requiresTeacherReview: f.requiresTeacherReview,
    requiresPassToUnlockNext: f.requiresPassToUnlockNext,
    xpReward: f.xpReward
  };
}

export function mapSettingsToNewAssessmentForm(
  next: AssessmentSettingsFormValue
): NewAssessmentFormState {
  return {
    titleAr: next.titleAr,
    type: next.assessmentType,
    durationMinutes: next.durationMinutes,
    passPercentage: next.passPercentage,
    maxAttempts: next.maxAttempts,
    calculatorType: next.calculatorType,
    xpReward: next.xpReward ?? null,
    referenceSheetUrl: next.referenceSheetUrl,
    requiresTeacherReview: next.requiresTeacherReview,
    requiresPassToUnlockNext: next.requiresPassToUnlockNext !== false,
    lectureId: next.lectureId,
    isMultiModule: next.isMultiModule,
    module1TimeMinutes: next.module1TimeMinutes,
    module2TimeMinutes: next.module2TimeMinutes,
    isScheduled: next.isScheduled,
    availableFrom: next.availableFrom,
    availableUntil: next.availableUntil,
    isFree: next.assessmentType === 'HOMEWORK' ? false : !!next.isFree
  };
}

function sanitizeDrivePdfId(raw: string): { ok: true; value: string } | { ok: false } {
  let driveId = (raw || '').trim();
  if (!driveId) return { ok: true, value: '' };
  if (driveId.includes('drive.google.com')) {
    const match = driveId.match(/[-\w]{25,}/);
    if (match) driveId = match[0];
  }
  if (driveId.match(/\.(exe|zip|rar|mp4|avi|docx|xlsx|pptx|png|jpg|jpeg)$/i)) {
    return { ok: false };
  }
  return { ok: true, value: driveId };
}

export function validateAndSanitizeLectureForm(
  form: LectureFormValue
):
  | {
      ok: true;
      driveId: string;
      pdfMaterials: { title: string; fileId: string; isPrintAllowed: boolean }[];
      hasVideo: boolean;
    }
  | { ok: false; text: string; type: 'warning' | 'error' } {
  if (
    form.xpReward !== null &&
    form.xpReward !== undefined &&
    (form.xpReward as any) !== '' &&
    (Number.isNaN(Number(form.xpReward)) || Number(form.xpReward) < 0)
  ) {
    return { ok: false, text: 'نقاط XP يجب أن تكون صفراً أو أكبر', type: 'warning' };
  }

  const rawItems =
    Array.isArray(form.pdfMaterials) && form.pdfMaterials.length > 0
      ? form.pdfMaterials
      : form.googleDrivePdfFileId?.trim()
        ? [{ title: '', fileId: form.googleDrivePdfFileId }]
        : [];

  const sanitizedMaterials: { title: string; fileId: string; isPrintAllowed: boolean }[] = [];
  for (const item of rawItems) {
    const res = sanitizeDrivePdfId(item.fileId || '');
    if (!res.ok) {
      return { ok: false, text: 'مسموح بملفات PDF فقط', type: 'error' };
    }
    if (res.value) {
      sanitizedMaterials.push({
        title: (item.title || '').trim(),
        fileId: res.value,
        isPrintAllowed: !!form.isPrintAllowed
      });
    }
  }

  if (sanitizedMaterials.length === 0 && form.googleDrivePdfFileId?.trim()) {
    const fallback = sanitizeDrivePdfId(form.googleDrivePdfFileId);
    if (!fallback.ok) {
      return { ok: false, text: 'مسموح بملفات PDF فقط', type: 'error' };
    }
    if (fallback.value) {
      sanitizedMaterials.push({
        title: '',
        fileId: fallback.value,
        isPrintAllowed: !!form.isPrintAllowed
      });
    }
  }

  const driveId = sanitizedMaterials[0]?.fileId || '';
  if (!form.youtubeUrl?.trim() && !driveId) {
    return { ok: false, text: 'أدخل رابط فيديو أو ملف PDF على الأقل', type: 'warning' };
  }
  return {
    ok: true,
    driveId,
    pdfMaterials: sanitizedMaterials,
    hasVideo: !!(form.youtubeUrl && form.youtubeUrl.trim())
  };
}

export function computeUnitDiscount(form: UnitFormValue): {
  isDiscountActive: boolean;
  originalPrice: number | null;
  discountPct: number | null;
} {
  const isDiscountActive =
    form.isDiscounted && !!form.originalPriceEgp && form.originalPriceEgp > form.priceEgp;
  const originalPrice = isDiscountActive ? Number(form.originalPriceEgp) : null;
  const discountPct = isDiscountActive
    ? form.discountPercentage
      ? Number(form.discountPercentage)
      : Math.round(((originalPrice! - form.priceEgp) / originalPrice!) * 100)
    : null;
  return { isDiscountActive, originalPrice, discountPct };
}

export function toAssessmentItem(
  asm: AssessmentAdminItem,
  scope: CurriculumScope,
  tracks?: readonly CurriculumTrackTermMeta[]
): AssessmentItem {
  const hasTerms = curriculumHasTerms(scope.curriculum, scope.gradeLevel, tracks);
  return {
    id: asm.id,
    unitId: asm.unitId || null,
    lectureId: asm.lectureId ?? null,
    titleAr: asm.titleAr || '',
    titleEn: asm.titleEn || asm.titleAr || '',
    curriculum: scope.curriculum,
    gradeLevel: scope.gradeLevel,
    term: hasTerms ? scope.term : null,
    calculatorType: asm.calculatorType || 'NONE',
    referenceSheetUrl: asm.referenceSheetUrl || null,
    extractionSource: asm.extractionSource || null,
    durationMinutes: asm.durationMinutes || 30,
    isMultiModule: !!asm.isMultiModule,
    module1TimeMinutes: asm.module1TimeMinutes ?? 35,
    module2TimeMinutes: asm.module2TimeMinutes ?? 35,
    passPercentage: asm.passPercentage ?? 60,
    maxAttempts: asm.maxAttempts ?? (asm.type === 'HOMEWORK' ? 5 : 3),
    isScheduled: asm.isScheduled ?? !!(asm.availableFrom || asm.availableUntil),
    availableFrom: asm.availableFrom ?? null,
    availableUntil: asm.availableUntil ?? null,
    totalPoints: (asm.questions || []).reduce((sum, q) => sum + (q.points || 1), 0),
    isPublished: asm.isPublished ?? true,
    isPlacementTest: !!asm.isPlacementTest,
    isFree: !!asm.isFree,
    assessmentType: asm.type || 'QUIZ',
    type: asm.type || 'QUIZ',
    xpReward: asm.xpReward ?? null,
    requiresTeacherReview: !!asm.requiresTeacherReview,
    requiresPassToUnlockNext: asm.requiresPassToUnlockNext !== false,
    submissionsCount: asm.submissionsCount || 0,
    questions: asm.questions || []
  };
}

export function toAssessmentAdminItem(asm: AssessmentItem): AssessmentAdminItem {
  return {
    id: asm.id,
    unitId: asm.unitId || '',
    lectureId: asm.lectureId ?? null,
    titleAr: asm.titleAr || '',
    titleEn: asm.titleEn || '',
    type: (asm.type || asm.assessmentType || 'QUIZ') as
      | 'QUIZ'
      | 'HOMEWORK'
      | 'COMPREHENSIVE_EXAM',
    calculatorType: asm.calculatorType || 'NONE',
    durationMinutes: asm.durationMinutes || 30,
    isMultiModule: !!asm.isMultiModule,
    module1TimeMinutes: asm.module1TimeMinutes,
    module2TimeMinutes: asm.module2TimeMinutes,
    passPercentage: asm.passPercentage ?? 60,
    maxAttempts: asm.maxAttempts ?? (asm.type === 'HOMEWORK' ? 5 : 3),
    isScheduled: asm.isScheduled ?? !!(asm.availableFrom || asm.availableUntil),
    availableFrom: asm.availableFrom ?? null,
    availableUntil: asm.availableUntil ?? null,
    isPublished: asm.isPublished ?? true,
    isPlacementTest: !!asm.isPlacementTest,
    isFree: !!asm.isFree,
    xpReward: asm.xpReward ?? null,
    referenceSheetUrl: asm.referenceSheetUrl || null,
    extractionSource: asm.extractionSource || null,
    requiresTeacherReview: !!asm.requiresTeacherReview,
    requiresPassToUnlockNext: asm.requiresPassToUnlockNext !== false,
    submissionsCount: asm.submissionsCount || 0,
    questions: asm.questions || []
  };
}

export function buildRestoredDraftAssessmentItem(
  draft: AssessmentDraft,
  units: readonly UnitPackageAdminItem[]
): AssessmentAdminItem {
  const targetId = draft.assessmentId || draft.draftId;
  let existingExtractionSource: IAssessmentExtractionSource | null = null;
  for (const unit of units || []) {
    const found = (unit.assessments || []).find((a) => a.id === targetId);
    if (found?.extractionSource) {
      existingExtractionSource = found.extractionSource;
      break;
    }
  }
  return {
    id: targetId,
    unitId: draft.unitId || '',
    lectureId: draft.lectureId || null,
    titleAr: draft.titleAr || '',
    titleEn: draft.titleEn || '',
    type: (draft.assessmentType as any) || 'QUIZ',
    calculatorType: draft.calculatorType || 'NONE',
    durationMinutes: draft.durationMinutes || 20,
    isMultiModule: !!draft.isMultiModule,
    module1TimeMinutes: draft.module1TimeMinutes ?? 35,
    module2TimeMinutes: draft.module2TimeMinutes ?? 35,
    passPercentage: draft.passPercentage ?? 60,
    maxAttempts: draft.maxAttempts ?? 3,
    isScheduled: !!draft.isScheduled,
    availableFrom: draft.availableFrom ?? null,
    availableUntil: draft.availableUntil ?? null,
    isPlacementTest: !!draft.isPlacementTest,
    submissionsCount: 0,
    referenceSheetUrl: draft.referenceSheetUrl || null,
    extractionSource: existingExtractionSource,
    requiresTeacherReview: !!draft.requiresTeacherReview,
    questions: (draft.questions || []).map((q, idx) => ({
      id: q.id || `q_${idx}`,
      order: q.order || idx + 1,
      type: q.type,
      textAr: q.textAr || '',
      questionImageUrl: q.questionImageUrl || null,
      options: q.options || [],
      correctOptionIndex: q.correctOptionIndex ?? 0,
      acceptedAnswers: q.acceptedAnswers || [],
      points: q.points || 5,
      moduleIndex: q.moduleIndex === 2 ? 2 : 1,
      explanationAr: q.explanationAr || '',
      youtubeSolutionUrl: q.youtubeSolutionUrl || null
    }))
  };
}

export function formatScheduleDateTimeLabel(iso: string | null | undefined, isArabic: boolean): string {
  if (!iso) return '';
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso;
  return parsed.toLocaleString(isArabic ? 'ar-EG' : 'en-US', {
    dateStyle: 'short',
    timeStyle: 'short'
  });
}
