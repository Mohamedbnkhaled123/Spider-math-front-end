import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { AdminPortalStatus } from '../../shared/components/admin-access-modal/admin-access-modal.models';
import { AdminSecurityAccessState } from '../../features/super-admin-dashboard/components/admin-security-settings-modal/admin-security-settings-modal.models';

export interface IAuthApiEnvelope<T> {
  readonly success: boolean;
  readonly data: T;
  readonly message?: string;
}

export interface IAuthUserResponseDto {
  readonly _id?: string;
  readonly id?: string;
  readonly fullName?: string;
  readonly full_name?: string;
  readonly email?: string;
  readonly role?: string;
  readonly phone?: string;
  readonly parentPhone?: string;
  readonly parent_phone?: string;
  readonly country?: string;
  readonly timezone?: string | null;
  readonly governorate?: string;
  readonly curriculum?: string;
  readonly grade_level?: string;
  readonly gradeLevel?: string;
  readonly academic_term?: string;
  readonly academicTerm?: string;
  readonly student_ha_code?: string;
  readonly studentCode?: string;
  readonly avatar_url?: string;
  readonly avatarUrl?: string;
  readonly is_profile_completed?: boolean;
  readonly isProfileCompleted?: boolean;
  readonly account_lock_status?: string;
  readonly total_xp?: number;
  readonly totalXp?: number;
  readonly isActiveSubscription?: boolean;
}

export interface IGoogleLoginResponseData {
  readonly isNewUser: boolean;
  readonly isProfileCompleted: boolean;
  readonly isPendingApproval?: boolean;
  readonly token: string;
  readonly user: IAuthUserResponseDto;
  readonly studentId?: string;
  readonly studentCode?: string;
  readonly pollToken?: string;
}

export interface IStudentCodeLoginResponseData {
  readonly token?: string;
  readonly user?: IAuthUserResponseDto;
  readonly requiresPinSetup?: boolean;
  readonly requiresPhoneVerification?: boolean;
}

export interface IParentActivateResponseData {
  readonly requiresPinSetup?: boolean;
  readonly token?: string;
  readonly parent?: {
    readonly id?: string;
    readonly fullName?: string;
    readonly phone?: string;
  };
  readonly linkedChildren?: ReadonlyArray<Record<string, unknown>>;
}

export interface IDirectRegisterResponseData {
  readonly studentCode: string;
  readonly token: string;
  readonly user: IAuthUserResponseDto;
}

export interface IAdminLoginResponseData {
  readonly token: string;
  readonly user: IAuthUserResponseDto;
  readonly devDeviceTrustToken?: string;
}

/**
 * Canonical HTTP service for authentication, registration, profile updates,
 * and admin security access endpoints. Keeps `HttpClient` out of auth/profile UI components.
 */
@Injectable({ providedIn: 'root' })
export class AuthPortalApiService {
  private readonly http = inject(HttpClient);

  googleLogin(payload: Record<string, unknown>): Observable<IAuthApiEnvelope<IGoogleLoginResponseData>> {
    return this.http.post<IAuthApiEnvelope<IGoogleLoginResponseData>>(
      '/api/v1/auth/google-login',
      payload
    );
  }

  studentCodeLogin(payload: Record<string, unknown>): Observable<IAuthApiEnvelope<IStudentCodeLoginResponseData>> {
    return this.http.post<IAuthApiEnvelope<IStudentCodeLoginResponseData>>(
      '/api/v1/auth/student-code-login',
      payload
    );
  }

  parentActivateLogin(payload: Record<string, unknown>): Observable<IAuthApiEnvelope<IParentActivateResponseData>> {
    return this.http.post<IAuthApiEnvelope<IParentActivateResponseData>>(
      '/api/v1/auth/parent-activate-login',
      payload
    );
  }

  registerStudentDirect(payload: Record<string, unknown>): Observable<IAuthApiEnvelope<IDirectRegisterResponseData>> {
    return this.http.post<IAuthApiEnvelope<IDirectRegisterResponseData>>(
      '/api/v1/auth/register-student-direct',
      payload
    );
  }

  getStudentProfile(): Observable<IAuthApiEnvelope<{ user: IAuthUserResponseDto }>> {
    return this.http.get<IAuthApiEnvelope<{ user: IAuthUserResponseDto }>>(
      '/api/v1/auth/profile'
    );
  }

  updateStudentProfile(
    payload: Record<string, unknown>
  ): Observable<IAuthApiEnvelope<{ user: IAuthUserResponseDto }>> {
    return this.http.patch<IAuthApiEnvelope<{ user: IAuthUserResponseDto }>>(
      '/api/v1/auth/profile',
      payload
    );
  }

  getAdminPortalStatus(): Observable<IAuthApiEnvelope<AdminPortalStatus>> {
    return this.http.get<IAuthApiEnvelope<AdminPortalStatus>>('/api/v1/auth/admin-portal-status');
  }

  devDeviceLogin(payload: {
    readonly deviceUuid: string;
    readonly deviceTrustToken: string;
  }): Observable<IAuthApiEnvelope<IAdminLoginResponseData>> {
    return this.http.post<IAuthApiEnvelope<IAdminLoginResponseData>>(
      '/api/v1/auth/dev-device-login',
      payload
    );
  }

  submitAdminAccessCode(
    endpoint: string,
    payload: Record<string, unknown>
  ): Observable<IAuthApiEnvelope<IAdminLoginResponseData>> {
    return this.http.post<IAuthApiEnvelope<IAdminLoginResponseData>>(endpoint, payload);
  }

  teacherGoogleLogin(payload: Record<string, unknown>): Observable<IAuthApiEnvelope<IAdminLoginResponseData>> {
    return this.http.post<IAuthApiEnvelope<IAdminLoginResponseData>>(
      '/api/v1/auth/teacher-google-login',
      payload
    );
  }

  getAdminSecurityAccess(): Observable<IAuthApiEnvelope<AdminSecurityAccessState>> {
    return this.http.get<IAuthApiEnvelope<AdminSecurityAccessState>>(
      '/api/v1/admin/users/security-access'
    );
  }

  updateAdminSecurityAccess(
    payload: Record<string, unknown>
  ): Observable<IAuthApiEnvelope<AdminSecurityAccessState>> {
    return this.http.patch<IAuthApiEnvelope<AdminSecurityAccessState>>(
      '/api/v1/admin/users/security-access',
      payload
    );
  }
}
