import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';

export interface IAdminStudentsListResponse {
  readonly success?: boolean;
  readonly data?: ReadonlyArray<Record<string, unknown>>;
}

/**
 * Canonical HTTP gateway for Landing CMS configuration, Leads CRM status updates,
 * and Admin student selector lists.
 */
@Injectable({ providedIn: 'root' })
export class AdminCmsApiService {
  private readonly http = inject(HttpClient);

  saveCmsConfig(payload: unknown): Observable<unknown> {
    return this.http.put('/api/v1/admin/cms-config', payload);
  }

  updateLeadStatus(leadId: string, status: string): Observable<unknown> {
    return this.http.patch(`/api/v1/admin/leads/${leadId}/status`, { status });
  }

  listAdminStudents(): Observable<IAdminStudentsListResponse> {
    return this.http.get<IAdminStudentsListResponse>('/api/v1/admin/users/students');
  }
}
