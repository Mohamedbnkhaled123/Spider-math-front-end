import { Injectable, inject, signal, effect, PLATFORM_ID, NgZone, OnDestroy } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Router } from '@angular/router';
import { Observable, catchError, map, of } from 'rxjs';
import { INotificationItem, INotificationsResponse } from './notifications.models';
import { AuthService } from '../auth/auth.service';
import { IEnablePushOptions, WebPushManagerService } from './web-push-manager.service';
import { IBrowserNotificationOptions, NotificationAlertService } from './notification-alert.service';

@Injectable({
  providedIn: 'root'
})
export class NotificationsService implements OnDestroy {
  private readonly http = inject(HttpClient);
  private readonly authService = inject(AuthService);
  private readonly router = inject(Router);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly ngZone = inject(NgZone);
  private readonly webPush = inject(WebPushManagerService);
  private readonly alerts = inject(NotificationAlertService);
  private readonly apiBase = '/api/v1/notifications';

  // Core Notification List Signals
  readonly notifications = signal<INotificationItem[]>([]);
  readonly unreadCount = signal<number>(0);
  readonly isLoading = signal<boolean>(false);
  readonly isDropdownOpen = signal<boolean>(false);

  // Forwarded Signals from Sub-Services (100% Facade Contract Compatibility)
  readonly permissionStatus = this.webPush.permissionStatus;
  readonly isSupported = this.webPush.isSupported;
  readonly isPromptDismissed = this.webPush.isPromptDismissed;
  readonly isServiceWorkerReady = this.webPush.isServiceWorkerReady;
  readonly isPushSupported = this.webPush.isPushSupported;
  readonly isPushSubscribed = this.webPush.isPushSubscribed;
  readonly isPushBusy = this.webPush.isPushBusy;
  readonly isPushServerConfigured = this.webPush.isPushServerConfigured;
  readonly pushFeedbackMessage = this.webPush.pushFeedbackMessage;
  readonly isIosNeedsHomeScreen = this.webPush.isIosNeedsHomeScreen;
  readonly notificationsEnabled = this.alerts.notificationsEnabled;
  readonly activeToastNotification = this.alerts.activeToastNotification;

  // Internal polling & deduplication state
  private knownNotificationIds = new Set<string>();
  private isInitialLoadDone = false;
  private hasInitializedAuthEffect = false;
  private trackedUserId: string | null = null;
  private lastFetchTimestamp = 0;
  private initTimer: ReturnType<typeof setTimeout> | null = null;
  private pollingTimer: ReturnType<typeof setInterval> | null = null;

  private readonly handleVisibilityChange = () => {
    if (!isPlatformBrowser(this.platformId)) return;
    if (document.visibilityState === 'visible') {
      if (this.authService.isAuthenticated()) {
        this.startActiveTabPolling();
        this.refreshIfStale();
        if (!this.isPushSubscribed() && this.isPushSupported() && Notification.permission === 'granted') {
          void this.webPush.syncExistingPushSubscription();
        }
      }
    } else {
      this.stopPollingTimer();
    }
  };

  private readonly handleWindowFocus = () => {
    this.refreshIfStale();
  };

  private readonly handleServiceWorkerMessage = (event: MessageEvent) => {
    const data = event.data;
    if (!data || typeof data !== 'object') return;

    if (data.type === 'PUSH_NOTIFICATION_RECEIVED') {
      this.ngZone.run(() => {
        if (this.authService.isAuthenticated()) {
          this.fetchNotifications(false, true);
        }
      });
    } else if (data.type === 'PUSH_SUBSCRIPTION_CHANGED') {
      this.ngZone.run(() => {
        if (this.authService.isAuthenticated()) {
          void this.webPush.syncExistingPushSubscription();
        }
      });
    } else if (data.type === 'NOTIFICATION_CLICK_NAVIGATE' && typeof data.url === 'string') {
      this.ngZone.run(() => {
        if (typeof data.notificationId === 'string' && data.notificationId.trim()) {
          this.markAsRead(data.notificationId.trim()).subscribe();
        }
        const resolved = this.alerts.resolveActionUrl(data.url, {
          category: typeof data.category === 'string' ? data.category : null,
          title: typeof data.title === 'string' ? data.title : null,
          body: typeof data.body === 'string' ? data.body : null
        });
        void this.router.navigateByUrl(resolved);
      });
    }
  };

  constructor() {
    this.webPush.registerAutoActivateInvoker(() => this.tryAutoActivatePush());

    if (isPlatformBrowser(this.platformId)) {
      this.webPush.detectBrowserCapabilities();

      this.ngZone.runOutsideAngular(() => {
        document.addEventListener('visibilitychange', this.handleVisibilityChange);
        window.addEventListener('focus', this.handleWindowFocus);
        if ('serviceWorker' in navigator) {
          navigator.serviceWorker.addEventListener('message', this.handleServiceWorkerMessage);
        }
        this.webPush.attachAutoPushGestureListener();

        this.initTimer = setTimeout(() => {
          this.initTimer = null;
          if (this.authService.isAuthenticated()) {
            this.webPush.registerServiceWorker();
            this.startActiveTabPolling();
          }
        }, 300);
      });
    }

    // Reset state cleanly on logout or account switch so old alerts never replay for another user
    effect(() => {
      const currentUser = this.authService.currentUser();
      const nextUserId = currentUser?._id ?? null;

      if (!this.hasInitializedAuthEffect) {
        this.hasInitializedAuthEffect = true;
        this.trackedUserId = nextUserId;
        if (nextUserId && isPlatformBrowser(this.platformId)) {
          this.webPush.registerServiceWorker();
          this.startActiveTabPolling();
          void this.webPush.syncExistingPushSubscription();
        }
        return;
      }

      if (nextUserId !== this.trackedUserId) {
        this.trackedUserId = nextUserId;
        this.resetInMemoryNotificationState();

        if (nextUserId && isPlatformBrowser(this.platformId)) {
          this.webPush.registerServiceWorker();
          this.startActiveTabPolling();
          this.fetchNotifications();
          this.webPush.handleAuthenticatedPushAutoActivation();
        } else {
          this.stopPollingTimer();
        }
      }
    });
  }

  ngOnDestroy(): void {
    if (this.initTimer) {
      clearTimeout(this.initTimer);
      this.initTimer = null;
    }
    this.stopPollingTimer();
    this.alerts.dismissToast();
    this.webPush.cleanupTimersAndListeners();

    if (isPlatformBrowser(this.platformId)) {
      document.removeEventListener('visibilitychange', this.handleVisibilityChange);
      window.removeEventListener('focus', this.handleWindowFocus);
      if ('serviceWorker' in navigator) {
        navigator.serviceWorker.removeEventListener('message', this.handleServiceWorkerMessage);
      }
    }
  }

  // =========================================================================
  // Web Push Facade Methods
  // =========================================================================

  tryAutoActivatePush(): Promise<boolean> {
    return this.webPush.tryAutoActivatePush((opts) => this.enableBackgroundPush(opts));
  }

  syncExistingPushSubscription(): Promise<void> {
    return this.webPush.syncExistingPushSubscription();
  }

  enableBackgroundPush(options: IEnablePushOptions = {}): Promise<boolean> {
    return this.webPush.enableBackgroundPush(options);
  }

  disableBackgroundPush(): Promise<void> {
    return this.webPush.disableBackgroundPush();
  }

  cleanupPushOnLogout(): Promise<void> {
    return this.webPush.cleanupPushOnLogout();
  }

  async sendTestPushNotification(): Promise<void> {
    if (!this.authService.isAuthenticated()) return;
    if (this.isPushSubscribed()) {
      await this.webPush.sendBackendTestPush();
      return;
    }
    this.sendTestNotification();
  }

  async requestNotificationPermission(): Promise<NotificationPermission> {
    if (!isPlatformBrowser(this.platformId) || !('Notification' in window)) {
      this.permissionStatus.set('denied');
      return 'denied';
    }
    await this.enableBackgroundPush();
    return this.permissionStatus();
  }

  dismissPrompt(): void {
    this.webPush.dismissPrompt();
  }

  // =========================================================================
  // Alert & Toast Facade Methods
  // =========================================================================

  toggleNotificationsEnabled(): void {
    this.alerts.toggleNotificationsEnabled();
  }

  dismissToast(): void {
    this.alerts.dismissToast();
  }

  sendTestNotification(): void {
    this.alerts.sendTestNotification();
  }

  showRealBrowserNotification(opts: IBrowserNotificationOptions): Promise<void> {
    return this.alerts.showRealBrowserNotification(opts);
  }

  playNotificationChime(): void {
    this.alerts.playNotificationChime();
  }

  // =========================================================================
  // Notification CRUD & Visibility-Aware Polling
  // =========================================================================

  fetchNotifications(unreadOnly: boolean = false, isBackgroundPolling: boolean = false): void {
    if (!this.authService.isAuthenticated()) {
      this.resetInMemoryNotificationState();
      return;
    }

    if (!isBackgroundPolling) {
      this.isLoading.set(true);
    }

    this.lastFetchTimestamp = Date.now();
    const requestUserId = this.authService.currentUser()?._id ?? null;

    let params = new HttpParams().set('limit', '15');
    if (unreadOnly) {
      params = params.set('unreadOnly', 'true');
    }

    this.http
      .get<{ success: boolean; data: INotificationsResponse }>(this.apiBase, { params })
      .pipe(
        map((res) => res.data),
        catchError(() => of(null))
      )
      .subscribe({
        next: (data) => {
          this.isLoading.set(false);
          if (!data || requestUserId !== (this.authService.currentUser()?._id ?? null)) {
            return;
          }

          const incomingList = data.notifications || [];
          const newUnreadCount = data.unreadCount ?? 0;

          if (this.isInitialLoadDone && this.notificationsEnabled()) {
            const newlyArrived = incomingList.filter(
              (n) => !n.is_read && !this.knownNotificationIds.has(n._id)
            );

            if (newlyArrived.length > 0) {
              this.playNotificationChime();
              if (newlyArrived.length === 1) {
                this.alerts.triggerToastAlert(newlyArrived[0]);
              } else {
                this.alerts.triggerSummaryToastAlert(newlyArrived);
              }

              if (!this.isPushSubscribed() && this.permissionStatus() === 'granted') {
                for (const notif of newlyArrived) {
                  void this.showRealBrowserNotification({
                    title: notif.title_ar || notif.title_en || 'Spider Math',
                    body: notif.body_ar || notif.body_en || 'لديك تنبيه جديد في منصة سبايدر ماث',
                    url: notif.action_url || '/',
                    category: notif.alert_category,
                    tag: `spider-${notif._id}`,
                    playChime: false
                  });
                }
              }
            }
          }

          for (const notif of incomingList) {
            this.knownNotificationIds.add(notif._id);
          }
          this.isInitialLoadDone = true;

          this.notifications.set(incomingList);
          this.unreadCount.set(newUnreadCount);
        },
        error: () => {
          this.isLoading.set(false);
        }
      });
  }

  markAsRead(notificationId: string): Observable<boolean> {
    const existing = this.notifications().find((n) => n._id === notificationId);
    this.notifications.update((list) =>
      list.map((n) => (n._id === notificationId ? { ...n, is_read: true } : n))
    );
    if (!existing || !existing.is_read) {
      this.unreadCount.update((count) => Math.max(0, count - 1));
    }

    return this.http
      .patch<{ success: boolean }>(`${this.apiBase}/${notificationId}/read`, {})
      .pipe(
        map((res) => res.success),
        catchError(() => of(true))
      );
  }

  markAllAsRead(): Observable<boolean> {
    this.notifications.set([]);
    this.unreadCount.set(0);
    this.dismissToast();

    return this.http.patch<{ success: boolean }>(`${this.apiBase}/read-all`, {}).pipe(
      map((res) => res.success),
      catchError(() => of(true))
    );
  }

  toggleDropdown(): void {
    const nextState = !this.isDropdownOpen();
    this.isDropdownOpen.set(nextState);
    if (nextState && this.authService.isAuthenticated()) {
      this.fetchNotifications();
    }
  }

  closeDropdown(): void {
    this.isDropdownOpen.set(false);
  }

  private resetInMemoryNotificationState(): void {
    this.knownNotificationIds.clear();
    this.isInitialLoadDone = false;
    this.lastFetchTimestamp = 0;
    this.notifications.set([]);
    this.unreadCount.set(0);
    this.isLoading.set(false);
    this.isDropdownOpen.set(false);
    this.dismissToast();
  }

  private stopPollingTimer(): void {
    if (this.pollingTimer) {
      clearInterval(this.pollingTimer);
      this.pollingTimer = null;
    }
  }

  private startActiveTabPolling(): void {
    if (!isPlatformBrowser(this.platformId) || this.pollingTimer) return;
    if (document.visibilityState === 'hidden') return;

    this.ngZone.runOutsideAngular(() => {
      this.pollingTimer = setInterval(() => {
        if (this.authService.isAuthenticated() && document.visibilityState === 'visible') {
          this.ngZone.run(() => {
            this.fetchNotifications(false, true);
          });
        }
      }, 45000);
    });
  }

  private refreshIfStale(): void {
    if (!this.authService.isAuthenticated()) return;
    if (Date.now() - this.lastFetchTimestamp < 4000) return;

    this.ngZone.run(() => {
      this.fetchNotifications(false, true);
    });
  }
}
