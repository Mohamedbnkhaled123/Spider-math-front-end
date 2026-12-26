import {
  AcademicTermCode,
  CANONICAL_CURRICULUM_TREE,
  CurriculumCode
} from '../../core/constants/curriculum-tree.constant';
import { ICurriculumTrack } from '@core/models';
import {
  buildAdminNotificationUrl,
  resolveAdminNotificationNavigation
} from '../../core/utils/admin-notification-target.util';
import { AdminUiTriggerService } from '../../core/services/admin-ui-trigger.service';
import { SPIDER_SPA_NAV_EVENT } from '../../core/services/ui-reload-state.service';
import {
  AdminTab,
  AssessmentAdminItem,
  BatchedNotificationItem,
  UnitPackageAdminItem
} from './super-admin-dashboard.models';

export const VALID_ADMIN_TABS: readonly AdminTab[] = [
  'analytics',
  'curriculum',
  'assessments',
  'grading',
  'students',
  'live_groups',
  'leads_cms'
];

export interface PersistedAdminShellPrefs {
  tab: AdminTab | null;
  curriculum: CurriculumCode | null;
  grade: string;
  term: AcademicTermCode | null;
}

export function readPersistedAdminPrefs(): PersistedAdminShellPrefs {
  const prefs: PersistedAdminShellPrefs = {
    tab: null,
    curriculum: null,
    grade: '',
    term: null
  };
  try {
    const savedTab = localStorage.getItem('spider_admin_active_tab') as AdminTab | null;
    if (savedTab && VALID_ADMIN_TABS.includes(savedTab)) {
      prefs.tab = savedTab;
    }
    const savedCurriculum = localStorage.getItem(
      'spider_admin_selected_curriculum'
    ) as CurriculumCode | null;
    if (savedCurriculum) {
      prefs.curriculum = savedCurriculum;
    }
    prefs.grade = localStorage.getItem('spider_admin_selected_grade') || '';
    const savedTerm = localStorage.getItem(
      'spider_admin_selected_term'
    ) as AcademicTermCode | null;
    if (savedTerm) {
      prefs.term = savedTerm;
    }
  } catch {}
  return prefs;
}

/**
 * Removes one-time deep-link query params (`tab`, `student`, `focus`, `n`) from the browser URL bar
 * via `history.replaceState` so subsequent refreshes or mobile background tab reloads
 * stay on the teacher's active tab instead of bouncing back to a previous student notification.
 */
export function clearAdminDeepLinkQueryParams(): void {
  if (typeof window === 'undefined' || !window.location?.search) return;
  try {
    const params = new URLSearchParams(window.location.search);
    if (!params.has('tab') && !params.has('student') && !params.has('focus') && !params.has('n')) {
      return;
    }
    params.delete('tab');
    params.delete('student');
    params.delete('focus');
    params.delete('n');
    const remaining = params.toString();
    const nextUrl = `${window.location.pathname}${remaining ? `?${remaining}` : ''}${window.location.hash || ''}`;
    window.history?.replaceState?.(window.history.state, '', nextUrl);
  } catch {}
}

export function persistAdminStorageKey(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {}
  if (key === 'spider_admin_active_tab') {
    clearAdminDeepLinkQueryParams();
    if (typeof window !== 'undefined') {
      try {
        window.dispatchEvent(new CustomEvent(SPIDER_SPA_NAV_EVENT));
      } catch {}
    }
  }
}

export function mapAdminBatchedNotifications(
  list: any[],
  isAr: boolean
): BatchedNotificationItem[] {
  return list.map((n) => {
    let curriculum = isAr ? 'إشعار النظام' : 'System Alert';
    if (n.alert_category === 'ADMIN_NEW_STUDENT_REGISTERED') {
      curriculum = isAr ? 'طالب جديد' : 'New Student';
    } else if (n.alert_category === 'ADMIN_DEVICE_APPROVAL_REQ') {
      curriculum = isAr ? 'اعتماد الأجهزة' : 'Device Approval';
    } else if (n.alert_category === 'ADMIN_BATCHED_SUBMISSIONS') {
      curriculum = isAr ? 'تصحيح الواجبات' : 'Submissions';
    } else if (n.alert_category === 'ADMIN_NEW_LEAD_INSTANT') {
      curriculum = isAr ? 'عملاء جدد' : 'New Leads';
    } else if (n.alert_category === 'ADMIN_QUESTION_ISSUE_REPORTED') {
      curriculum = isAr ? 'بلاغ سؤال' : 'Question Issue';
    } else if (
      n.alert_category === 'LIVE_SUBSCRIPTION_RENEWAL_SOON' ||
      n.alert_category === 'LIVE_SUBSCRIPTION_RENEWAL_DUE'
    ) {
      curriculum = isAr ? 'مجموعات اللايف' : 'Live Groups';
    }

    return {
      id: n._id,
      batchCount: (n as any).batch_counter || 1,
      assessmentTitle: isAr ? n.title_ar : (n.title_en || n.title_ar),
      curriculum,
      gradeLevel: '—',
      timestamp: n.created_at
        ? new Date(n.created_at).toLocaleTimeString(isAr ? 'ar-EG' : 'en-US', {
            hour: '2-digit',
            minute: '2-digit'
          })
        : '',
      isRead: !!n.is_read,
      actionUrl: n.action_url || null,
      alertCategory: n.alert_category,
      body: isAr ? n.body_ar : (n.body_en || n.body_ar)
    };
  });
}

export type ResolvedAdminTabOrUrlTarget =
  | { type: 'tab'; tab: AdminTab; studentCode: string | null; focusDevices: boolean }
  | { type: 'url'; url: string }
  | null;

export function resolveAdminNotificationTarget(
  item: BatchedNotificationItem
): ResolvedAdminTabOrUrlTarget {
  const nav = resolveAdminNotificationNavigation({
    alertCategory: item.alertCategory,
    actionUrl: item.actionUrl,
    titleAr: item.assessmentTitle,
    bodyAr: item.body
  });
  if (nav) {
    if (nav.focusIssues) {
      return { type: 'url', url: buildAdminNotificationUrl(nav, true) };
    }
    return {
      type: 'tab',
      tab: nav.tab,
      studentCode: nav.studentCode,
      focusDevices: nav.focusDevices
    };
  }
  const url = item.actionUrl || '';
  if (url && !url.startsWith('/admin')) {
    return { type: 'url', url };
  }
  return null;
}

const ADMIN_TAB_SCROLL_SELECTORS: Record<AdminTab, string> = {
  grading: '[data-testid="grading-submissions-feed-anchor"], app-interactive-grading-studio',
  students: 'app-students-subscriptions-devices',
  live_groups: 'app-live-groups-studio',
  leads_cms: 'app-leads-cms-studio',
  assessments: 'app-assessment-studio',
  curriculum: 'app-curriculum-studio',
  analytics: 'app-admin-analytics-overview'
};

export function scrollToAdminTabTarget(tab: AdminTab): void {
  if (typeof document === 'undefined') return;
  const selector = ADMIN_TAB_SCROLL_SELECTORS[tab];
  if (!selector) return;
  setTimeout(() => {
    const targetEl = document.querySelector(selector);
    if (targetEl && typeof targetEl.scrollIntoView === 'function') {
      targetEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, 90);
}

export function dispatchAdminQueryFocus(
  trigger: AdminUiTriggerService,
  tab: AdminTab,
  studentCode: string | null,
  focusDevices: boolean = false,
  focusIssues: boolean = false
): void {
  let urlFocus = '';
  if (typeof window !== 'undefined' && window.location?.search) {
    try {
      urlFocus = (new URLSearchParams(window.location.search).get('focus') || '').trim().toLowerCase();
    } catch {}
  }
  const effectiveFocusDevices = focusDevices || urlFocus === 'devices';
  const effectiveFocusIssues = focusIssues || urlFocus === 'issues';

  try {
    localStorage.setItem('spider_admin_active_tab', tab);
  } catch {}
  clearAdminDeepLinkQueryParams();

  if (tab === 'students' && (studentCode || effectiveFocusDevices)) {
    trigger.requestStudentFocus(studentCode, effectiveFocusDevices);
  } else if (tab === 'grading') {
    trigger.requestGradingStudentFocus(studentCode);
  } else if (tab === 'assessments' && effectiveFocusIssues) {
    trigger.requestIssueReportsInbox();
  }
  scrollToAdminTabTarget(tab);
}

export function downloadAdminBackupFile(data: unknown): void {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = window.URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `spider_math_complete_backup_${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  window.URL.revokeObjectURL(url);
}

export function resolveDefaultGradeForCurriculum(
  curr: CurriculumCode,
  tracks: readonly ICurriculumTrack[],
  activeGrades: readonly string[]
): string {
  const dynamicTrack = tracks.find((t) => t.code === curr);
  const grades =
    dynamicTrack?.grades && dynamicTrack.grades.length > 0
      ? dynamicTrack.grades
      : CANONICAL_CURRICULUM_TREE.find((c) => c.code === curr)?.grades || [];
  const matchedActive = grades.find((g) => activeGrades.includes(g.code))?.code;
  return matchedActive || grades[0]?.code || activeGrades[0] || '';
}

export function mergeSavedAssessmentIntoUnits(
  list: UnitPackageAdminItem[],
  asm: AssessmentAdminItem
): UnitPackageAdminItem[] {
  return list.map((u) => {
    const exists = (u.assessments || []).some((a) => a.id === asm.id);
    const updatedAssessments = exists
      ? u.assessments.map((a) => (a.id === asm.id ? asm : a))
      : u.id === asm.unitId
        ? [...(u.assessments || []), asm]
        : u.assessments || [];
    const updatedLectures = (u.lectures || []).map((l) => {
      const hasThisAsm = updatedAssessments.find((a) => a.lectureId === l.id);
      return {
        ...l,
        hasAssessment: !!hasThisAsm,
        assessmentId: hasThisAsm ? hasThisAsm.id : undefined
      };
    });
    return { ...u, lectures: updatedLectures, assessments: updatedAssessments };
  });
}
