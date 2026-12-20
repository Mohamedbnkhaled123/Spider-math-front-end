import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable, map } from 'rxjs';
import {
  IAdminAnalyticsHubQuery,
  IAdminAnalyticsHubResponse,
  ITeacherMonthlyNote
} from '../../../core/services/analytics.models';

interface IApiEnvelope<T> {
  success: boolean;
  data: T;
}

@Injectable({
  providedIn: 'root'
})
export class AdminAnalyticsHubService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = '/api/v1/admin/analytics';

  getAnalyticsHub(filters: IAdminAnalyticsHubQuery = {}): Observable<IAdminAnalyticsHubResponse> {
    let params = new HttpParams();
    if (filters.curriculum && filters.curriculum !== 'ALL') {
      params = params.set('curriculum', filters.curriculum);
    }
    if (filters.gradeLevel && filters.gradeLevel.trim()) {
      params = params.set('gradeLevel', filters.gradeLevel.trim());
    }
    if (filters.groupId && filters.groupId.trim()) {
      params = params.set('groupId', filters.groupId.trim());
    }
    if (typeof filters.days === 'number' && Number.isFinite(filters.days)) {
      params = params.set('days', String(filters.days));
    }

    return this.http
      .get<IApiEnvelope<IAdminAnalyticsHubResponse>>(`${this.baseUrl}/hub`, { params })
      .pipe(map((res) => res.data));
  }

  toggleSocialProof(showPublicSocialProof: boolean): Observable<{ showPublicSocialProof: boolean }> {
    return this.http
      .patch<IApiEnvelope<{ showPublicSocialProof: boolean }>>(
        `${this.baseUrl}/social-proof-toggle`,
        { showPublicSocialProof }
      )
      .pipe(map((res) => res.data));
  }

  getParentMonthlyNote(
    studentId: string,
    monthKey?: string
  ): Observable<ITeacherMonthlyNote | null> {
    let params = new HttpParams();
    if (monthKey && monthKey.trim()) {
      params = params.set('monthKey', monthKey.trim());
    }
    return this.http
      .get<IApiEnvelope<ITeacherMonthlyNote | null>>(
        `${this.baseUrl}/parent-notes/${encodeURIComponent(studentId)}`,
        { params }
      )
      .pipe(map((res) => res?.data ?? null));
  }

  upsertParentMonthlyNote(
    studentId: string,
    monthKey: string,
    noteText: string
  ): Observable<ITeacherMonthlyNote> {
    return this.http
      .put<IApiEnvelope<ITeacherMonthlyNote>>(
        `${this.baseUrl}/parent-notes/${encodeURIComponent(studentId)}`,
        { monthKey, noteText }
      )
      .pipe(map((res) => res.data));
  }
}
