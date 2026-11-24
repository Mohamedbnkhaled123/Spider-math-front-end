import { Injectable, inject, signal, effect, PLATFORM_ID, NgZone, OnDestroy } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Router } from '@angular/router';
import { Observable, catchError, firstValueFrom, map, of } from 'rxjs';
import { INotificationItem, INotificationsResponse } from './notifications.models';
import { AuthService } from '../auth/auth.service';

@Injectable({
  providedIn: 'root'
})
export class NotificationsService implements OnDestroy {
  private readonly http = inject(HttpClient);
  private readonly authService = inject(AuthService);
  private readonly router = inject(Router);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly ngZone = inject(NgZone);
  private readonly apiBase = '/api/v1/notifications';

  // Signals
  readonly notifications = signal<INotificationItem[]>([]);
  readonly unreadCount = signal<number>(0);
  readonly isLoading = signal<boolean>(false);
  readonly isDropdownOpen = signal<boolean>(false);
  readonly permissionStatus = signal<NotificationPermission>('default');
  readonly isSupported = signal<boolean>(false);
  readonly isPromptDismissed = signal<boolean>(true);
  readonly notificationsEnabled = signal<boolean>(true);
  readonly activeToastNotification = signal<INotificationItem | null>(null);
  readonly isServiceWorkerReady = signal<boolean>(false);

  // Real-Time Web Push Signals (works even when the site is closed)
  readonly isPushSupported = signal<boolean>(false);
  readonly isPushSubscribed = signal<boolean>(false);
  readonly isPushBusy = signal<boolean>(false);
  readonly isPushServerConfigured = signal<boolean>(true);
  readonly pushFeedbackMessage = signal<string | null>(null);
  readonly isIosNeedsHomeScreen = signal<boolean>(false);

  // Internal tracking
  private knownNotificationIds = new Set<string>();
  private isInitialLoadDone = false;
  private hasInitializedAuthEffect = false;
  private trackedUserId: string | null = null;
  private lastFetchTimestamp = 0;
  private initTimer: ReturnType<typeof setTimeout> | null = null;
  private pollingTimer: ReturnType<typeof setInterval> | null = null;
  private toastTimer: ReturnType<typeof setTimeout> | null = null;
  private feedbackTimer: ReturnType<typeof setTimeout> | null = null;
  private swRegistrationPromise: Promise<ServiceWorkerRegistration | null> | null = null;
  private isAutoActivating = false;
  private hasGestureListener = false;

  private readonly PUSH_USER_DISABLED_KEY = 'spider_push_user_disabled';
  private readonly PUSH_AUTO_PROMPTED_KEY = 'spider_push_auto_prompted';

  private readonly handleAutoPushUserGesture = (event: Event) => {
    if (!isPlatformBrowser(this.platformId)) return;
    if (!event.isTrusted) return;
    if (!this.authService.isAuthenticated()) return;
    if (!this.isPushSupported() || this.isPushSubscribed()) return;

    if (Notification.permission === 'default') {
      void this.tryAutoActivatePush();
    } else {
      this.detachAutoPushGestureListener();
      if (Notification.permission === 'granted') {
        void this.syncExistingPushSubscription();
      }
    }
  };

  private readonly handleVisibilityChange = () => {
    if (!isPlatformBrowser(this.platformId)) return;
    if (document.visibilityState === 'visible') {
      if (this.authService.isAuthenticated()) {
        this.startActiveTabPolling();
        this.refreshIfStale();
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
    } else if (data.type === 'NOTIFICATION_CLICK_NAVIGATE' && typeof data.url === 'string') {
      this.ngZone.run(() => {
        const resolved = this.resolveActionUrl(data.url);
        this.router.navigateByUrl(resolved);
      });
    }
  };

  constructor() {
    if (isPlatformBrowser(this.platformId)) {
      this.detectBrowserCapabilities();

      try {
        const savedPref = localStorage.getItem('spider_notif_enabled');
        if (savedPref === 'false') {
          this.notificationsEnabled.set(false);
        }
      } catch {
        // Ignore storage read errors
      }

      this.ngZone.runOutsideAngular(() => {
        document.addEventListener('visibilitychange', this.handleVisibilityChange);
        window.addEventListener('focus', this.handleWindowFocus);
        if ('serviceWorker' in navigator) {
          navigator.serviceWorker.addEventListener('message', this.handleServiceWorkerMessage);
        }
        this.attachAutoPushGestureListener();

        this.initTimer = setTimeout(() => {
          this.initTimer = null;
          if (this.authService.isAuthenticated()) {
            this.registerServiceWorker();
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
          this.registerServiceWorker();
          this.startActiveTabPolling();
          void this.syncExistingPushSubscription();
        }
        return;
      }

      if (nextUserId !== this.trackedUserId) {
        this.trackedUserId = nextUserId;
        this.resetInMemoryNotificationState();

        if (nextUserId && isPlatformBrowser(this.platformId)) {
          this.registerServiceWorker();
          this.startActiveTabPolling();
          this.fetchNotifications();
          this.handleAuthenticatedPushAutoActivation();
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
    if (this.toastTimer) {
      clearTimeout(this.toastTimer);
      this.toastTimer = null;
    }
    if (this.feedbackTimer) {
      clearTimeout(this.feedbackTimer);
      this.feedbackTimer = null;
    }
    if (isPlatformBrowser(this.platformId)) {
      document.removeEventListener('visibilitychange', this.handleVisibilityChange);
      window.removeEventListener('focus', this.handleWindowFocus);
      this.detachAutoPushGestureListener();
      if ('serviceWorker' in navigator) {
        navigator.serviceWorker.removeEventListener('message', this.handleServiceWorkerMessage);
      }
    }
  }

  private detectBrowserCapabilities(): void {
    const ua = navigator.userAgent || '';
    const isIos = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    const isStandalone =
      (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) ||
      Boolean((navigator as any).standalone);

    this.isIosNeedsHomeScreen.set(isIos && !isStandalone);

    if ('Notification' in window) {
      this.isSupported.set(true);
      this.permissionStatus.set(Notification.permission);
    }

    const pushCapable =
      'serviceWorker' in navigator &&
      'PushManager' in window &&
      'Notification' in window &&
      (!isIos || isStandalone);

    this.isPushSupported.set(pushCapable);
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

  /**
   * Smart visibility-aware polling (every 45s ONLY while tab is visible & authenticated).
   * Pauses automatically when tab is hidden to conserve serverless, rate-limit & Atlas M0 resources.
   */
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

  /**
   * Registers ServiceWorker for background Web Push & desktop/mobile notifications.
   */
  private registerServiceWorker(): void {
    if (!isPlatformBrowser(this.platformId) || !('serviceWorker' in navigator)) {
      return;
    }

    void this.getOrRegisterServiceWorker().then((reg) => {
      if (reg) {
        void this.syncExistingPushSubscription();
      }
    });
  }

  private getOrRegisterServiceWorker(): Promise<ServiceWorkerRegistration | null> {
    if (!isPlatformBrowser(this.platformId) || !('serviceWorker' in navigator)) {
      return Promise.resolve(null);
    }

    if (!this.swRegistrationPromise) {
      this.swRegistrationPromise = navigator.serviceWorker
        .register('/sw.js', { scope: '/' })
        .then((reg) => {
          this.isServiceWorkerReady.set(true);
          return reg;
        })
        .catch((err) => {
          console.warn('[Spider Math] ServiceWorker registration skipped:', err);
          this.swRegistrationPromise = null;
          return null;
        });
    }

    return this.swRegistrationPromise;
  }

  private attachAutoPushGestureListener(): void {
    if (this.hasGestureListener || !isPlatformBrowser(this.platformId)) return;
    if (!this.isPushSupported() || Notification.permission !== 'default') return;

    this.hasGestureListener = true;
    document.addEventListener('click', this.handleAutoPushUserGesture, { capture: true, passive: true });
  }

  private detachAutoPushGestureListener(): void {
    if (!this.hasGestureListener || !isPlatformBrowser(this.platformId)) return;
    this.hasGestureListener = false;
    document.removeEventListener('click', this.handleAutoPushUserGesture, { capture: true });
  }

  private isPushManuallyDisabledByUser(): boolean {
    if (!isPlatformBrowser(this.platformId)) return false;
    try {
      return localStorage.getItem(this.PUSH_USER_DISABLED_KEY) === 'true';
    } catch {
      return false;
    }
  }

  private setPushManuallyDisabledByUser(disabled: boolean): void {
    if (!isPlatformBrowser(this.platformId)) return;
    try {
      if (disabled) {
        localStorage.setItem(this.PUSH_USER_DISABLED_KEY, 'true');
      } else {
        localStorage.removeItem(this.PUSH_USER_DISABLED_KEY);
      }
    } catch {
      // Ignore storage errors
    }
  }

  private hasAutoPromptedThisSession(): boolean {
    if (!isPlatformBrowser(this.platformId)) return false;
    try {
      return sessionStorage.getItem(this.PUSH_AUTO_PROMPTED_KEY) === '1';
    } catch {
      return false;
    }
  }

  private markAutoPromptedThisSession(): void {
    if (!isPlatformBrowser(this.platformId)) return;
    try {
      sessionStorage.setItem(this.PUSH_AUTO_PROMPTED_KEY, '1');
    } catch {
      // Ignore storage errors
    }
  }

  private handleAuthenticatedPushAutoActivation(): void {
    if (!isPlatformBrowser(this.platformId) || !this.isPushSupported()) return;

    const perm = Notification.permission;
    this.permissionStatus.set(perm);

    if (perm === 'granted') {
      void this.syncExistingPushSubscription();
      return;
    }

    // If user just clicked Login (transient userActivation is still active in Chromium),
    // automatically prompt immediately without waiting for another click.
    if (perm === 'default') {
      this.attachAutoPushGestureListener();
      const userActivation = (navigator as Navigator & { userActivation?: { isActive: boolean } }).userActivation;
      if (userActivation?.isActive) {
        void this.tryAutoActivatePush();
      }
    }
  }

  /**
   * Automatically activates Web Push notifications on login / first tap
   * without requiring the user to open the bell menu or click an Enable button.
   */
  async tryAutoActivatePush(): Promise<boolean> {
    if (!isPlatformBrowser(this.platformId)) return false;
    if (!this.authService.isAuthenticated() || !this.isPushSupported()) return false;
    if (this.isPushSubscribed() || this.isPushBusy() || this.isAutoActivating) return false;
    if (this.isPushManuallyDisabledByUser()) return false;

    const currentPerm = Notification.permission;
    this.permissionStatus.set(currentPerm);

    if (currentPerm === 'denied') {
      this.detachAutoPushGestureListener();
      return false;
    }

    if (currentPerm === 'default' && this.hasAutoPromptedThisSession()) {
      return false;
    }

    this.isAutoActivating = true;
    try {
      if (currentPerm === 'default') {
        this.markAutoPromptedThisSession();
      }
      const activated = await this.enableBackgroundPush({ sendTestPush: false, silent: true });
      if (Notification.permission !== 'default') {
        this.detachAutoPushGestureListener();
      }
      return activated;
    } finally {
      this.isAutoActivating = false;
    }
  }

  /**
   * Checks if this browser already holds a PushManager subscription and synchronizes
   * it with the currently logged-in user on the backend.
   * When Notification permission is already granted, auto-subscribes silently with zero clicks.
   */
  async syncExistingPushSubscription(): Promise<void> {
    if (!isPlatformBrowser(this.platformId) || !this.isPushSupported()) {
      this.isPushSubscribed.set(false);
      return;
    }

    try {
      const reg = await navigator.serviceWorker.getRegistration('/');
      if (!reg) {
        this.isPushSubscribed.set(false);
        return;
      }

      const perm = Notification.permission;
      this.permissionStatus.set(perm);

      if (perm !== 'granted') {
        this.isPushSubscribed.set(false);
        return;
      }

      this.detachAutoPushGestureListener();

      const existing = await reg.pushManager.getSubscription();
      if (!existing) {
        if (this.authService.isAuthenticated() && !this.isPushManuallyDisabledByUser()) {
          await this.subscribeAndRegisterWithBackend(reg, { sendTestPush: false, silent: true });
        } else {
          this.isPushSubscribed.set(false);
        }
        return;
      }

      this.isPushSubscribed.set(true);

      if (this.authService.isAuthenticated()) {
        const json = existing.toJSON();
        if (json.endpoint && json.keys?.['p256dh'] && json.keys?.['auth']) {
          await firstValueFrom(
            this.http
              .post(`${this.apiBase}/push/subscribe`, {
                endpoint: json.endpoint,
                keys: {
                  p256dh: json.keys['p256dh'],
                  auth: json.keys['auth']
                }
              })
              .pipe(catchError(() => of(null)))
          );
        }
      }
    } catch {
      // Non-fatal in headless/private modes
    }
  }

  /**
   * Enables real-time background Web Push notifications (works even when the site is closed).
   */
  async enableBackgroundPush(options: { sendTestPush?: boolean; silent?: boolean } = {}): Promise<boolean> {
    if (!isPlatformBrowser(this.platformId)) return false;

    const sendTestPush = options.sendTestPush !== false;
    const silent = options.silent === true;

    if (this.isIosNeedsHomeScreen()) {
      if (!silent) {
        this.setTemporaryFeedback('على الآيفون: اضغط مشاركة ثم "إضافة للشاشة الرئيسية" لتفعيل الإشعارات.');
      }
      return false;
    }

    if (!this.isPushSupported()) {
      if (!silent) {
        this.setTemporaryFeedback('هذا المتصفح لا يدعم إشعارات الخلفية.');
      }
      return false;
    }

    if (!silent) {
      this.isPushBusy.set(true);
      this.pushFeedbackMessage.set(null);
      this.setPushManuallyDisabledByUser(false);
    }

    try {
      // Request permission synchronously before awaiting Service Worker / HTTP
      // so Safari iOS PWA, Firefox, and Chrome preserve transient user activation.
      // Never lock the bell UI permanently if the browser displays a quiet/unresolved prompt.
      let perm: NotificationPermission;
      if (Notification.permission === 'granted') {
        perm = 'granted';
      } else {
        const permPromise = Notification.requestPermission();
        if (silent) {
          perm = await permPromise;
        } else {
          let timeoutId: ReturnType<typeof setTimeout> | null = null;
          perm = await Promise.race<NotificationPermission>([
            permPromise,
            new Promise<NotificationPermission>((resolve) => {
              timeoutId = setTimeout(() => resolve(Notification.permission), 12000);
            })
          ]);
          if (timeoutId) {
            clearTimeout(timeoutId);
          }
        }
      }
      this.permissionStatus.set(perm);

      if (perm !== 'granted') {
        this.isPushSubscribed.set(false);
        if (!silent) {
          this.setTemporaryFeedback(
            perm === 'denied'
              ? 'تم رفض إذن الإشعارات. يمكنك تفعيله من إعدادات المتصفح.'
              : 'يرجى الضغط على "سماح / Allow" في نافذة المتصفح لتفعيل الإشعارات.'
          );
        }
        return false;
      }

      this.detachAutoPushGestureListener();
      this.isPushBusy.set(true);

      const reg = await this.getOrRegisterServiceWorker();
      if (!reg) {
        if (!silent) {
          this.setTemporaryFeedback('تعذر تجهيز خدمة الإشعارات في الخلفية. أعد تحميل الصفحة.');
        }
        return false;
      }

      return await this.subscribeAndRegisterWithBackend(reg, { sendTestPush, silent });
    } catch (err) {
      console.warn('[Spider Math] Failed to enable Web Push:', err);
      if (!silent) {
        this.setTemporaryFeedback('تعذر تفعيل إشعارات الجهاز حالياً. أعد المحاولة.');
      }
      return false;
    } finally {
      this.isPushBusy.set(false);
    }
  }

  private async subscribeAndRegisterWithBackend(
    reg: ServiceWorkerRegistration,
    options: { sendTestPush: boolean; silent: boolean }
  ): Promise<boolean> {
    const keyRes = await firstValueFrom(
      this.http
        .get<{ success: boolean; data: { publicKey: string | null; isConfigured: boolean } }>(
          `${this.apiBase}/push/vapid-public-key`
        )
        .pipe(catchError(() => of(null)))
    );

    const publicKey = keyRes?.data?.publicKey;
    if (!publicKey) {
      this.isPushServerConfigured.set(false);
      if (!options.silent) {
        this.setTemporaryFeedback('مفاتيح VAPID غير مضافة بعد على السيرفر.');
      }
      return false;
    }

    this.isPushServerConfigured.set(true);

    let subscription = await reg.pushManager.getSubscription();
    if (!subscription) {
      subscription = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: this.urlBase64ToUint8Array(publicKey) as unknown as BufferSource
      });
    }

    const subJson = subscription.toJSON();
    if (!subJson.endpoint || !subJson.keys?.['p256dh'] || !subJson.keys?.['auth']) {
      if (!options.silent) {
        this.setTemporaryFeedback('تعذر قراءة اشتراك الجهاز. حاول مرة أخرى.');
      }
      return false;
    }

    await firstValueFrom(
      this.http.post(`${this.apiBase}/push/subscribe`, {
        endpoint: subJson.endpoint,
        keys: {
          p256dh: subJson.keys['p256dh'],
          auth: subJson.keys['auth']
        }
      })
    );

    this.isPushSubscribed.set(true);
    this.isPromptDismissed.set(true);
    this.setPushManuallyDisabledByUser(false);

    if (!options.silent) {
      this.setTemporaryFeedback('تم تفعيل إشعارات الجهاز بنجاح! ستصلك حتى والموقع مغلق.');
    }

    if (options.sendTestPush) {
      await firstValueFrom(
        this.http.post(`${this.apiBase}/push/test`, {}).pipe(catchError(() => of(null)))
      );
    }

    return true;
  }

  /**
   * Unsubscribes the current device from background Web Push notifications.
   */
  async disableBackgroundPush(): Promise<void> {
    if (!isPlatformBrowser(this.platformId) || !('serviceWorker' in navigator)) return;

    this.setPushManuallyDisabledByUser(true);
    this.isPushBusy.set(true);
    try {
      const reg = await navigator.serviceWorker.getRegistration('/');
      const existing = await reg?.pushManager?.getSubscription();
      if (existing) {
        if (this.authService.isAuthenticated()) {
          await firstValueFrom(
            this.http
              .post(`${this.apiBase}/push/unsubscribe`, { endpoint: existing.endpoint })
              .pipe(catchError(() => of(null)))
          );
        }
        await existing.unsubscribe();
      }
      this.isPushSubscribed.set(false);
      this.setTemporaryFeedback('تم إيقاف إشعارات الجهاز في الخلفية.');
    } catch {
      this.isPushSubscribed.set(false);
    } finally {
      this.isPushBusy.set(false);
    }
  }

  /**
   * Detaches this device's push endpoint from the current account BEFORE clearing JWT on logout,
   * ensuring the logged-out user's notifications never leak to the next user on a shared browser.
   */
  async cleanupPushOnLogout(): Promise<void> {
    if (!isPlatformBrowser(this.platformId) || !('serviceWorker' in navigator) || !this.authService.isAuthenticated()) {
      return;
    }
    try {
      const reg = await navigator.serviceWorker.getRegistration('/');
      const existing = await reg?.pushManager?.getSubscription();
      if (existing?.endpoint) {
        await firstValueFrom(
          this.http
            .post(`${this.apiBase}/push/unsubscribe`, { endpoint: existing.endpoint })
            .pipe(catchError(() => of(null)))
        );
      }
    } catch {
      // Never block logout
    }
  }

  /**
   * Sends a real backend Web Push test notification to confirm background delivery.
   */
  async sendTestPushNotification(): Promise<void> {
    if (!this.authService.isAuthenticated()) return;

    if (this.isPushSubscribed()) {
      this.isPushBusy.set(true);
      try {
        await firstValueFrom(
          this.http.post(`${this.apiBase}/push/test`, {}).pipe(catchError(() => of(null)))
        );
        this.setTemporaryFeedback('تم إرسال إشعار تجريبي إلى جهازك!');
      } finally {
        this.isPushBusy.set(false);
      }
      return;
    }

    this.sendTestNotification();
  }

  /**
   * Requests native Web Notification permission and activates background Web Push.
   */
  async requestNotificationPermission(): Promise<NotificationPermission> {
    if (!isPlatformBrowser(this.platformId) || !('Notification' in window)) {
      this.permissionStatus.set('denied');
      return 'denied';
    }

    await this.enableBackgroundPush();
    return this.permissionStatus();
  }

  private setTemporaryFeedback(message: string): void {
    this.pushFeedbackMessage.set(message);
    if (this.feedbackTimer) {
      clearTimeout(this.feedbackTimer);
    }
    this.feedbackTimer = setTimeout(() => {
      this.pushFeedbackMessage.set(null);
      this.feedbackTimer = null;
    }, 5500);
  }

  private urlBase64ToUint8Array(base64String: string): Uint8Array {
    const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
    const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
    const rawData = window.atob(base64);
    const outputArray = new Uint8Array(rawData.length);
    for (let i = 0; i < rawData.length; ++i) {
      outputArray[i] = rawData.charCodeAt(i);
    }
    return outputArray;
  }

  private resolveActionUrl(url?: string | null): string {
    if (!url) return '/';
    if (url === '/dashboard') {
      return this.authService.isSuperAdmin()
        ? '/admin'
        : (this.authService.isParent() ? '/parent' : '/student');
    }
    if (this.authService.isParent() && url.startsWith('/student')) {
      return '/parent';
    }
    return url;
  }

  /**
   * Toggles in-app live notifications (sound chime + floating toast alerts).
   * Enabled by default for all users without any permission prompt.
   */
  toggleNotificationsEnabled(): void {
    const next = !this.notificationsEnabled();
    this.notificationsEnabled.set(next);
    if (isPlatformBrowser(this.platformId)) {
      try {
        localStorage.setItem('spider_notif_enabled', next ? 'true' : 'false');
      } catch {
        // Ignore storage write errors
      }
    }
    if (!next) {
      this.dismissToast();
    }
  }

  private triggerToastAlert(notif: INotificationItem): void {
    this.activeToastNotification.set(notif);
    if (this.toastTimer) {
      clearTimeout(this.toastTimer);
    }
    this.toastTimer = setTimeout(() => {
      this.activeToastNotification.set(null);
      this.toastTimer = null;
    }, 6500);
  }

  private triggerSummaryToastAlert(batch: INotificationItem[]): void {
    const count = batch.length;
    const summaryItem: INotificationItem = {
      _id: `summary_${Date.now()}`,
      alert_category: 'BATCH_SUMMARY',
      title_ar: `لديك ${count} إشعارات جديدة`,
      title_en: `You have ${count} new notifications`,
      body_ar: `وصلتك ${count} تنبيهات جديدة في حسابك. اضغط لعرض كافة الإشعارات.`,
      body_en: `You have received ${count} new notifications. Click to view all notifications.`,
      action_url: null,
      is_read: false,
      created_at: new Date().toISOString()
    };
    this.triggerToastAlert(summaryItem);
  }

  dismissToast(): void {
    if (this.toastTimer) {
      clearTimeout(this.toastTimer);
      this.toastTimer = null;
    }
    this.activeToastNotification.set(null);
  }

  dismissPrompt(): void {
    this.isPromptDismissed.set(true);
    if (isPlatformBrowser(this.platformId)) {
      sessionStorage.setItem('spider_notif_prompt_dismissed', 'true');
    }
  }

  sendTestNotification(): void {
    void this.showRealBrowserNotification({
      title: 'Spider Math | اختبار الإشعارات الفورية',
      body: 'مبروك! نظام الإشعارات الفورية يعمل بنجاح وستصلك كل التنبيهات!',
      url: '/'
    });
  }

  async showRealBrowserNotification(opts: {
    title: string;
    body: string;
    url?: string;
    tag?: string;
    playChime?: boolean;
  }): Promise<void> {
    if (!isPlatformBrowser(this.platformId) || !('Notification' in window)) return;
    if (Notification.permission !== 'granted') return;

    if (opts.playChime !== false) {
      this.playNotificationChime();
    }

    const resolvedUrl = this.resolveActionUrl(opts.url);
    const title = opts.title || 'Spider Math Platform';
    const notifOptions: NotificationOptions = {
      body: opts.body,
      icon: '/assets/branding/spider-math-logo-v3.png?v=4',
      badge: '/assets/branding/favicon-32x32-v3.png?v=3',
      tag: opts.tag || `spider-${Date.now()}`,
      data: { url: resolvedUrl }
    };

    if ('serviceWorker' in navigator) {
      try {
        const reg = await navigator.serviceWorker.ready;
        if (reg && reg.showNotification) {
          await reg.showNotification(title, notifOptions);
          return;
        }
      } catch {
        // Fallback to Window Notification below
      }
    }

    try {
      const n = new Notification(title, notifOptions);
      n.onclick = (event) => {
        event.preventDefault();
        window.focus();
        if (opts.url) {
          this.router.navigateByUrl(resolvedUrl);
        }
        n.close();
      };
    } catch (err) {
      console.warn('[Spider Math] Native notification instantiation error:', err);
    }
  }

  playNotificationChime(): void {
    if (!isPlatformBrowser(this.platformId)) return;
    try {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const now = ctx.currentTime;

      const osc1 = ctx.createOscillator();
      const gain1 = ctx.createGain();
      osc1.type = 'sine';
      osc1.frequency.setValueAtTime(739.99, now);
      gain1.gain.setValueAtTime(0.2, now);
      gain1.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
      osc1.connect(gain1);
      gain1.connect(ctx.destination);
      osc1.start(now);
      osc1.stop(now + 0.45);

      const osc2 = ctx.createOscillator();
      const gain2 = ctx.createGain();
      osc2.type = 'sine';
      osc2.frequency.setValueAtTime(932.33, now + 0.1);
      gain2.gain.setValueAtTime(0.25, now + 0.1);
      gain2.gain.exponentialRampToValueAtTime(0.001, now + 0.7);
      osc2.connect(gain2);
      gain2.connect(ctx.destination);
      osc2.start(now + 0.1);
      osc2.stop(now + 0.7);
    } catch {
      // Audio might be muted or blocked by autoplay policy
    }
  }

  /**
   * Fetches paginated notifications for authenticated user with real-time new alert detection.
   * Preserves last known real notifications on transient network errors (zero fake fallback alerts).
   */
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

    this.http.get<{ success: boolean; data: INotificationsResponse }>(this.apiBase, { params })
      .pipe(
        map(res => res.data),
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
                this.triggerToastAlert(newlyArrived[0]);
              } else {
                this.triggerSummaryToastAlert(newlyArrived);
              }

              // If browser push is NOT subscribed, fall back to local Notification API when granted
              if (!this.isPushSubscribed() && this.permissionStatus() === 'granted') {
                for (const notif of newlyArrived) {
                  void this.showRealBrowserNotification({
                    title: notif.title_ar || notif.title_en || 'Spider Math',
                    body: notif.body_ar || notif.body_en || 'لديك تنبيه جديد في منصة سبايدر ماث',
                    url: notif.action_url || '/',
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
    const existing = this.notifications().find(n => n._id === notificationId);
    this.notifications.update(list =>
      list.map(n => n._id === notificationId ? { ...n, is_read: true } : n)
    );
    if (!existing || !existing.is_read) {
      this.unreadCount.update(count => Math.max(0, count - 1));
    }

    return this.http.patch<{ success: boolean }>(`${this.apiBase}/${notificationId}/read`, {})
      .pipe(
        map(res => res.success),
        catchError(() => of(true))
      );
  }

  markAllAsRead(): Observable<boolean> {
    this.notifications.update(list => list.map(n => ({ ...n, is_read: true })));
    this.unreadCount.set(0);

    return this.http.patch<{ success: boolean }>(`${this.apiBase}/read-all`, {})
      .pipe(
        map(res => res.success),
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
}
