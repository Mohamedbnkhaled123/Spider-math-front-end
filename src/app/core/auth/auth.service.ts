import { Injectable, Injector, signal, computed, inject, PLATFORM_ID } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { Router } from '@angular/router';
import { SwrCacheService } from '../services/swr-cache.service';
import { getBrowserTimeZone } from '../../shared/utils/format-date.util';

export type UserRole = 'SUPER_ADMIN' | 'STUDENT' | 'PARENT';

export interface IUserDto {
  readonly _id: string;
  readonly student_ha_code?: string;
  readonly full_name: string;
  readonly email: string;
  readonly phone?: string;
  readonly parent_phone?: string;
  readonly country?: string;
  readonly timezone?: string | null;
  readonly avatar_url?: string;
  readonly avatarUrl?: string;
  readonly role: UserRole;
  readonly curriculum?: string;
  readonly grade_level?: string;
  readonly academic_term?: string;
  readonly governorate?: string;
  readonly total_xp?: number;
  readonly has_active_subscription?: boolean;
  readonly account_lock_status?: string;
  readonly approved_devices_count?: number;
}

export interface IPendingDeviceApprovalContext {
  readonly studentId?: string;
  readonly studentCode?: string;
  readonly deviceUuid?: string;
  readonly pollToken?: string;
}

@Injectable({
  providedIn: 'root'
})
export class AuthService {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly router = inject(Router);
  private readonly injector = inject(Injector);
  private readonly swrCache = inject(SwrCacheService);

  private readonly TOKEN_KEY = 'spider_math_jwt';
  private readonly USER_KEY = 'spider_math_user';
  private readonly PENDING_DEVICE_KEY = 'spider_math_pending_device';
  private readonly PENDING_DEVICE_CONTEXT_KEY = 'spider_math_pending_device_context';

  // Signals
  readonly currentUser = signal<IUserDto | null>(null);
  readonly currentToken = signal<string | null>(null);
  readonly isPendingDeviceApproval = signal<boolean>(false);
  readonly pendingDeviceContext = signal<IPendingDeviceApprovalContext | null>(null);
  readonly isLoggingOut = signal<boolean>(false);
  readonly isAuthInitialized = signal<boolean>(false);

  // Computed Signals
  readonly isAuthenticated = computed(() => !!this.currentUser());
  readonly currentRole = computed(() => this.currentUser()?.role ?? null);
  readonly isSuperAdmin = computed(() => this.currentUser()?.role === 'SUPER_ADMIN');
  readonly isStudent = computed(() => this.currentUser()?.role === 'STUDENT');
  readonly isParent = computed(() => this.currentUser()?.role === 'PARENT');
  readonly hasActiveSubscription = computed(() => !!this.currentUser()?.has_active_subscription);

  constructor() {
    this.restoreSession();
  }

  /**
   * Sets authenticated session and persists credentials in client storage.
   */
  setSession(token: string, user: IUserDto): void {
    const avatar = user.avatar_url || (user as any).avatarUrl;
    const normalizedUser: IUserDto = {
      ...user,
      avatar_url: avatar,
      avatarUrl: avatar
    };

    this.currentToken.set(token);
    this.currentUser.set(normalizedUser);
    this.isPendingDeviceApproval.set(false);
    this.pendingDeviceContext.set(null);
    this.isLoggingOut.set(false);

    if (isPlatformBrowser(this.platformId)) {
      try {
        localStorage.setItem(this.TOKEN_KEY, token);
        localStorage.setItem(this.USER_KEY, JSON.stringify(normalizedUser));
        sessionStorage.removeItem(this.PENDING_DEVICE_KEY);
        sessionStorage.removeItem(this.PENDING_DEVICE_CONTEXT_KEY);
      } catch (err) {
        console.error('[AuthService] Failed to save session:', err);
      }
      this.syncDeviceTimeZone();
    }
  }

  /**
   * Silently syncs the user's detected browser IANA timezone with the backend when changed,
   * so scheduled notifications and deadline alerts always match the user's local device time.
   */
  syncDeviceTimeZone(): void {
    if (!isPlatformBrowser(this.platformId)) return;
    const user = this.currentUser();
    const token = this.currentToken();
    if (!user?._id || !token || this.isPendingDeviceApproval()) return;

    const detectedTz = getBrowserTimeZone();
    if (!detectedTz || user.timezone === detectedTz) return;

    const syncKey = `sm_tz_synced_${user._id}_${detectedTz}`;
    try {
      if (sessionStorage.getItem(syncKey) === '1') return;
      sessionStorage.setItem(syncKey, '1');
    } catch {
      // Proceed even if sessionStorage is restricted
    }

    const http = this.injector.get(HttpClient, null);
    if (!http) return;

    http.patch('/api/v1/auth/timezone', { timezone: detectedTz }).subscribe({
      next: () => this.updateCurrentUser({ timezone: detectedTz }),
      error: () => {
        try {
          sessionStorage.removeItem(syncKey);
        } catch {}
      }
    });
  }

  /**
   * Updates partial properties on the active user signal.
   */
  updateCurrentUser(patch: Partial<IUserDto>): void {
    const avatar = patch.avatar_url || (patch as any).avatarUrl;
    const normalizedPatch: Partial<IUserDto> = {
      ...patch,
      ...(avatar !== undefined ? { avatar_url: avatar, avatarUrl: avatar } : {})
    };

    this.currentUser.update(current => current ? { ...current, ...normalizedPatch } : null);
    if (isPlatformBrowser(this.platformId)) {
      const user = this.currentUser();
      if (user) {
        localStorage.setItem(this.USER_KEY, JSON.stringify(user));
      }
    }
  }

  /**
   * Sets the pending device approval state (e.g. on HTTP 423) and tracks the target student context.
   */
  setPendingDeviceApproval(status: boolean, context?: IPendingDeviceApprovalContext): void {
    this.isPendingDeviceApproval.set(status);
    let nextContext = this.pendingDeviceContext();

    if (!status) {
      nextContext = null;
      this.pendingDeviceContext.set(null);
    } else if (context) {
      const normalized: IPendingDeviceApprovalContext = {
        ...(context.studentId?.trim() ? { studentId: context.studentId.trim() } : {}),
        ...(context.studentCode?.trim() ? { studentCode: context.studentCode.trim().toUpperCase() } : {}),
        ...(context.deviceUuid?.trim() ? { deviceUuid: context.deviceUuid.trim() } : {}),
        ...(context.pollToken?.trim() ? { pollToken: context.pollToken.trim() } : {})
      };
      if (normalized.studentId || normalized.studentCode || normalized.deviceUuid || normalized.pollToken) {
        nextContext = normalized;
        this.pendingDeviceContext.set(normalized);
      }
    }

    if (isPlatformBrowser(this.platformId)) {
      try {
        if (status) {
          sessionStorage.setItem(this.PENDING_DEVICE_KEY, 'true');
          if (nextContext) {
            sessionStorage.setItem(this.PENDING_DEVICE_CONTEXT_KEY, JSON.stringify(nextContext));
          }
        } else {
          sessionStorage.removeItem(this.PENDING_DEVICE_KEY);
          sessionStorage.removeItem(this.PENDING_DEVICE_CONTEXT_KEY);
        }
      } catch {}
    }
  }

  /**
   * Returns the one-time device approval poll token stored in memory / sessionStorage (C-01).
   */
  getPendingPollToken(): string | null {
    const inMemory = this.pendingDeviceContext()?.pollToken?.trim();
    if (inMemory) {
      return inMemory;
    }
    if (isPlatformBrowser(this.platformId)) {
      try {
        const contextJson = sessionStorage.getItem(this.PENDING_DEVICE_CONTEXT_KEY);
        if (contextJson) {
          const parsed = JSON.parse(contextJson) as IPendingDeviceApprovalContext;
          if (parsed?.pollToken?.trim()) {
            return parsed.pollToken.trim();
          }
        }
      } catch {}
    }
    return null;
  }

  /**
   * Builds query params scoping `/api/v1/auth/device-status` to the intended student
   * without leaking an unrelated logged-in session.
   */
  buildDeviceStatusQueryParams(overrides?: {
    studentId?: string | null;
    studentCode?: string | null;
  }): Record<string, string> {
    const overrideId = overrides?.studentId?.trim() || '';
    const overrideCode = overrides?.studentCode?.trim().toUpperCase() || '';
    if (overrideId || overrideCode) {
      return {
        ...(overrideId ? { studentId: overrideId } : {}),
        ...(overrideCode ? { studentCode: overrideCode } : {})
      };
    }

    const ctx = this.pendingDeviceContext();
    if (ctx?.studentId || ctx?.studentCode) {
      return {
        ...(ctx.studentId ? { studentId: ctx.studentId } : {}),
        ...(ctx.studentCode ? { studentCode: ctx.studentCode } : {})
      };
    }

    const user = this.currentUser();
    const userId = user?._id?.trim() || '';
    const userCode = user?.student_ha_code?.trim().toUpperCase() || '';
    return {
      ...(userId ? { studentId: userId } : {}),
      ...(userCode ? { studentCode: userCode } : {})
    };
  }

  /**
   * Clears session and redirects to guest landing.
   */
  clearSession(redirectUrl: string = '/'): void {
    this.currentToken.set(null);
    this.currentUser.set(null);
    this.isPendingDeviceApproval.set(false);
    this.pendingDeviceContext.set(null);
    this.swrCache.clearAll();

    if (isPlatformBrowser(this.platformId)) {
      this.isLoggingOut.set(true);
      localStorage.removeItem(this.TOKEN_KEY);
      localStorage.removeItem(this.USER_KEY);
      try {
        sessionStorage.removeItem(this.PENDING_DEVICE_KEY);
        sessionStorage.removeItem(this.PENDING_DEVICE_CONTEXT_KEY);
      } catch {}

      const navigateToTarget = () => {
        Promise.resolve(this.router.navigateByUrl(redirectUrl, { replaceUrl: true }))
          .then((ok) => {
            if (!ok && typeof window !== 'undefined' && !window.location.pathname.startsWith('/context.html')) {
              window.location.replace(redirectUrl);
              return;
            }
            this.isLoggingOut.set(false);
          })
          .catch(() => {
            this.isLoggingOut.set(false);
          });
      };

      void import('../services/modal-navigation.service')
        .then(({ ModalNavigationService }) => {
          const modalNav = this.injector.get(ModalNavigationService, null);
          if (modalNav?.isSettling()) {
            return modalNav.whenSettled().then(() => {
              modalNav.clearStack();
              navigateToTarget();
            });
          }
          modalNav?.clearStack();
          navigateToTarget();
          return;
        })
        .catch(() => {
          navigateToTarget();
        });
    }
  }

  /**
   * Restores session on browser launch.
   */
  private restoreSession(): void {
    if (isPlatformBrowser(this.platformId)) {
      try {
        const token = localStorage.getItem(this.TOKEN_KEY);
        const userJson = localStorage.getItem(this.USER_KEY);
        const isPending = sessionStorage.getItem(this.PENDING_DEVICE_KEY) === 'true';

        if (isPending) {
          this.isPendingDeviceApproval.set(true);
          const contextJson = sessionStorage.getItem(this.PENDING_DEVICE_CONTEXT_KEY);
          if (contextJson) {
            this.pendingDeviceContext.set(JSON.parse(contextJson) as IPendingDeviceApprovalContext);
          }
        }

        if (token && userJson) {
          const rawUser = JSON.parse(userJson) as IUserDto;
          const avatar = rawUser.avatar_url || (rawUser as any).avatarUrl;
          const user: IUserDto = {
            ...rawUser,
            avatar_url: avatar,
            avatarUrl: avatar
          };
          this.currentToken.set(token);
          this.currentUser.set(user);
        }
      } catch (err) {
        console.warn('[AuthService] Could not parse stored session:', err);
        this.clearSession();
      }
    }
    this.isAuthInitialized.set(true);
  }
}
