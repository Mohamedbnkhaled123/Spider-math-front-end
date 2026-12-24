import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { PublicDiscoveryService } from '../../../core/services/public-discovery.service';
import { UnitsSubscriptionsService } from '../../../core/services/units-subscriptions.service';
import { AdminCmsApiService } from '../leads-and-landing-cms/services/admin-cms-api.service';
import { StudentsAdminApiService } from '../students-subscriptions-devices/services/students-admin-api.service';
import { Observable, of } from 'rxjs';
import { catchError, map } from 'rxjs/operators';
import {
  AcademicTermCode,
  CurriculumCode,
  curriculumHasTerms
} from '../../../core/constants/curriculum-tree.constant';
import {
  CmsConfigAdminItem,
  LeadAdminItem,
  PendingDeviceRequest,
  PendingEssayGrading,
  StudentAdminSummary,
  UnitPackageAdminItem
} from '../super-admin-dashboard.models';
import { isNonAdminStudentRecord } from '../shared/admin-math-answer.util';
import { LangService } from '../../../core/seo-theme-i18n/lang.service';
import {
  DEFAULT_ADMIN_CMS_CONFIG,
  HydratedUnitContents,
  mapDeviceRequestItem,
  mapLeadItem,
  mapPendingSubmissionItems,
  mapStudentSummaryItem,
  mapUnitCurriculumContents,
  mapUnitPackageItem,
  normalizeAdminCmsConfig
} from './admin-dashboard-data.mappers';

export { DEFAULT_ADMIN_CMS_CONFIG };
export type { HydratedUnitContents };

@Injectable({ providedIn: 'root' })
export class AdminDashboardDataService {
  private readonly http = inject(HttpClient);
  private readonly discoveryService = inject(PublicDiscoveryService);
  private readonly unitsService = inject(UnitsSubscriptionsService);
  private readonly adminCmsApi = inject(AdminCmsApiService);
  private readonly studentsAdminApi = inject(StudentsAdminApiService);
  private readonly langService = inject(LangService);

  private get activeLocale(): string {
    return this.langService.isArabic() ? 'ar-EG' : 'en-US';
  }

  fetchActiveGrades(): Observable<string[]> {
    return this.discoveryService.fetchActiveGradesRaw().pipe(
      map((res) => (Array.isArray(res?.data?.activeGrades) ? res.data.activeGrades : [])),
      catchError(() => of([]))
    );
  }

  fetchStudents(): Observable<StudentAdminSummary[] | null> {
    return this.adminCmsApi.listAdminStudents().pipe(
      map((res) => {
        if (!Array.isArray(res?.data)) return null;
        return res.data
          .filter((u) => isNonAdminStudentRecord(u))
          .map((u) => mapStudentSummaryItem(u));
      }),
      catchError(() => of(null))
    );
  }

  fetchPendingDevices(): Observable<PendingDeviceRequest[] | null> {
    return this.http.get<{ success: boolean; data: any[] }>('/api/v1/admin/device-requests').pipe(
      map((res) => {
        if (!Array.isArray(res?.data)) return null;
        return res.data.map((d) => mapDeviceRequestItem(d, this.activeLocale));
      }),
      catchError(() => of(null))
    );
  }

  fetchPendingGradingQueue(): Observable<PendingEssayGrading[]> {
    return this.http
      .get<{ success: boolean; data: any }>('/api/v1/admin/submissions/pending-review')
      .pipe(
        map((res) => {
          const rawSubmissions: any[] = Array.isArray(res?.data)
            ? res.data
            : (res?.data?.submissions ?? []);
          return this.mapPendingSubmissions(rawSubmissions || []);
        }),
        catchError(() => of([]))
      );
  }

  fetchUnits(
    curriculum: CurriculumCode,
    gradeLevel: string,
    term: AcademicTermCode,
    existingUnits: UnitPackageAdminItem[] = [],
    cachedUnits: UnitPackageAdminItem[] | null = null
  ): Observable<UnitPackageAdminItem[]> {
    return this.unitsService
      .getRawUnits({
        curriculum,
        gradeLevel,
        ...(curriculumHasTerms(curriculum, gradeLevel) ? { term } : {})
      })
      .pipe(
      map((res) => {
        if (!Array.isArray(res?.data)) return [];
        return res.data
          .map((u: any, idx: number) => mapUnitPackageItem(u, idx, existingUnits, cachedUnits))
          .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
      }),
      catchError(() => of([]))
    );
  }

  fetchUnitCurriculumContents(unitId: string): Observable<HydratedUnitContents | null> {
    return this.unitsService
      .getUnitCurriculumContents(unitId)
      .pipe(
        map((cRes) => (cRes?.data ? mapUnitCurriculumContents(cRes.data, unitId) : null)),
        catchError(() => of(null))
      );
  }

  fetchLeads(): Observable<LeadAdminItem[]> {
    return this.http.get<{ success: boolean; data: any }>('/api/v1/admin/leads').pipe(
      map((res) => {
        const rawLeads: any[] = Array.isArray(res?.data) ? res.data : (res?.data?.leads ?? []);
        if (!Array.isArray(rawLeads) || rawLeads.length === 0) return [];
        return rawLeads.map((l: any) => mapLeadItem(l, this.activeLocale));
      }),
      catchError(() => of([]))
    );
  }

  fetchCmsConfig(current: CmsConfigAdminItem): Observable<CmsConfigAdminItem | null> {
    return this.http.get<{ success: boolean; data: any }>('/api/v1/admin/cms-config').pipe(
      map((res) => (res?.data ? this.normalizeCmsConfig(res.data, current) : null)),
      catchError(() => of(null))
    );
  }

  exportPlatformBackup(): Observable<unknown> {
    return this.http.get('/api/v1/admin/backup/export');
  }

  purgeFinishedTermHomework(): Observable<unknown> {
    return this.http.post('/api/v1/admin/maintenance/purge-term-homework', {});
  }

  deleteUnit(unitId: string): Observable<unknown> {
    return this.http.delete(`/api/v1/admin/units/${unitId}`);
  }

  approveDevice(deviceRequestId: string): Observable<unknown> {
    return this.studentsAdminApi.approveDevice(deviceRequestId);
  }

  rejectDevice(deviceRequestId: string): Observable<unknown> {
    return this.studentsAdminApi.rejectDevice(deviceRequestId);
  }

  mapPendingSubmissions(rawSubmissions: any[]): PendingEssayGrading[] {
    return mapPendingSubmissionItems(rawSubmissions, this.activeLocale);
  }

  normalizeCmsConfig(raw: any, current: CmsConfigAdminItem): CmsConfigAdminItem {
    return normalizeAdminCmsConfig(raw, current);
  }
}
