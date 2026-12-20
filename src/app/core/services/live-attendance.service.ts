import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, catchError, map, of } from 'rxjs';

export type LiveRenewalStatus = 'ACTIVE' | 'EXPIRING_SOON' | 'RENEWAL_DUE';
export type LiveAttendanceStatus = 'PRESENT' | 'ABSENT' | 'LATE' | 'EXCUSED';

export interface ILiveGroupMembershipSummary {
  groupId: string;
  name: string;
  scheduleLabel: string;
  subscriptionRenewalDate: string;
  renewalStatus: LiveRenewalStatus;
  daysRemaining: number;
}

export interface ILiveAttendanceHistoryItem {
  sessionDateKey: string;
  groupId: string;
  groupName: string;
  status: LiveAttendanceStatus;
  note: string | null;
}

export interface ILiveAttendanceSummary {
  isLiveMember: boolean;
  groups: ILiveGroupMembershipSummary[];
  totalSessions: number;
  presentCount: number;
  lateCount: number;
  excusedCount: number;
  absentCount: number;
  attendancePercentage: number | null;
  recentSessions: ILiveAttendanceHistoryItem[];
}

@Injectable({ providedIn: 'root' })
export class LiveAttendanceService {
  private readonly http = inject(HttpClient);

  getMyLiveAttendance(): Observable<ILiveAttendanceSummary | null> {
    return this.http
      .get<{
        success: boolean;
        data?: { isLiveMember?: boolean; liveAttendance?: ILiveAttendanceSummary | null };
      }>('/api/v1/student/live-attendance/me')
      .pipe(
        map((res) => {
          const payload = res?.data;
          if (!payload?.isLiveMember || !payload.liveAttendance) {
            return null;
          }
          return payload.liveAttendance;
        }),
        catchError(() => of(null))
      );
  }
}
