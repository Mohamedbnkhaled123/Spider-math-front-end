import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, catchError, map, of } from 'rxjs';
import {
  IResolvedDailyMessage,
  IStudentAnalyticsReport
} from './analytics.models';

interface IApiEnvelope<T> {
  success: boolean;
  data: T;
}

@Injectable({
  providedIn: 'root'
})
export class StudentAnalyticsService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = '/api/v1/student/analytics';

  getMyAnalytics(): Observable<IStudentAnalyticsReport | null> {
    return this.http
      .get<IApiEnvelope<IStudentAnalyticsReport>>(this.baseUrl)
      .pipe(
        map((res) => res?.data ?? null),
        catchError(() => of(null))
      );
  }

  getDailyMessage(): Observable<IResolvedDailyMessage | null> {
    return this.http
      .get<IApiEnvelope<IResolvedDailyMessage>>(`${this.baseUrl}/daily-message`)
      .pipe(
        map((res) => res?.data ?? null),
        catchError(() => of(null))
      );
  }

  getAdminStudentAnalytics(studentId: string): Observable<IStudentAnalyticsReport | null> {
    if (!studentId) {
      return of(null);
    }
    return this.http
      .get<IApiEnvelope<IStudentAnalyticsReport>>(`/api/v1/admin/analytics/student/${studentId}`)
      .pipe(
        map((res) => res?.data ?? null),
        catchError(() => of(null))
      );
  }
}
