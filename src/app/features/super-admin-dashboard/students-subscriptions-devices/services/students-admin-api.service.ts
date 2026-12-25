import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { UnitsSubscriptionsService } from '../../../../core/services/units-subscriptions.service';
import { Observable, forkJoin, of } from 'rxjs';
import { catchError, map, tap } from 'rxjs/operators';
import {
  ApprovedDeviceEntry,
  GraduationDecision,
  PromoteStudentsResponse,
  PromotionMode,
  StudentAdminSummary
} from '../students-subscriptions-devices.models';
import { SwrCacheService } from '../../../../core/services/swr-cache.service';

const ADMIN_UNITS_CACHE_KEY = 'admin_database_units';

export function normalizeStudentCurriculumCode(c: string): string {
  const clean = (c || '').trim().toUpperCase();
  if (!clean) return '';
  if (clean === 'EGYPTIAN' || clean.includes('EGYPT') || clean.includes('مصر')) return 'EGYPTIAN';
  if (clean === 'GULF' || clean.includes('GULF') || clean.includes('خليج')) return 'GULF';
  if (
    clean === 'INTERNATIONAL' ||
    clean.includes('INT') ||
    clean.includes('IGCSE') ||
    clean.includes('بريطان') ||
    clean.includes('دول')
  ) {
    return 'INTERNATIONAL';
  }
  if (
    clean === 'AMERICAN' ||
    clean.includes('AMER') ||
    clean.includes('أمر') ||
    clean.includes('SAT') ||
    clean.includes('ACT') ||
    clean.includes('EST')
  ) {
    return 'AMERICAN';
  }
  return clean;
}

export function normalizeStudentGradeCode(g: string): string {
  const clean = (g || '').trim().toUpperCase();
  if (!clean) return '';
  if (
    /^(PRI|PREP|SEC)_\d+$/.test(clean) ||
    /^US_GRADE_\d+$/.test(clean) ||
    /^IGCSE_YEAR_\d+$/.test(clean) ||
    /^GRADE_\d+$/.test(clean) ||
    /^(SAT|EST|ACT)(?:_[12]|_MATH)?$/.test(clean) ||
    clean === 'IGCSE_OL' ||
    clean === 'IGCSE_AS' ||
    clean === 'IGCSE_AL'
  ) {
    return clean;
  }
  if (clean.includes('SEC_1') || clean.includes('الأول الثانوي') || clean.includes('SECONDARY 1') || clean.includes('1ST SEC')) return 'SEC_1';
  if (clean.includes('SEC_2') || clean.includes('الثاني الثانوي') || clean.includes('SECONDARY 2') || clean.includes('2ND SEC')) return 'SEC_2';
  if (clean.includes('SEC_3') || clean.includes('الثالث الثانوي') || clean.includes('SECONDARY 3') || clean.includes('THANAWEYA') || clean.includes('3RD SEC')) return 'SEC_3';
  if (clean.includes('PREP_1') || clean.includes('الأول الإعدادي') || clean.includes('PREP 1')) return 'PREP_1';
  if (clean.includes('PREP_2') || clean.includes('الثاني الإعدادي') || clean.includes('PREP 2')) return 'PREP_2';
  if (clean.includes('PREP_3') || clean.includes('الثالث الإعدادي') || clean.includes('PREP 3')) return 'PREP_3';
  if (clean.includes('PRI_1') || clean.includes('الأول الابتدائي')) return 'PRI_1';
  if (clean.includes('PRI_2') || clean.includes('الثاني الابتدائي')) return 'PRI_2';
  if (clean.includes('PRI_3') || clean.includes('الثالث الابتدائي')) return 'PRI_3';
  if (clean.includes('PRI_4') || clean.includes('الرابع الابتدائي')) return 'PRI_4';
  if (clean.includes('PRI_5') || clean.includes('الخامس الابتدائي')) return 'PRI_5';
  if (clean.includes('PRI_6') || clean.includes('السادس الابتدائي')) return 'PRI_6';
  if (clean.includes('IGCSE_AL') || clean.includes('A-LEVEL') || clean.includes('A LEVEL')) return 'IGCSE_AL';
  if (clean.includes('IGCSE_AS') || clean.includes('AS-LEVEL') || clean.includes('AS LEVEL')) return 'IGCSE_AS';
  if (clean.includes('IGCSE_OL') || clean.includes('O-LEVEL') || clean.includes('O LEVEL')) return 'IGCSE_OL';
  if (clean.includes('SAT_MATH') || clean === 'SAT') return 'SAT_MATH';
  if (clean.includes('ACT_MATH') || clean === 'ACT') return 'ACT_MATH';
  if (clean.includes('EST_MATH') || clean === 'EST') return 'EST_MATH';
  return clean;
}

export function resolveEffectiveStudentCurriculum(curr: string, grade: string): string {
  const normCurr = normalizeStudentCurriculumCode(curr);
  const normGrade = normalizeStudentGradeCode(grade);
  if (normCurr === 'AMERICAN' && /^US_GRADE_\d+$/.test(normGrade)) {
    return 'INTERNATIONAL';
  }
  return normCurr;
}

export function filterMatchingUnitsForStudent(
  student: StudentAdminSummary | null,
  units: any[]
): any[] {
  if (!student) return [];
  const sCurr = (student.curriculum || '').trim().toUpperCase();
  const sGrade = (student.gradeLevel || '').trim().toUpperCase();
  const effSCurr = resolveEffectiveStudentCurriculum(sCurr, sGrade);
  const normSGrade = normalizeStudentGradeCode(sGrade);

  return units.filter((u) => {
    const uCurr = (u.curriculum || '').trim().toUpperCase();
    const uGrade = (u.gradeLevel || u.grade_level || '').trim().toUpperCase();
    const effUCurr = resolveEffectiveStudentCurriculum(uCurr, uGrade);
    const normUGrade = normalizeStudentGradeCode(uGrade);
    return effUCurr === effSCurr && normUGrade === normSGrade;
  });
}

@Injectable({ providedIn: 'root' })
export class StudentsAdminApiService {
  private readonly http = inject(HttpClient);
  private readonly unitsService = inject(UnitsSubscriptionsService);
  private readonly swrCache = inject(SwrCacheService);

  fetchDatabaseUnits(): Observable<any[] | null> {
    return this.http.get<{ success: boolean; data: any[] }>('/api/v1/admin/units').pipe(
      map((res) => (Array.isArray(res?.data) ? res.data : null)),
      tap((data) => {
        if (data) {
          this.swrCache.set(ADMIN_UNITS_CACHE_KEY, data);
        }
      }),
      catchError(() =>
        this.unitsService.getRawUnits().pipe(
          map((res) => (Array.isArray(res?.data) && res.data.length > 0 ? res.data : null)),
          tap((data) => {
            if (data) {
              this.swrCache.set(ADMIN_UNITS_CACHE_KEY, data);
            }
          }),
          catchError(() => of(null))
        )
      )
    );
  }

  approveDevice(deviceId: string): Observable<unknown> {
    return this.http.patch(`/api/v1/admin/device-requests/${deviceId}/approve`, {});
  }

  rejectDevice(deviceId: string): Observable<unknown> {
    return this.http.patch(`/api/v1/admin/device-requests/${deviceId}/reject`, {});
  }

  fetchStudentSubscriptions(studentId: string): Observable<any[]> {
    return this.http
      .get<{ success: boolean; data: any[] }>(`/api/v1/admin/subscriptions/student/${studentId}`)
      .pipe(
        map((res) => res?.data || []),
        catchError(() => of([]))
      );
  }

  revokeSubscription(payload: {
    student_id: string;
    subscription_id: string;
    unit_id: string;
  }): Observable<{ success: boolean; remainingActiveCount: number; hasActiveSubscription: boolean }> {
    return this.http.post<{
      success: boolean;
      remainingActiveCount: number;
      hasActiveSubscription: boolean;
    }>('/api/v1/admin/subscriptions/revoke', payload);
  }

  activateSubscription(payload: {
    student_id: string;
    unit_id: string;
    access_scope: 'FULL' | 'ASSESSMENTS_ONLY';
  }): Observable<{ success: boolean; data?: any; error?: any }> {
    return this.http.post<{ success: boolean; data?: any; error?: any }>(
      '/api/v1/admin/subscriptions/activate',
      payload
    );
  }

  activateMultipleSubscriptions(
    studentId: string,
    unitIds: string[],
    accessScope: 'FULL' | 'ASSESSMENTS_ONLY'
  ): Observable<{ succeeded: number; failed: number; lastError: any }> {
    const uniqueIds = Array.from(new Set(unitIds.filter((id) => Boolean(id))));
    if (uniqueIds.length === 0) {
      return of({ succeeded: 0, failed: 0, lastError: null });
    }
    return forkJoin(
      uniqueIds.map((unitId) =>
        this.activateSubscription({
          student_id: studentId,
          unit_id: unitId,
          access_scope: accessScope
        }).pipe(
          map(() => ({ ok: true as const, err: null })),
          catchError((err) => of({ ok: false as const, err }))
        )
      )
    ).pipe(
      map((results) => {
        const succeeded = results.filter((r) => r.ok).length;
        const failedItems = results.filter((r) => !r.ok);
        return {
          succeeded,
          failed: failedItems.length,
          lastError: failedItems[0]?.err ?? null
        };
      })
    );
  }

  updateSubscriptionStatus(
    studentId: string,
    status: 'ACTIVE' | 'FROZEN' | 'CANCELLED'
  ): Observable<unknown> {
    return this.http.patch(`/api/v1/admin/subscriptions/${studentId}/status`, { status });
  }

  adjustXp(studentId: string, xpDelta: number, reason: string): Observable<unknown> {
    return this.http.post('/api/v1/admin/gamification/adjust-xp', {
      student_id: studentId,
      xp_delta: xpDelta,
      reason
    });
  }

  toggleLeaderboardVisibility(studentId: string, isHidden: boolean): Observable<unknown> {
    return this.http.post('/api/v1/admin/gamification/adjust-xp', {
      student_id: studentId,
      xp_delta: 0,
      is_leaderboard_hidden: isHidden
    });
  }

  promoteStudents(payload: {
    mode: PromotionMode;
    studentIds: string[];
    excludedStudentIds: string[];
    graduationDecisions: Record<string, GraduationDecision>;
  }): Observable<{ success: boolean; data: PromoteStudentsResponse }> {
    return this.http.post<{ success: boolean; data: PromoteStudentsResponse }>(
      '/api/v1/admin/users/students/promote',
      payload
    );
  }

  toggleArchiveStudent(studentId: string, archived: boolean): Observable<{ success: boolean; data: any }> {
    return this.http.patch<{ success: boolean; data: any }>(
      `/api/v1/admin/users/students/${studentId}/archive`,
      { archived }
    );
  }

  revokeSingleApprovedDevice(
    studentId: string,
    deviceUuid: string
  ): Observable<ApprovedDeviceEntry[]> {
    const encodedUuid = encodeURIComponent(deviceUuid);
    return this.http
      .delete<{ success: boolean; data: { approvedDevices: any[] } }>(
        `/api/v1/admin/users/students/${studentId}/devices/${encodedUuid}`
      )
      .pipe(
        map((res) =>
          (res?.data?.approvedDevices || []).map((d: any) => ({
            deviceUuid: d.device_uuid || '',
            deviceType: d.device_type || 'WEB',
            browserInfo: d.browser_info || 'Unknown Browser',
            ipAddress: d.ip_address || '',
            approvedAt: d.approved_at || null
          }))
        )
      );
  }

  revokeAllApprovedDevices(studentId: string): Observable<unknown> {
    return this.http.delete<{ success: boolean; data: { approvedDevices: any[] } }>(
      `/api/v1/admin/users/students/${studentId}/devices`
    );
  }

  permanentlyDeleteStudent(studentId: string): Observable<{ success: boolean; data: any }> {
    return this.http.delete<{ success: boolean; data: any }>(
      `/api/v1/admin/users/students/${studentId}`
    );
  }

  permanentlyDeleteUser(userId: string): Observable<{ success: boolean; data: unknown }> {
    return this.http.delete<{ success: boolean; data: unknown }>(
      `/api/v1/admin/users/${userId}`
    );
  }

  resetStudentPin(studentId: string): Observable<{ success: boolean; data: any }> {
    return this.http.post<{ success: boolean; data: any }>(
      `/api/v1/admin/users/${studentId}/reset-student-pin`,
      {}
    );
  }

  resetParentPin(studentId: string): Observable<{ success: boolean; data: any }> {
    return this.http.post<{ success: boolean; data: any }>(
      `/api/v1/admin/users/${studentId}/reset-parent-pin`,
      {}
    );
  }

  updateStudentParentPhone(
    studentId: string,
    parentPhone: string
  ): Observable<{ success: boolean; data: { studentId: string; parentPhone: string; parent_phone: string } }> {
    return this.http.patch<{
      success: boolean;
      data: { studentId: string; parentPhone: string; parent_phone: string };
    }>(`/api/v1/admin/users/students/${studentId}/parent-phone`, { parentPhone });
  }
}
