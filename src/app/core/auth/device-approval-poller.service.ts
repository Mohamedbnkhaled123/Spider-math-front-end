import { Injectable, PLATFORM_ID, inject } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { Observable, Subscription, catchError, map, of } from 'rxjs';
import { AuthService, IPendingDeviceApprovalContext, IUserDto } from './auth.service';
import { DeviceFingerprintService } from './device-fingerprint.service';

export interface IDeviceApprovalCheckResult {
  readonly isApproved: boolean;
  readonly token?: string;
  readonly user?: IUserDto;
  readonly failed?: boolean;
}

export interface IDeviceApprovalPollConfig {
  readonly intervalMs?: number;
  readonly context?: IPendingDeviceApprovalContext;
  readonly onApproved: (result: IDeviceApprovalCheckResult) => void;
  readonly onPending?: () => void;
  readonly onError?: () => void;
}

export interface IDeviceApprovalPollHandle {
  readonly stop: () => void;
  readonly checkNow: () => void;
}

/**
 * Shared polling service for `/api/v1/auth/device-status`.
 * Reusable across `LoginPageComponent` (4s interval) and `PendingDeviceApprovalComponent` (5s interval).
 */
@Injectable({
  providedIn: 'root'
})
export class DeviceApprovalPollerService {
  private readonly http = inject(HttpClient);
  private readonly authService = inject(AuthService);
  private readonly fingerprintService = inject(DeviceFingerprintService);
  private readonly platformId = inject(PLATFORM_ID);

  /**
   * Executes a single `/api/v1/auth/device-status` check with `X-Device-UUID`,
   * `X-Device-Poll-Token` (C-01), and target student context params.
   */
  checkOnce(context?: IPendingDeviceApprovalContext): Observable<IDeviceApprovalCheckResult> {
    const deviceUuid =
      context?.deviceUuid?.trim() || this.fingerprintService.getExistingDeviceUuidSync();
    const pollToken = context?.pollToken?.trim() || this.authService.getPendingPollToken();
    const params = this.authService.buildDeviceStatusQueryParams(context);
    const headers: Record<string, string> = {
      'X-Device-UUID': deviceUuid,
      ...(pollToken ? { 'X-Device-Poll-Token': pollToken } : {})
    };

    return this.http
      .get<{ success: boolean; data?: { isApproved?: boolean; token?: string; user?: IUserDto } }>(
        '/api/v1/auth/device-status',
        {
          headers,
          params
        }
      )
      .pipe(
        map((res) => ({
          isApproved: Boolean(res?.data?.isApproved),
          token: res?.data?.token,
          user: res?.data?.user
        })),
        catchError(() => of({ isApproved: false, failed: true }))
      );
  }

  /**
   * Starts a browser-guarded polling loop that automatically stops once the device is approved.
   */
  startPolling(config: IDeviceApprovalPollConfig): IDeviceApprovalPollHandle {
    let timerId: ReturnType<typeof setInterval> | null = null;
    let activeSub: Subscription | null = null;
    let isStopped = false;

    const stop = () => {
      isStopped = true;
      if (timerId !== null) {
        clearInterval(timerId);
        timerId = null;
      }
      if (activeSub) {
        activeSub.unsubscribe();
        activeSub = null;
      }
    };

    const runCheck = () => {
      if (isStopped || activeSub) return;
      activeSub = this.checkOnce(config.context).subscribe({
        next: (result) => {
          activeSub = null;
          if (isStopped) return;
          if (result.failed) {
            config.onError?.();
            return;
          }
          if (result.isApproved) {
            stop();
            config.onApproved(result);
          } else {
            config.onPending?.();
          }
        },
        error: () => {
          activeSub = null;
          if (!isStopped) config.onError?.();
        }
      });
    };

    if (isPlatformBrowser(this.platformId)) {
      const intervalMs = config.intervalMs ?? 10000;
      timerId = setInterval(runCheck, intervalMs);
    }

    return {
      stop,
      checkNow: runCheck
    };
  }
}
