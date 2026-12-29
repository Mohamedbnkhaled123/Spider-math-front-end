import {
  LiveAttendanceStatus,
  LiveRenewalStatus
} from '../../../core/services/live-attendance.service';

export type { LiveAttendanceStatus, LiveRenewalStatus };

export interface LiveGroupMemberAdminItem {
  id: string;
  studentId: string;
  groupId: string;
  fullName: string;
  studentCode: string;
  phone: string;
  parentPhone: string;
  curriculum: string;
  gradeLevel: string;
  joinedAt: string;
  subscriptionStartDate: string;
  subscriptionDurationDays: number;
  subscriptionRenewalDate: string;
  renewalStatus: LiveRenewalStatus;
  daysRemaining: number;
  lastPreRenewalAlertAt: string | null;
  lastDueRenewalAlertAt: string | null;
  isActive: boolean;
}

export interface LiveGroupAdminItem {
  id: string;
  name: string;
  curriculum: string;
  gradeLevel: string;
  scheduleLabel: string;
  scheduleDays?: number[];
  scheduleTime?: string | null;
  reminderEnabled?: boolean;
  isActive: boolean;
  createdAt: string;
  membersCount: number;
  activeMembersCount: number;
  expiringSoonCount: number;
  renewalDueCount: number;
  members: LiveGroupMemberAdminItem[];
}

export interface LiveAttendanceRosterRow {
  studentId: string;
  fullName: string;
  studentCode: string;
  status: LiveAttendanceStatus;
  note: string;
  renewalStatus: LiveRenewalStatus;
  daysRemaining: number;
}

export interface LiveAttendanceSessionResponse {
  groupId: string;
  groupName: string;
  scheduleLabel: string;
  sessionDateKey: string;
  isSaved: boolean;
  updatedAt: string | null;
  entries: LiveAttendanceRosterRow[];
}

export interface SaveLiveAttendanceResult {
  sessionDateKey: string;
  savedCount: number;
  absentCount: number;
  notifiedParentsCount: number;
}

export const LIVE_WEEKDAY_OPTIONS: ReadonlyArray<{ value: number; ar: string; en: string }> = [
  { value: 6, ar: 'السبت', en: 'Sat' },
  { value: 0, ar: 'الأحد', en: 'Sun' },
  { value: 1, ar: 'الإثنين', en: 'Mon' },
  { value: 2, ar: 'الثلاثاء', en: 'Tue' },
  { value: 3, ar: 'الأربعاء', en: 'Wed' },
  { value: 4, ar: 'الخميس', en: 'Thu' },
  { value: 5, ar: 'الجمعة', en: 'Fri' }
];

export function formatWeeklyScheduleLabel(
  days: readonly number[],
  time24: string | null | undefined,
  isArabic: boolean
): string {
  const ordered = LIVE_WEEKDAY_OPTIONS.filter((opt) => days.includes(opt.value));
  const daysText = ordered.map((o) => (isArabic ? o.ar : o.en)).join(isArabic ? ' و ' : ' & ');
  const cleanTime = (time24 || '').trim();
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(cleanTime);
  let timeText = '';
  if (match) {
    const h24 = Number(match[1]);
    const min = match[2];
    const isPm = h24 >= 12;
    const h12 = h24 % 12 || 12;
    const suffix = isArabic ? (isPm ? 'م' : 'ص') : isPm ? 'PM' : 'AM';
    timeText = min === '00' ? `${h12} ${suffix}` : `${h12}:${min} ${suffix}`;
  }
  if (daysText && timeText) return `${daysText} — ${timeText}`;
  return daysText || timeText;
}

const ATTENDANCE_CYCLE_ORDER: readonly LiveAttendanceStatus[] = [
  'PRESENT',
  'ABSENT',
  'LATE',
  'EXCUSED'
];

/**
 * Cycles attendance status in the exact 15-second workflow order:
 * حاضر (PRESENT) -> غائب (ABSENT) -> متأخر (LATE) -> بعذر (EXCUSED) -> حاضر (PRESENT)
 */
export function cycleLiveAttendanceStatus(current: LiveAttendanceStatus): LiveAttendanceStatus {
  const idx = ATTENDANCE_CYCLE_ORDER.indexOf(current);
  if (idx === -1) return 'PRESENT';
  return ATTENDANCE_CYCLE_ORDER[(idx + 1) % ATTENDANCE_CYCLE_ORDER.length];
}

export function getTodayDateKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatIsoToDateKey(iso?: string | null): string {
  if (!iso) return getTodayDateKey();
  const trimmed = String(iso).trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(trimmed)) {
    return trimmed.slice(0, 10);
  }
  const d = new Date(trimmed);
  if (Number.isNaN(d.getTime())) return getTodayDateKey();
  return d.toISOString().slice(0, 10);
}

export function computePreviewRenewalDateKey(startDateKey: string, durationDays: number): string {
  const parts = (startDateKey || '').split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => Number.isNaN(n))) return '';
  const startUtc = Date.UTC(parts[0], parts[1] - 1, parts[2]);
  const safeDays = Math.max(1, Math.min(3650, Math.round(Number(durationDays) || 30)));
  const end = new Date(startUtc + safeDays * 86400000);
  return end.toISOString().slice(0, 10);
}

export function getRenewalBadgeText(
  status: LiveRenewalStatus,
  daysRemaining: number,
  isArabic: boolean
): string {
  if (status === 'RENEWAL_DUE') {
    if (daysRemaining < 0) {
      const overdue = Math.abs(daysRemaining);
      return isArabic ? `مطلوب تجديد (متأخر ${overdue} يوم)` : `Renewal due (${overdue}d overdue)`;
    }
    return isArabic ? 'مطلوب تجديد' : 'Renewal due';
  }
  if (status === 'EXPIRING_SOON') {
    const safeDays = Math.max(1, daysRemaining);
    return isArabic ? `يتجدد خلال ${safeDays} أيام` : `Renews in ${safeDays} days`;
  }
  return isArabic ? `نشط (${daysRemaining} يوم)` : `Active (${daysRemaining}d)`;
}

export function getAttendanceStatusLabel(
  status: LiveAttendanceStatus,
  isArabic: boolean
): string {
  switch (status) {
    case 'PRESENT':
      return isArabic ? 'حاضر' : 'Present';
    case 'ABSENT':
      return isArabic ? 'غائب' : 'Absent';
    case 'LATE':
      return isArabic ? 'متأخر' : 'Late';
    case 'EXCUSED':
      return isArabic ? 'بعذر' : 'Excused';
  }
}
