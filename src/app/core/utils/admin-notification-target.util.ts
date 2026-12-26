export type AdminNotificationTab =
  | 'analytics'
  | 'curriculum'
  | 'assessments'
  | 'grading'
  | 'students'
  | 'live_groups'
  | 'leads_cms';

export interface AdminNotificationInput {
  readonly alertCategory?: string | null;
  readonly actionUrl?: string | null;
  readonly titleAr?: string | null;
  readonly titleEn?: string | null;
  readonly bodyAr?: string | null;
  readonly bodyEn?: string | null;
}

export interface ResolvedAdminNotificationTarget {
  readonly tab: AdminNotificationTab;
  readonly studentCode: string | null;
  readonly focusDevices: boolean;
  readonly focusIssues?: boolean;
}

const HA_CODE_PATTERN = /\b(HA\d+)\b/i;

/**
 * Extracts a student HA code from a notification URL query string or falls back to
 * parsing title/body text so legacy notifications stored without query params still deep-link.
 */
export function extractStudentCodeFromNotification(
  input: AdminNotificationInput
): string | null {
  const url = (input.actionUrl || '').trim();
  if (url) {
    try {
      const parsed = new URL(url, 'https://spider-math.local');
      const fromQuery =
        parsed.searchParams.get('student') ||
        parsed.searchParams.get('studentCode') ||
        parsed.searchParams.get('code');
      if (fromQuery && HA_CODE_PATTERN.test(fromQuery)) {
        return fromQuery.trim().toUpperCase();
      }
    } catch {
      // Ignore malformed URLs and fall back to text matching below
    }
  }

  const haystacks = [input.titleAr, input.titleEn, input.bodyAr, input.bodyEn];
  for (const text of haystacks) {
    if (!text) continue;
    const match = text.match(HA_CODE_PATTERN);
    if (match?.[1]) {
      return match[1].toUpperCase();
    }
  }

  return null;
}

const VALID_NOTIFICATION_TABS: ReadonlySet<AdminNotificationTab> = new Set([
  'analytics',
  'curriculum',
  'assessments',
  'grading',
  'students',
  'live_groups',
  'leads_cms'
]);

function extractFocusParam(url: string): string {
  if (!url) return '';
  try {
    const parsed = new URL(url, 'https://spider-math.local');
    return (parsed.searchParams.get('focus') || '').trim().toLowerCase();
  } catch {
    return '';
  }
}

/**
 * Resolves the exact admin dashboard tab and optional student/device/issue focus target
 * from both alertCategory and actionUrl so notifications without a full /admin/* URL still route.
 */
export function resolveAdminNotificationNavigation(
  input: AdminNotificationInput
): ResolvedAdminNotificationTarget | null {
  const cat = (input.alertCategory || '').trim();
  const url = (input.actionUrl || '').trim();
  const studentCode = extractStudentCodeFromNotification(input);
  const focusParam = extractFocusParam(url);

  if (cat === 'ADMIN_BATCHED_SUBMISSIONS' || url.includes('grading')) {
    return { tab: 'grading', studentCode, focusDevices: false, focusIssues: false };
  }
  if (cat === 'ADMIN_DEVICE_APPROVAL_REQ' || url.includes('device') || focusParam === 'devices') {
    return { tab: 'students', studentCode, focusDevices: true, focusIssues: false };
  }
  if (cat === 'ADMIN_QUESTION_ISSUE_REPORTED' || focusParam === 'issues') {
    return { tab: 'assessments', studentCode, focusDevices: false, focusIssues: true };
  }
  if (cat === 'ADMIN_NEW_STUDENT_REGISTERED' || url.includes('student')) {
    return { tab: 'students', studentCode, focusDevices: false, focusIssues: false };
  }
  if (
    cat === 'LIVE_SUBSCRIPTION_RENEWAL_SOON' ||
    cat === 'LIVE_SUBSCRIPTION_RENEWAL_DUE' ||
    url.includes('live_groups') ||
    url.includes('live-groups')
  ) {
    return { tab: 'live_groups', studentCode, focusDevices: false, focusIssues: false };
  }
  if (cat === 'ADMIN_NEW_LEAD_INSTANT' || url.includes('lead')) {
    return { tab: 'leads_cms', studentCode: null, focusDevices: false, focusIssues: false };
  }
  if (url) {
    try {
      const parsed = new URL(url, 'https://spider-math.local');
      const tabParam = (parsed.searchParams.get('tab') || '').trim() as AdminNotificationTab;
      if (VALID_NOTIFICATION_TABS.has(tabParam)) {
        return {
          tab: tabParam,
          studentCode,
          focusDevices: focusParam === 'devices',
          focusIssues: focusParam === 'issues'
        };
      }
    } catch {
      // Ignore malformed URLs
    }
    if (url.includes('assessment') || url.includes('quiz')) {
      return { tab: 'assessments', studentCode, focusDevices: false, focusIssues: false };
    }
    if (url.includes('curriculum') || url.includes('unit')) {
      return { tab: 'curriculum', studentCode, focusDevices: false, focusIssues: false };
    }
  }
  return null;
}

let adminNavNonceCounter = 0;

export function buildAdminNotificationQueryParams(
  target: ResolvedAdminNotificationTarget,
  includeNonce = false
): Record<string, string> {
  const params: Record<string, string> = { tab: target.tab };
  if (target.studentCode) {
    params['student'] = target.studentCode;
  }
  if (target.focusDevices) {
    params['focus'] = 'devices';
  } else if (target.focusIssues) {
    params['focus'] = 'issues';
  }
  if (includeNonce) {
    params['n'] = `${Date.now()}_${++adminNavNonceCounter}`;
  }
  return params;
}

export function buildAdminNotificationUrl(
  target: ResolvedAdminNotificationTarget,
  includeNonce = false
): string {
  const params = new URLSearchParams(buildAdminNotificationQueryParams(target, includeNonce));
  return `/admin?${params.toString()}`;
}
