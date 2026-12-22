import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { LinkedChildSummary } from '../parent-shell/parent-shell.models';

export interface ILinkChildResponse {
  readonly success: boolean;
  readonly message: string;
  readonly child?: LinkedChildSummary;
}

export interface IChildrenListApiResponse {
  readonly success?: boolean;
  readonly children?: LinkedChildSummary[];
  readonly data?: LinkedChildSummary[] | { readonly children?: LinkedChildSummary[] };
}

export interface IChildFullReportApiResponse {
  readonly success?: boolean;
  readonly data?: Record<string, unknown>;
}

/**
 * Canonical HTTP gateway for the Parent Portal (`ParentShellComponent`, `ChildAcademicMonitorComponent`).
 */
@Injectable({ providedIn: 'root' })
export class ParentPortalApiService {
  private readonly http = inject(HttpClient);

  getChildrenList(): Observable<IChildrenListApiResponse> {
    return this.http.get<IChildrenListApiResponse>('/api/v1/parent/children-list');
  }

  linkAdditionalChild(payload: unknown): Observable<ILinkChildResponse> {
    return this.http.post<ILinkChildResponse>('/api/v1/auth/parent/link-additional-child', payload);
  }

  getChildFullReport(studentId: string): Observable<IChildFullReportApiResponse> {
    return this.http.get<IChildFullReportApiResponse>(`/api/v1/parent/child/${studentId}/full-report`);
  }
}
