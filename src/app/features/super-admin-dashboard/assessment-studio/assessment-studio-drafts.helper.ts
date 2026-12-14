import { AcademicTermCode, CurriculumCode } from '@core/models';
import { AssessmentDraft } from '../../../core/offline-db/assessment-draft.models';
import {
  AdminGulfCountryCode,
  AdminIntlDivisionCode
} from '../shared/admin-curriculum-catalog.service';
import { AssessmentItem, AssessmentSettingsFormValue } from './assessment-studio.models';

export function buildEmptyAssessmentCreateForm(): AssessmentSettingsFormValue {
  return {
    assessmentType: 'QUIZ',
    titleAr: '',
    titleEn: '',
    curriculum: 'EGYPTIAN',
    gradeLevel: '',
    term: 'TERM_1',
    unitPackageId: null,
    lectureId: null,
    durationMinutes: 45,
    isMultiModule: false,
    module1TimeMinutes: 35,
    module2TimeMinutes: 35,
    passPercentage: 60,
    maxAttempts: 1,
    isScheduled: false,
    availableFrom: null,
    availableUntil: null,
    calculatorType: 'NONE',
    referenceSheetUrl: null,
    isPlacementTest: false,
    requiresTeacherReview: false,
    requiresPassToUnlockNext: true,
    xpReward: null
  };
}

export function buildBaseAssessmentItemFromDraft(
  draft: AssessmentDraft,
  existingList: readonly AssessmentItem[]
): AssessmentItem {
  const existingItem = existingList.find((a) => a.id === (draft.assessmentId || draft.draftId));
  return (
    existingItem || {
      id: draft.assessmentId || draft.draftId,
      titleAr: draft.titleAr || '',
      titleEn: draft.titleEn || '',
      curriculum: draft.curriculum,
      gradeLevel: draft.gradeLevel,
      term: draft.term,
      calculatorType: draft.calculatorType,
      referenceSheetUrl: draft.referenceSheetUrl || null,
      durationMinutes: draft.durationMinutes || 45,
      isMultiModule: !!draft.isMultiModule,
      module1TimeMinutes: draft.module1TimeMinutes || 35,
      module2TimeMinutes: draft.module2TimeMinutes || 35,
      passPercentage: draft.passPercentage || 60,
      maxAttempts: draft.maxAttempts || 1,
      isScheduled: !!draft.isScheduled,
      availableFrom: draft.availableFrom || null,
      availableUntil: draft.availableUntil || null,
      isPlacementTest: !!draft.isPlacementTest,
      requiresTeacherReview: !!draft.requiresTeacherReview,
      requiresPassToUnlockNext: draft.requiresPassToUnlockNext !== false,
      totalPoints:
        draft.totalPoints || (draft.questions || []).reduce((sum, q) => sum + (q.points || 1), 0),
      isPublished: false,
      submissionsCount: 0,
      questions: draft.questions || []
    }
  );
}

export function formatDraftTimestamp(timestamp: number | undefined, isArabic: boolean): string {
  if (!timestamp) return '';
  return new Date(timestamp).toLocaleTimeString(isArabic ? 'ar-EG' : 'en-US', {
    hour: '2-digit',
    minute: '2-digit',
    day: 'numeric',
    month: 'short'
  });
}

export function formatAssessmentScheduleIso(
  iso: string | null | undefined,
  isArabic: boolean
): string {
  if (!iso) return '';
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso;
  return parsed.toLocaleString(isArabic ? 'ar-EG' : 'en-US', {
    dateStyle: 'short',
    timeStyle: 'short'
  });
}

export function validateCreateAssessmentSettings(
  form: AssessmentSettingsFormValue,
  isArabic: boolean
): string | null {
  const rawTitle = (form.titleAr || form.titleEn || '').trim();
  if (!rawTitle) {
    return isArabic ? 'أدخل عنوان الامتحان' : 'Enter assessment title';
  }
  if (form.isScheduled) {
    if (!form.availableFrom && !form.availableUntil) {
      return 'اضبط موعد الجدولة.';
    }
    if (
      form.availableFrom &&
      form.availableUntil &&
      new Date(form.availableUntil) <= new Date(form.availableFrom)
    ) {
      return 'يجب أن يلي الإغلاق البدء.';
    }
  }
  return null;
}

export interface SavedAdminScopeFilters {
  curriculum?: CurriculumCode;
  gulfCountry?: AdminGulfCountryCode;
  intlDivision?: AdminIntlDivisionCode;
  grade?: string;
  term?: AcademicTermCode;
}

export function readSavedAdminScopeFilters(): SavedAdminScopeFilters {
  const res: SavedAdminScopeFilters = {};
  try {
    const savedCurr = localStorage.getItem('spider_admin_selected_curriculum') as CurriculumCode | null;
    if (savedCurr) res.curriculum = savedCurr;

    const savedGulf = localStorage.getItem('spider_admin_selected_gulf_country') as AdminGulfCountryCode | null;
    if (savedGulf && ['SA', 'QA', 'AE', 'KW'].includes(savedGulf)) {
      res.gulfCountry = savedGulf;
    }

    const savedIntl = localStorage.getItem('spider_admin_selected_intl_division') as AdminIntlDivisionCode | null;
    if (savedIntl === 'AMERICAN_CURRICULUM' || savedIntl === 'BRITISH_CURRICULUM') {
      res.intlDivision = savedIntl;
    }

    const savedGrade = localStorage.getItem('spider_admin_selected_grade');
    if (savedGrade) res.grade = savedGrade;

    const savedTerm = localStorage.getItem('spider_admin_selected_term') as AcademicTermCode | null;
    if (savedTerm) res.term = savedTerm;
  } catch {}
  return res;
}
