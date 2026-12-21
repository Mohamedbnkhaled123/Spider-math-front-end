import { HttpInterceptorFn, HttpErrorResponse } from '@angular/common/http';
import { inject, PLATFORM_ID } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { Router } from '@angular/router';
import { catchError, throwError } from 'rxjs';
import { AuthService } from '../auth/auth.service';

/**
 * Functional HTTP Interceptor handling authorization revivals,
 * device approvals (HTTP 423 Locked), and authentication expirations.
 */
export const errorRevokeInterceptor: HttpInterceptorFn = (req, next) => {
  const platformId = inject(PLATFORM_ID);
  const isBrowser = isPlatformBrowser(platformId);
  const authService = inject(AuthService);
  const router = inject(Router);

  return next(req).pipe(
    catchError((error: HttpErrorResponse) => {
      // Never perform client-side session clearing or redirects during SSR on the server
      if (!isBrowser) {
        return throwError(() => error);
      }

      // HTTP 423: Account Suspended OR Device Pending Teacher Approval
      if (error.status === 423) {
        const errorCode = error.error?.error?.code;
        if (errorCode === 'ACCOUNT_SUSPENDED_423') {
          if (!router.url.includes('/login')) {
            authService.clearSession('/login');
          }
          return throwError(() => error);
        }

        const details = error.error?.error?.details;
        const pendingStudentId =
          typeof details?.studentId === 'string' && details.studentId.trim()
            ? details.studentId.trim()
            : undefined;
        const pendingStudentCode =
          typeof details?.studentCode === 'string' && details.studentCode.trim()
            ? details.studentCode.trim().toUpperCase()
            : undefined;
        const pendingDeviceUuid =
          typeof details?.deviceUuid === 'string' && details.deviceUuid.trim()
            ? details.deviceUuid.trim()
            : undefined;
        const pendingPollToken =
          typeof details?.pollToken === 'string' && details.pollToken.trim()
            ? details.pollToken.trim()
            : undefined;

        if (pendingStudentId || pendingStudentCode || pendingDeviceUuid || pendingPollToken) {
          authService.setPendingDeviceApproval(true, {
            studentId: pendingStudentId,
            studentCode: pendingStudentCode,
            deviceUuid: pendingDeviceUuid,
            pollToken: pendingPollToken
          });
        } else {
          authService.setPendingDeviceApproval(true);
        }

        // If the user is on the login page, let the login page display the approval card/modal in front of the student.
        // Otherwise (e.g. from student dashboard or other protected routes), navigate to /pending-device-approval.
        if (!router.url.includes('/login')) {
          router.navigate(['/pending-device-approval']);
        }
      }

      // HTTP 401: Unauthorized / Token Expired
      else if (error.status === 401) {
        const isAuthExempt =
          req.url.includes('/api/v1/auth/google') ||
          req.url.includes('/api/v1/auth/parent-login') ||
          req.url.includes('/api/v1/auth/parent-activate-login') ||
          req.url.includes('/api/v1/auth/admin-login') ||
          req.url.includes('/api/v1/auth/teacher-google-login') ||
          req.url.includes('/api/v1/auth/dev-device-login') ||
          req.url.includes('/api/v1/auth/dev-setup-code') ||
          req.url.includes('/api/v1/auth/teacher-setup-code') ||
          req.url.includes('/api/v1/auth/register-student-direct') ||
          req.url.includes('/api/v1/auth/device-status') ||
          req.url.includes('/api/v1/auth/check-device-status') ||
          req.url.includes('/api/v1/auth/student-code-login');

        // Do not force logout if checking device status or currently awaiting approval
        if (!isAuthExempt && !authService.isPendingDeviceApproval()) {
          authService.clearSession('/login');
        }
      }

      // HTTP 429: Rate-Limiting Threshold Exceeded
      else if (error.status === 429) {
        console.warn('[errorRevokeInterceptor] Rate limit reached. Backoff advised.');
      }

      return throwError(() => error);
    })
  );
};
