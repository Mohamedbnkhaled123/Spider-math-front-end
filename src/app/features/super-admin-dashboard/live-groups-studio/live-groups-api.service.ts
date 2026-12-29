import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, map } from 'rxjs';
import {
  LiveAttendanceSessionResponse,
  LiveAttendanceStatus,
  LiveGroupAdminItem,
  SaveLiveAttendanceResult
} from './live-groups.models';

export interface CreateLiveGroupPayload {
  name: string;
  curriculum: string;
  grade_level: string;
  schedule_label: string;
  schedule_days?: number[];
  schedule_time?: string | null;
  reminder_enabled?: boolean;
  is_active?: boolean;
}

export interface AddLiveGroupMemberPayload {
  student_id: string;
  subscription_start_date?: string;
  subscription_duration_days: number;
}

export interface RenewLiveGroupMemberPayload {
  subscription_start_date?: string;
  subscription_duration_days: number;
}

@Injectable({ providedIn: 'root' })
export class LiveGroupsApiService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = '/api/v1/admin/live-groups';

  listGroups(): Observable<LiveGroupAdminItem[]> {
    return this.http
      .get<{ success: boolean; data: LiveGroupAdminItem[] }>(this.baseUrl)
      .pipe(map((res) => (Array.isArray(res?.data) ? res.data : [])));
  }

  createGroup(payload: CreateLiveGroupPayload): Observable<any> {
    return this.http.post<{ success: boolean; data: any }>(this.baseUrl, payload);
  }

  updateGroup(groupId: string, payload: Partial<CreateLiveGroupPayload>): Observable<any> {
    return this.http.patch<{ success: boolean; data: any }>(`${this.baseUrl}/${groupId}`, payload);
  }

  deleteGroup(groupId: string): Observable<any> {
    return this.http.delete<{ success: boolean; data: any }>(`${this.baseUrl}/${groupId}`);
  }

  addMember(groupId: string, payload: AddLiveGroupMemberPayload): Observable<any> {
    return this.http.post<{ success: boolean; data: any }>(
      `${this.baseUrl}/${groupId}/members`,
      payload
    );
  }

  renewMember(
    groupId: string,
    studentId: string,
    payload: RenewLiveGroupMemberPayload
  ): Observable<any> {
    return this.http.patch<{ success: boolean; data: any }>(
      `${this.baseUrl}/${groupId}/members/${studentId}/renew`,
      payload
    );
  }

  transferMember(groupId: string, studentId: string, targetGroupId: string): Observable<any> {
    return this.http.post<{ success: boolean; data: any }>(
      `${this.baseUrl}/${groupId}/members/${studentId}/transfer`,
      { target_group_id: targetGroupId }
    );
  }

  removeMember(groupId: string, studentId: string): Observable<any> {
    return this.http.delete<{ success: boolean; data: any }>(
      `${this.baseUrl}/${groupId}/members/${studentId}`
    );
  }

  getSessionAttendance(
    groupId: string,
    dateKey: string
  ): Observable<LiveAttendanceSessionResponse> {
    return this.http
      .get<{ success: boolean; data: LiveAttendanceSessionResponse }>(
        `${this.baseUrl}/${groupId}/attendance`,
        { params: { date: dateKey } }
      )
      .pipe(map((res) => res.data));
  }

  saveSessionAttendance(
    groupId: string,
    sessionDateKey: string,
    entries: Array<{ student_id: string; status: LiveAttendanceStatus; note?: string | null }>
  ): Observable<SaveLiveAttendanceResult> {
    return this.http
      .put<{ success: boolean; data: SaveLiveAttendanceResult }>(
        `${this.baseUrl}/${groupId}/attendance`,
        {
          session_date_key: sessionDateKey,
          entries
        }
      )
      .pipe(map((res) => res.data));
  }

  deleteSessionAttendance(
    groupId: string,
    dateKey: string
  ): Observable<{ deleted: boolean; sessionDateKey: string }> {
    return this.http
      .delete<{ success: boolean; data: { deleted: boolean; sessionDateKey: string } }>(
        `${this.baseUrl}/${groupId}/attendance`,
        { params: { date: dateKey } }
      )
      .pipe(map((res) => res.data));
  }
}
