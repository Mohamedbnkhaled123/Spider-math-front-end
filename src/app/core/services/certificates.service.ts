import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable, map } from 'rxjs';
import {
  ICertificateSummary,
  ICertificateTemplateResponse,
  ICertificatesListResponse,
  IIssueCertificatePayload,
  IPublicCertificateVerification,
  IUpdateCertificateTemplatePayload
} from './certificates.models';

interface IApiEnvelope<T> {
  success: boolean;
  data: T;
}

@Injectable({ providedIn: 'root' })
export class CertificatesService {
  private readonly http = inject(HttpClient);

  getAdminTemplate(): Observable<ICertificateTemplateResponse> {
    return this.http
      .get<IApiEnvelope<ICertificateTemplateResponse>>('/api/v1/admin/certificates/template')
      .pipe(map((res) => res.data));
  }

  updateAdminTemplate(
    payload: IUpdateCertificateTemplatePayload
  ): Observable<ICertificateTemplateResponse> {
    return this.http
      .post<IApiEnvelope<ICertificateTemplateResponse>>(
        '/api/v1/admin/certificates/template',
        payload
      )
      .pipe(map((res) => res.data));
  }

  listAdminCertificates(filters?: {
    search?: string;
    curriculum?: string;
    studentId?: string;
    includeRevoked?: boolean;
  }): Observable<ICertificatesListResponse> {
    let params = new HttpParams();
    if (filters?.search?.trim()) params = params.set('search', filters.search.trim());
    if (filters?.curriculum && filters.curriculum !== 'ALL') {
      params = params.set('curriculum', filters.curriculum);
    }
    if (filters?.studentId) params = params.set('studentId', filters.studentId);
    if (filters?.includeRevoked) params = params.set('includeRevoked', 'true');

    return this.http
      .get<IApiEnvelope<ICertificatesListResponse>>('/api/v1/admin/certificates', { params })
      .pipe(map((res) => res.data));
  }

  issueCertificate(payload: IIssueCertificatePayload): Observable<ICertificateSummary> {
    return this.http
      .post<IApiEnvelope<ICertificateSummary>>('/api/v1/admin/certificates', payload)
      .pipe(map((res) => res.data));
  }

  revokeCertificate(certificateId: string): Observable<ICertificateSummary> {
    return this.http
      .delete<IApiEnvelope<ICertificateSummary>>(
        `/api/v1/admin/certificates/${encodeURIComponent(certificateId)}`
      )
      .pipe(map((res) => res.data));
  }

  listStudentCertificates(): Observable<ICertificatesListResponse> {
    return this.http
      .get<IApiEnvelope<ICertificatesListResponse>>('/api/v1/student/certificates')
      .pipe(map((res) => res.data));
  }

  verifyBySerial(serial: string): Observable<IPublicCertificateVerification> {
    return this.http
      .get<IApiEnvelope<IPublicCertificateVerification>>(
        `/api/v1/public/certificates/verify/${encodeURIComponent(serial.trim())}`
      )
      .pipe(map((res) => res.data));
  }
}
