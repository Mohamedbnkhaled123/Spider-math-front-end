import { combinePhoneWithDialCode } from '../../../core/utils/phone-validator.util';
import {
  CANONICAL_CURRICULUM_TREE,
  INTERNATIONAL_DIVISIONS_DATA
} from '../../../core/constants/curriculum-tree.constant';
import { ICurriculumTrack } from '@core/models';
import {
  ADMIN_GULF_COUNTRIES,
  normalizeCountryCode
} from '../shared/admin-curriculum-catalog.service';
import {
  PromoteStudentsResponse,
  StudentAdminSummary
} from './students-subscriptions-devices.models';
import {
  getCurriculumDisplayLabel,
  getGradeDisplayLabel,
  normalizePromotionCurriculum
} from './student-promotion.util';
import { StudentsCategoryTab } from './students-reload-state.helper';

export interface IStudentFilterOption {
  readonly key: string;
  readonly label: string;
  readonly count: number;
}

export interface IStudentGradeGroup {
  readonly gradeKey: string;
  readonly gradeLabel: string;
  readonly students: StudentAdminSummary[];
}

export interface IStudentCurriculumGroup {
  readonly curriculumKey: string;
  readonly curriculumLabel: string;
  readonly totalCount: number;
  readonly grades: IStudentGradeGroup[];
}

const CURRICULUM_SORT_ORDER: Record<string, number> = {
  EGYPTIAN: 1,
  GULF: 2,
  INTERNATIONAL: 3,
  AMERICAN: 4,
  PARENT: 99
};

export function resolveStudentCurriculumKey(student: StudentAdminSummary): string {
  if (student.role === 'PARENT') return 'PARENT';
  const normalized = normalizePromotionCurriculum(student.curriculum, student.gradeLevel);
  if (normalized) return normalized;
  const raw = String(student.curriculum || '').trim().toUpperCase();
  return raw || 'OTHER';
}

export function resolveStudentGradeKey(student: StudentAdminSummary): string {
  if (student.role === 'PARENT') return 'PARENT';
  const raw = String(student.gradeLevel || '').trim().toUpperCase();
  return raw || 'UNASSIGNED';
}

export function resolveStudentCountryCode(student: StudentAdminSummary): string {
  return normalizeCountryCode(student.country);
}

export function resolveStudentIntlDivision(student: StudentAdminSummary): string {
  const gradeKey = resolveStudentGradeKey(student);
  for (const div of INTERNATIONAL_DIVISIONS_DATA) {
    const matches = div.stages.some((st) => st.gradeCodes.includes(gradeKey));
    if (matches) return div.code;
  }
  if (gradeKey.startsWith('US_') || gradeKey.startsWith('SAT') || gradeKey.startsWith('EST') || gradeKey.startsWith('ACT')) {
    return 'AMERICAN_CURRICULUM';
  }
  if (gradeKey.startsWith('IGCSE') || gradeKey.startsWith('UK_') || gradeKey.startsWith('YEAR_')) {
    return 'BRITISH_CURRICULUM';
  }
  return '';
}

export function computeStudentsUserCounts(list: StudentAdminSummary[]) {
  const isActiveStudent = (s: StudentAdminSummary) =>
    (s.role === 'STUDENT' || !s.role) && !s.isArchived;
  return {
    all: list.filter((s) => !s.isArchived).length,
    activeStudents: list.filter((s) => isActiveStudent(s) && s.hasActiveSubscription).length,
    inactiveStudents: list.filter((s) => isActiveStudent(s) && !s.hasActiveSubscription).length,
    archived: list.filter((s) => (s.role === 'STUDENT' || !s.role) && !!s.isArchived).length,
    parents: list.filter((s) => s.role === 'PARENT').length
  };
}

/**
 * Builds a clean WhatsApp chat URL (https://wa.me/<digits>) using the student's
 * stored country code when the phone does not already carry an international prefix.
 */
export function buildStudentWhatsAppUrl(
  rawPhone?: string | null,
  country?: string | null
): string | null {
  const trimmed = String(rawPhone || '').trim();
  if (!trimmed) return null;
  const combined = combinePhoneWithDialCode(trimmed, country || 'EG');
  const digits = combined.replace(/[^\d]/g, '');
  if (digits.length < 8) return null;
  return `https://wa.me/${digits}`;
}

export function filterStudentsByCategory(
  students: StudentAdminSummary[],
  category: StudentsCategoryTab
): StudentAdminSummary[] {
  if (category === 'ARCHIVED') {
    return students.filter((s) => (s.role === 'STUDENT' || !s.role) && !!s.isArchived);
  }
  if (category === 'PARENTS') {
    return students.filter((s) => s.role === 'PARENT');
  }
  if (category === 'ACTIVE_STUDENTS') {
    return students.filter(
      (s) => (s.role === 'STUDENT' || !s.role) && !s.isArchived && s.hasActiveSubscription
    );
  }
  if (category === 'INACTIVE_STUDENTS') {
    return students.filter(
      (s) => (s.role === 'STUDENT' || !s.role) && !s.isArchived && !s.hasActiveSubscription
    );
  }
  return students.filter((s) => !s.isArchived);
}

export function buildCurriculumFilterOptions(
  students: StudentAdminSummary[],
  isArabic: boolean
): IStudentFilterOption[] {
  const map = new Map<string, { label: string; count: number }>();

  for (const track of CANONICAL_CURRICULUM_TREE) {
    map.set(track.code, {
      label: isArabic ? track.titleAr : track.titleEn,
      count: 0
    });
  }

  for (const s of students) {
    if (s.role === 'PARENT') continue;
    const key = resolveStudentCurriculumKey(s);
    const existing = map.get(key);
    if (existing) {
      existing.count += 1;
    } else {
      map.set(key, {
        label: getCurriculumDisplayLabel(s.curriculum, s.gradeLevel, isArabic),
        count: 1
      });
    }
  }

  return Array.from(map.entries())
    .sort(([a], [b]) => (CURRICULUM_SORT_ORDER[a] ?? 50) - (CURRICULUM_SORT_ORDER[b] ?? 50))
    .map(([key, value]) => ({ key, label: value.label, count: value.count }));
}

export function buildGulfCountryFilterOptions(
  students: StudentAdminSummary[],
  isArabic: boolean
): IStudentFilterOption[] {
  const gulfStudents = students.filter(
    (s) => s.role !== 'PARENT' && resolveStudentCurriculumKey(s) === 'GULF'
  );
  return ADMIN_GULF_COUNTRIES.map((country) => ({
    key: country.code,
    label: isArabic ? country.shortNameAr : country.shortNameEn,
    count: gulfStudents.filter((s) => resolveStudentCountryCode(s) === country.code).length
  }));
}

export function buildIntlDivisionFilterOptions(
  students: StudentAdminSummary[],
  isArabic: boolean
): IStudentFilterOption[] {
  const intlStudents = students.filter(
    (s) => s.role !== 'PARENT' && resolveStudentCurriculumKey(s) === 'INTERNATIONAL'
  );
  return INTERNATIONAL_DIVISIONS_DATA.map((div) => ({
    key: div.code,
    label: isArabic ? div.nameAr : div.nameEn,
    count: intlStudents.filter((s) => resolveStudentIntlDivision(s) === div.code).length
  }));
}

export function buildGradeFilterOptions(
  students: StudentAdminSummary[],
  selectedCurriculum: string,
  isArabic: boolean,
  gulfCountryFilter = 'ALL',
  intlDivisionFilter = 'ALL',
  tracks?: readonly ICurriculumTrack[]
): IStudentFilterOption[] {
  const map = new Map<string, { label: string; count: number; order?: number }>();

  if (selectedCurriculum === 'AMERICAN') {
    const americanTrack = CANONICAL_CURRICULUM_TREE.find((c) => c.code === 'AMERICAN');
    (americanTrack?.grades || []).forEach((g, idx) => {
      map.set(g.code.toUpperCase(), {
        label: isArabic ? `${g.shortLabelAr} — ${g.titleAr}` : `${g.shortLabelEn} — ${g.titleEn}`,
        count: 0,
        order: idx
      });
    });
  }

  for (const s of students) {
    if (s.role === 'PARENT') continue;
    if (selectedCurriculum !== 'ALL' && resolveStudentCurriculumKey(s) !== selectedCurriculum) {
      continue;
    }
    if (
      selectedCurriculum === 'GULF' &&
      gulfCountryFilter !== 'ALL' &&
      resolveStudentCountryCode(s) !== gulfCountryFilter
    ) {
      continue;
    }
    if (
      selectedCurriculum === 'INTERNATIONAL' &&
      intlDivisionFilter !== 'ALL' &&
      resolveStudentIntlDivision(s) !== intlDivisionFilter
    ) {
      continue;
    }
    const gradeKey = resolveStudentGradeKey(s);
    const existing = map.get(gradeKey);
    if (existing) {
      existing.count += 1;
    } else {
      map.set(gradeKey, {
        label: getGradeDisplayLabel(s.curriculum, s.gradeLevel, isArabic, tracks),
        count: 1
      });
    }
  }

  return Array.from(map.entries())
    .sort(([, a], [, b]) => {
      if (a.order !== undefined && b.order !== undefined) return a.order - b.order;
      if (a.order !== undefined) return -1;
      if (b.order !== undefined) return 1;
      return a.label.localeCompare(b.label, isArabic ? 'ar' : 'en');
    })
    .map(([key, value]) => ({ key, label: value.label, count: value.count }));
}

export function filterStudentsDirectory(params: {
  students: StudentAdminSummary[];
  category: StudentsCategoryTab;
  curriculumFilter: string;
  gulfCountryFilter?: string;
  intlDivisionFilter?: string;
  gradeFilter: string;
  searchQuery: string;
}): StudentAdminSummary[] {
  let list = filterStudentsByCategory(params.students, params.category);

  if (params.category !== 'PARENTS') {
    if (params.curriculumFilter && params.curriculumFilter !== 'ALL') {
      list = list.filter(
        (s) => s.role !== 'PARENT' && resolveStudentCurriculumKey(s) === params.curriculumFilter
      );
    }
    if (
      params.curriculumFilter === 'GULF' &&
      params.gulfCountryFilter &&
      params.gulfCountryFilter !== 'ALL'
    ) {
      list = list.filter(
        (s) => s.role !== 'PARENT' && resolveStudentCountryCode(s) === params.gulfCountryFilter
      );
    }
    if (
      params.curriculumFilter === 'INTERNATIONAL' &&
      params.intlDivisionFilter &&
      params.intlDivisionFilter !== 'ALL'
    ) {
      list = list.filter(
        (s) => s.role !== 'PARENT' && resolveStudentIntlDivision(s) === params.intlDivisionFilter
      );
    }
    if (params.gradeFilter && params.gradeFilter !== 'ALL') {
      list = list.filter(
        (s) => s.role !== 'PARENT' && resolveStudentGradeKey(s) === params.gradeFilter
      );
    }
  }

  const q = params.searchQuery.trim().toLowerCase();
  if (!q) return list;

  return list.filter(
    (s) =>
      s.name.toLowerCase().includes(q) ||
      s.haCode.toLowerCase().includes(q) ||
      (s.phone && s.phone.includes(q)) ||
      (s.parentPhone && s.parentPhone.includes(q)) ||
      (s.email && s.email.toLowerCase().includes(q))
  );
}

/**
 * Organizes students hierarchically by Curriculum -> Grade so the directory
 * never mixes students across different curricula and grade levels.
 */
export function groupStudentsByCurriculumAndGrade(
  students: StudentAdminSummary[],
  isArabic: boolean,
  tracks?: readonly ICurriculumTrack[]
): IStudentCurriculumGroup[] {
  const curriculumMap = new Map<
    string,
    { label: string; grades: Map<string, { label: string; students: StudentAdminSummary[] }> }
  >();

  for (const student of students) {
    const isParent = student.role === 'PARENT';
    const cKey = resolveStudentCurriculumKey(student);
    const cLabel = isParent
      ? isArabic
        ? 'أولياء الأمور'
        : 'Parents'
      : getCurriculumDisplayLabel(student.curriculum, student.gradeLevel, isArabic);

    let cBucket = curriculumMap.get(cKey);
    if (!cBucket) {
      cBucket = { label: cLabel, grades: new Map() };
      curriculumMap.set(cKey, cBucket);
    }

    const gKey = resolveStudentGradeKey(student);
    const gLabel = isParent
      ? isArabic
        ? 'حسابات أولياء الأمور'
        : 'Parent Accounts'
      : getGradeDisplayLabel(student.curriculum, student.gradeLevel, isArabic, tracks);

    let gBucket = cBucket.grades.get(gKey);
    if (!gBucket) {
      gBucket = { label: gLabel, students: [] };
      cBucket.grades.set(gKey, gBucket);
    }
    gBucket.students.push(student);
  }

  return Array.from(curriculumMap.entries())
    .sort(([a], [b]) => (CURRICULUM_SORT_ORDER[a] ?? 50) - (CURRICULUM_SORT_ORDER[b] ?? 50))
    .map(([curriculumKey, cData]) => {
      const grades = Array.from(cData.grades.entries())
        .sort(([, a], [, b]) => a.label.localeCompare(b.label, isArabic ? 'ar' : 'en'))
        .map(([gradeKey, gData]) => ({
          gradeKey,
          gradeLabel: gData.label,
          students: gData.students
        }));
      const totalCount = grades.reduce((sum, g) => sum + g.students.length, 0);
      return {
        curriculumKey,
        curriculumLabel: cData.label,
        totalCount,
        grades
      };
    });
}

export function mergeAvailableUnitsLists(realUnits: any[], inputUnits: any[]): any[] {
  const merged = new Map<string, any>();
  for (const u of realUnits || []) {
    const uid = String(u?.id || u?._id || '');
    if (uid) merged.set(uid, u);
  }
  for (const u of inputUnits || []) {
    const uid = String(u?.id || u?._id || '');
    if (!uid) continue;
    merged.set(uid, merged.has(uid) ? { ...merged.get(uid), ...u } : u);
  }
  return Array.from(merged.values());
}

export function buildPromotionStudentPatches(
  students: StudentAdminSummary[],
  result: PromoteStudentsResponse
): StudentAdminSummary[] {
  const currentById = new Map(students.map((s) => [s.id, s]));
  const patches: StudentAdminSummary[] = [];

  for (const item of result.promoted || []) {
    const existing = currentById.get(item.studentId);
    if (!existing) continue;
    const isGradeReset = result.mode === 'GRADE';
    patches.push({
      ...existing,
      gradeLevel: item.toGrade || existing.gradeLevel,
      academicTerm: (item.toTerm ?? existing.academicTerm ?? null) as 'TERM_1' | 'TERM_2' | null,
      ...(isGradeReset
        ? { totalXp: 0, hasActiveSubscription: false, subscriptionStatus: 'CANCELLED' as const }
        : {})
    });
  }

  const nowIso = new Date().toISOString();
  for (const item of result.archived || []) {
    const existing = currentById.get(item.studentId);
    if (!existing) continue;
    patches.push({
      ...existing,
      isArchived: true,
      archivedAt: nowIso,
      graduationStatus: 'GRADUATED',
      graduatedFromGrade: item.fromGrade || existing.gradeLevel,
      graduatedAt: nowIso,
      isLeaderboardHidden: true
    });
  }

  return patches;
}

export function buildArchivedStudentPatch(
  student: StudentAdminSummary,
  archived: boolean
): StudentAdminSummary {
  const nowIso = new Date().toISOString();
  return {
    ...student,
    isArchived: archived,
    archivedAt: archived ? nowIso : null,
    graduationStatus: archived ? 'GRADUATED' : 'ACTIVE',
    graduatedFromGrade: archived
      ? student.graduatedFromGrade || student.gradeLevel
      : student.graduatedFromGrade,
    isLeaderboardHidden: archived
  };
}

export function buildPermanentDeleteDialogCopy(
  target: StudentAdminSummary | null,
  isArabic: boolean
): { title: string; message: string; confirmLabel: string; successToast: string; errorToast: string } {
  if (!target) {
    return {
      title: isArabic ? 'تأكيد الحذف النهائي' : 'Confirm Permanent Deletion',
      message: '',
      confirmLabel: isArabic ? 'حذف نهائي' : 'Delete Permanently',
      successToast: '',
      errorToast: isArabic ? 'تعذر حذف الحساب نهائياً.' : 'Failed to permanently delete account.'
    };
  }

  const isParent = target.role === 'PARENT';
  const codeSuffix = !isParent && target.haCode ? ` (${target.haCode})` : '';

  if (isParent) {
    return {
      title: isArabic ? 'تأكيد حذف حساب ولي الأمر نهائياً' : 'Confirm Permanent Parent Deletion',
      message: isArabic
        ? `هل أنتِ متأكدة من حذف حساب ولي الأمر «${target.name}» نهائياً؟ سيتم مسح الحساب والإشعارات واشتراكات التنبيهات والتقييمات والبيانات المرتبطة به بالكامل، ولن تتأثر حسابات الأبناء أو درجاتهم.`
        : `Are you sure you want to permanently delete parent account "${target.name}"? The account, notifications, push subscriptions, reviews, and related records will be erased while linked children accounts and grades stay intact.`,
      confirmLabel: isArabic ? 'حذف ولي الأمر نهائياً' : 'Delete Parent Permanently',
      successToast: isArabic
        ? `تم حذف حساب ولي الأمر ${target.name} وجميع بياناته نهائياً`
        : `Permanently deleted parent ${target.name} and all related data`,
      errorToast: isArabic ? 'تعذر حذف حساب ولي الأمر.' : 'Failed to delete parent account.'
    };
  }

  return {
    title: isArabic ? 'تأكيد حذف الطالب نهائياً' : 'Confirm Permanent Student Deletion',
    message: isArabic
      ? `هل أنتِ متأكدة من حذف حساب الطالب «${target.name}»${codeSuffix} نهائياً؟ سيتم مسح كل ما يتعلق به: الاشتراكات، التسليمات وصور الحلول، سجل المشاهدة، النقاط، الشهادات، عضوية وحضور اللايف، بنك الأخطاء، ملاحظات ولي الأمر، الإشعارات، اختبار تحديد المستوى، وبيانات التسجيل.`
      : `Are you sure you want to permanently delete student "${target.name}"${codeSuffix}? Everything related will be erased: subscriptions, submissions and uploaded photos, watch history, XP logs, certificates, live memberships and attendance, mistake bank, parent notes, notifications, placement attempts, and leads.`,
    confirmLabel: isArabic ? 'حذف نهائي من قاعدة البيانات' : 'Delete Permanently',
    successToast: isArabic
      ? `تم حذف سجل الطالب ${target.name} وجميع بياناته نهائياً`
      : `Permanently deleted student ${target.name} and all related data`,
    errorToast: isArabic ? 'تعذر حذف سجل الطالب.' : 'Failed to delete student account.'
  };
}
