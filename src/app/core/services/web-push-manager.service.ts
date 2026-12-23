import { Injectable, inject, signal, PLATFORM_ID, OnDestroy } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { catchError, firstValueFrom, of } from 'rxjs';
import { AuthService } from '../auth/auth.service';
import {
  areUint8ArraysEqual,
  detectBrowserPushCapabilities,
  markAutoPromptedThisSession,
  NOTIF_PROMPT_DISMISSED_KEY,
  readAutoPromptedThisSession,
  readPushManuallyDisabled,
  urlBase64ToUint8Array,
  writePushManuallyDisabled
} from './web-push-browser.util';

export interface IEnablePushOptions {
  readonly sendTestPush?: boolean;
  readonly silent?: boolean;
}

/**
 * Manages browser capability detection, ServiceWorker registration,
 * gesture-triggered auto-activation, and Web Push subscription lifecycle.
 */
@Injectable({
  providedIn: 'root'
})
export class WebPushManagerService implements OnDestroy {
  private readonly http = inject(HttpClient);
  private readonly authService = inject(AuthService);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly apiBase = '/api/v1/notifications';

  // Signals shared directly by NotificationsService facade
  readonly permissionStatus = signal<NotificationPermission>('default');
  readonly isSupported = signal<boolean>(false);
  readonly isPromptDismissed = signal<boolean>(true);
  readonly isServiceWorkerReady = signal<boolean>(false);
  readonly isPushSupported = signal<boolean>(false);
  readonly isPushSubscribed = signal<boolean>(false);
  readonly isPushBusy = signal<boolean>(false);
  readonly isPushServerConfigured = signal<boolean>(true);
  readonly pushFeedbackMessage = signal<string | null>(null);
  readonly isIosNeedsHomeScreen = signal<boolean>(false);

  private feedbackTimer: ReturnType<typeof setTimeout> | null = null;
  private swRegistrationPromise: Promise<ServiceWorkerRegistration | null> | null = null;
  private isAutoActivating = false;
  private hasGestureListener = false;
  private autoActivateInvoker: (() => Promise<boolean>) | null = null;

  private readonly handleAutoPushUserGesture = (event: Event) => {
    if (!isPlatformBrowser(this.platformId) || !event.isTrusted) return;
    if (!this.authService.isAuthenticated()) return;
    if (!this.isPushSupported() || this.isPushSubscribed()) return;

    if (Notification.permission === 'default') {
      void (this.autoActivateInvoker ? this.autoActivateInvoker() : this.tryAutoActivatePush());
    } else {
      this.detachAutoPushGestureListener();
      if (Notification.permission === 'granted') {
        void this.syncExistingPushSubscription();
      }
    }
  };

  ngOnDestroy(): void {
    this.cleanupTimersAndListeners();
  }

  cleanupTimersAndListeners(): void {
    if (this.feedbackTimer) {
      clearTimeout(this.feedbackTimer);
      this.feedbackTimer = null;
    }
    this.detachAutoPushGestureListener();
  }

  registerAutoActivateInvoker(invoker: () => Promise<boolean>): void {
    this.autoActivateInvoker = invoker;
  }

  detectBrowserCapabilities(): void {
    if (!isPlatformBrowser(this.platformId)) return;
    const caps = detectBrowserPushCapabilities();
    this.isIosNeedsHomeScreen.set(caps.isIosNeedsHomeScreen);
    if (caps.isNotificationSupported) {
      this.isSupported.set(true);
      this.permissionStatus.set(caps.permission);
    }
    this.isPushSupported.set(caps.isPushSupported);
  }

  registerServiceWorker(): void {
    if (!isPlatformBrowser(this.platformId) || !('serviceWorker' in navigator)) return;
    void this.getOrRegisterServiceWorker().then((reg) => {
      if (reg) void this.syncExistingPushSubscription();
    });
  }

  getOrRegisterServiceWorker(): Promise<ServiceWorkerRegistration | null> {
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

  attachAutoPushGestureListener(): void {
    if (this.hasGestureListener || !isPlatformBrowser(this.platformId)) return;
    if (!this.isPushSupported() || Notification.permission !== 'default') return;
    this.hasGestureListener = true;
    document.addEventListener('click', this.handleAutoPushUserGesture, {
      capture: true,
      passive: true
    });
  }

  detachAutoPushGestureListener(): void {
    if (!this.hasGestureListener || !isPlatformBrowser(this.platformId)) return;
    this.hasGestureListener = false;
    document.removeEventListener('click', this.handleAutoPushUserGesture, { capture: true });
  }

  handleAuthenticatedPushAutoActivation(): void {
    if (!isPlatformBrowser(this.platformId) || !this.isPushSupported()) return;
    const perm = Notification.permission;
    this.permissionStatus.set(perm);

    if (perm === 'granted') {
      void this.syncExistingPushSubscription();
      return;
    }
    if (perm === 'default') {
      this.attachAutoPushGestureListener();
      const userActivation = (
        navigator as Navigator & { userActivation?: { isActive: boolean } }
      ).userActivation;
      if (userActivation?.isActive) {
        void (this.autoActivateInvoker ? this.autoActivateInvoker() : this.tryAutoActivatePush());
      }
    }
  }

  async tryAutoActivatePush(
    enableFn?: (opts: IEnablePushOptions) => Promise<boolean>
  ): Promise<boolean> {
    if (!isPlatformBrowser(this.platformId)) return false;
    if (!this.authService.isAuthenticated() || !this.isPushSupported()) return false;
    if (this.isPushSubscribed() || this.isPushBusy() || this.isAutoActivating) return false;
    if (readPushManuallyDisabled()) return false;

    const currentPerm = Notification.permission;
    this.permissionStatus.set(currentPerm);

    if (currentPerm === 'denied') {
      this.detachAutoPushGestureListener();
      return false;
    }
    if (currentPerm === 'default' && readAutoPromptedThisSession()) {
      return false;
    }

    this.isAutoActivating = true;
    try {
      if (currentPerm === 'default') markAutoPromptedThisSession();
      const invoke = enableFn ?? ((opts) => this.enableBackgroundPush(opts));
      const activated = await invoke({ sendTestPush: false, silent: true });
      if (Notification.permission !== 'default') {
        this.detachAutoPushGestureListener();
      }
      return activated;
    } finally {
      this.isAutoActivating = false;
    }
  }

  async syncExistingPushSubscription(): Promise<void> {
    if (!isPlatformBrowser(this.platformId) || !this.isPushSupported()) {
      this.isPushSubscribed.set(false);
      return;
    }

    try {
      const perm = Notification.permission;
      this.permissionStatus.set(perm);
      if (perm !== 'granted') {
        this.isPushSubscribed.set(false);
        return;
      }

      const reg = await this.getActiveServiceWorkerRegistration();
      if (!reg) {
        this.isPushSubscribed.set(false);
        return;
      }

      this.detachAutoPushGestureListener();
      const existing = await reg.pushManager.getSubscription();
      if (!existing) {
        if (this.authService.isAuthenticated() && !readPushManuallyDisabled()) {
          await this.subscribeAndRegisterWithBackend(reg, { sendTestPush: false, silent: true });
        } else {
          this.isPushSubscribed.set(false);
        }
        return;
      }

      if (!this.authService.isAuthenticated()) {
        this.isPushSubscribed.set(false);
        return;
      }

      // Detect stale browser subscription created under an older/rotated VAPID public key
      const serverPublicKey = await this.fetchServerVapidPublicKey();
      if (serverPublicKey && this.isSubscriptionKeyMismatched(existing, serverPublicKey)) {
        await existing.unsubscribe().catch(() => false);
        if (!readPushManuallyDisabled()) {
          await this.subscribeAndRegisterWithBackend(reg, {
            sendTestPush: false,
            silent: true,
            prefetchedPublicKey: serverPublicKey
          });
        } else {
          this.isPushSubscribed.set(false);
        }
        return;
      }

      const json = existing.toJSON();
      if (!json.endpoint || !json.keys?.['p256dh'] || !json.keys?.['auth']) {
        this.isPushSubscribed.set(false);
        return;
      }

      const syncRes = await firstValueFrom(
        this.http
          .post<{ success?: boolean }>(`${this.apiBase}/push/subscribe`, {
            endpoint: json.endpoint,
            keys: { p256dh: json.keys['p256dh'], auth: json.keys['auth'] }
          })
          .pipe(
            catchError((err: { status?: number }) =>
              of<{ success?: boolean; __conflict?: boolean; __failed?: boolean }>({
                __conflict: err?.status === 409,
                __failed: true
              })
            )
          )
      );

      if ('__conflict' in syncRes && syncRes.__conflict) {
        await existing.unsubscribe().catch(() => false);
        if (!readPushManuallyDisabled()) {
          await this.subscribeAndRegisterWithBackend(reg, {
            sendTestPush: false,
            silent: true,
            prefetchedPublicKey: serverPublicKey
          });
        } else {
          this.isPushSubscribed.set(false);
        }
        return;
      }

      if (('__failed' in syncRes && syncRes.__failed) || syncRes.success === false) {
        this.isPushSubscribed.set(false);
        return;
      }

      this.isPushSubscribed.set(true);
    } catch {
      // Non-fatal in headless/private modes
    }
  }

  async enableBackgroundPush(options: IEnablePushOptions = {}): Promise<boolean> {
    if (!isPlatformBrowser(this.platformId)) return false;

    const sendTestPush = options.sendTestPush !== false;
    const silent = options.silent === true;

    if (this.isIosNeedsHomeScreen()) {
      if (!silent) {
        this.setTemporaryFeedback(
          'على الآيفون: اضغط مشاركة ثم "إضافة للشاشة الرئيسية" لتفعيل الإشعارات.'
        );
      }
      return false;
    }

    if (!this.isPushSupported()) {
      if (!silent) this.setTemporaryFeedback('هذا المتصفح لا يدعم إشعارات الخلفية.');
      return false;
    }

    if (!silent) {
      this.isPushBusy.set(true);
      this.pushFeedbackMessage.set(null);
      writePushManuallyDisabled(false);
    }

    try {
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
          if (timeoutId) clearTimeout(timeoutId);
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

      const reg = await this.getActiveServiceWorkerRegistration();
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

  async disableBackgroundPush(): Promise<void> {
    if (!isPlatformBrowser(this.platformId) || !('serviceWorker' in navigator)) return;

    writePushManuallyDisabled(true);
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

  async cleanupPushOnLogout(): Promise<void> {
    if (
      !isPlatformBrowser(this.platformId) ||
      !('serviceWorker' in navigator) ||
      !this.authService.isAuthenticated()
    ) {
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

  async sendBackendTestPush(): Promise<void> {
    this.isPushBusy.set(true);
    try {
      const dispatchTest = () =>
        firstValueFrom(
          this.http
            .post<{ success?: boolean; data?: { attempted?: number; sent?: number; failed?: number; pruned?: number } }>(
              `${this.apiBase}/push/test`,
              {}
            )
            .pipe(catchError(() => of(null)))
        );

      let res = await dispatchTest();
      let sent = Number(res?.data?.sent ?? 0);
      let attempted = Number(res?.data?.attempted ?? 0);

      // Auto-heal once if backend had no active subscription or pruned a stale one
      if (sent === 0 && (attempted === 0 || Number(res?.data?.pruned ?? 0) > 0)) {
        await this.syncExistingPushSubscription();
        if (this.isPushSubscribed()) {
          res = await dispatchTest();
          sent = Number(res?.data?.sent ?? 0);
          attempted = Number(res?.data?.attempted ?? 0);
        }
      }

      if (sent > 0) {
        this.setTemporaryFeedback('تم إرسال إشعار تجريبي إلى جهازك بنجاح!');
      } else if (attempted === 0) {
        this.isPushSubscribed.set(false);
        this.setTemporaryFeedback('الجهاز غير مسجل لاستقبال الإشعارات بعد — اضغط تفعيل الإشعارات أولاً.');
      } else {
        this.setTemporaryFeedback('تعذر توصيل الإشعار التجريبي للجهاز. جرّب إيقاف ثم إعادة تفعيل الإشعارات.');
      }
    } finally {
      this.isPushBusy.set(false);
    }
  }

  dismissPrompt(): void {
    this.isPromptDismissed.set(true);
    if (isPlatformBrowser(this.platformId)) {
      sessionStorage.setItem(NOTIF_PROMPT_DISMISSED_KEY, 'true');
    }
  }

  private async getActiveServiceWorkerRegistration(): Promise<ServiceWorkerRegistration | null> {
    if (!isPlatformBrowser(this.platformId) || !('serviceWorker' in navigator)) {
      return null;
    }
    const reg = (await this.getOrRegisterServiceWorker()) || (await navigator.serviceWorker.getRegistration('/'));
    if (!reg) return null;
    if (reg.active) return reg;
    try {
      let timer: ReturnType<typeof setTimeout> | null = null;
      const readyReg = await Promise.race<ServiceWorkerRegistration | null>([
        navigator.serviceWorker.ready,
        new Promise<ServiceWorkerRegistration | null>((resolve) => {
          timer = setTimeout(() => resolve(reg), 4000);
        })
      ]);
      if (timer) clearTimeout(timer);
      return readyReg || reg;
    } catch {
      return reg;
    }
  }

  private async fetchServerVapidPublicKey(): Promise<string | null> {
    const keyRes = await firstValueFrom(
      this.http
        .get<{ success: boolean; data: { publicKey: string | null; isConfigured: boolean } }>(
          `${this.apiBase}/push/vapid-public-key`
        )
        .pipe(catchError(() => of(null)))
    );
    const publicKey = keyRes?.data?.publicKey ?? null;
    this.isPushServerConfigured.set(Boolean(publicKey));
    return publicKey;
  }

  private isSubscriptionKeyMismatched(
    subscription: PushSubscription,
    serverPublicKey: string
  ): boolean {
    try {
      const existingRawKey = subscription.options?.applicationServerKey;
      if (!existingRawKey) return false;
      const existingBytes = new Uint8Array(existingRawKey);
      const expectedBytes = urlBase64ToUint8Array(serverPublicKey);
      return !areUint8ArraysEqual(existingBytes, expectedBytes);
    } catch {
      return false;
    }
  }

  private async subscribeAndRegisterWithBackend(
    reg: ServiceWorkerRegistration,
    options: { sendTestPush: boolean; silent: boolean; prefetchedPublicKey?: string | null }
  ): Promise<boolean> {
    const publicKey = options.prefetchedPublicKey ?? (await this.fetchServerVapidPublicKey());
    if (!publicKey) {
      if (!options.silent) {
        this.setTemporaryFeedback('مفاتيح VAPID غير مضافة بعد على السيرفر.');
      }
      return false;
    }

    this.isPushServerConfigured.set(true);
    let subscription = await reg.pushManager.getSubscription();
    if (subscription && this.isSubscriptionKeyMismatched(subscription, publicKey)) {
      await subscription.unsubscribe().catch(() => false);
      subscription = null;
    }
    if (!subscription) {
      subscription = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(publicKey) as unknown as BufferSource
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
        keys: { p256dh: subJson.keys['p256dh'], auth: subJson.keys['auth'] }
      })
    );

    this.isPushSubscribed.set(true);
    this.isPromptDismissed.set(true);
    writePushManuallyDisabled(false);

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

  private setTemporaryFeedback(message: string): void {
    this.pushFeedbackMessage.set(message);
    if (this.feedbackTimer) clearTimeout(this.feedbackTimer);
    this.feedbackTimer = setTimeout(() => {
      this.pushFeedbackMessage.set(null);
      this.feedbackTimer = null;
    }, 5500);
  }
}
