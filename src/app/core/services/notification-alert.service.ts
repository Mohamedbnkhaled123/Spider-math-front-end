import { Injectable, inject, signal, PLATFORM_ID, OnDestroy } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { Router } from '@angular/router';
import { INotificationItem } from './notifications.models';
import { AuthService } from '../auth/auth.service';
import { playNotificationChimeSfx } from '../utils/web-audio-sfx.util';
import { sanitizeInternalPath } from '../utils/safe-redirect.util';
import {
  buildAdminNotificationUrl,
  resolveAdminNotificationNavigation
} from '../utils/admin-notification-target.util';

export interface IBrowserNotificationOptions {
  readonly title: string;
  readonly body: string;
  readonly url?: string;
  readonly tag?: string;
  readonly category?: string;
  readonly playChime?: boolean;
}

export interface INotificationUrlMeta {
  readonly category?: string | null;
  readonly title?: string | null;
  readonly body?: string | null;
}

/**
 * Handles in-app toast queue, sound chime via shared Web Audio utility,
 * native Browser Notification dispatch, and role-safe action URL resolution.
 */
@Injectable({
  providedIn: 'root'
})
export class NotificationAlertService implements OnDestroy {
  private readonly authService = inject(AuthService);
  private readonly router = inject(Router);
  private readonly platformId = inject(PLATFORM_ID);

  readonly notificationsEnabled = signal<boolean>(true);
  readonly activeToastNotification = signal<INotificationItem | null>(null);

  private toastTimer: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    if (isPlatformBrowser(this.platformId)) {
      try {
        const savedPref = localStorage.getItem('spider_notif_enabled');
        if (savedPref === 'false') {
          this.notificationsEnabled.set(false);
        }
      } catch {
        // Ignore storage read errors
      }
    }
  }

  ngOnDestroy(): void {
    this.dismissToast();
  }

  resolveActionUrl(url?: string | null, meta?: INotificationUrlMeta): string {
    const safeUrl = sanitizeInternalPath(url, '/');
    if (safeUrl === '/dashboard') {
      return this.authService.isSuperAdmin()
        ? '/admin'
        : this.authService.isParent()
          ? '/parent'
          : '/student';
    }
    if (this.authService.isParent() && safeUrl.startsWith('/student')) {
      return '/parent';
    }
    if (this.authService.isSuperAdmin()) {
      const target = resolveAdminNotificationNavigation({
        alertCategory: meta?.category,
        actionUrl: safeUrl,
        titleAr: meta?.title,
        bodyAr: meta?.body
      });
      if (target) {
        return buildAdminNotificationUrl(target, true);
      }
      if (safeUrl.startsWith('/admin/')) {
        return '/admin';
      }
    }
    return safeUrl;
  }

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

  triggerToastAlert(notif: INotificationItem): void {
    this.activeToastNotification.set(notif);
    if (this.toastTimer) {
      clearTimeout(this.toastTimer);
    }
    this.toastTimer = setTimeout(() => {
      this.activeToastNotification.set(null);
      this.toastTimer = null;
    }, 6500);
  }

  triggerSummaryToastAlert(batch: INotificationItem[]): void {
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

  playNotificationChime(): void {
    if (!isPlatformBrowser(this.platformId)) return;
    playNotificationChimeSfx();
  }

  sendTestNotification(): void {
    void this.showRealBrowserNotification({
      title: 'Spider Math | اختبار الإشعارات الفورية',
      body: 'مبروك! نظام الإشعارات الفورية يعمل بنجاح وستصلك كل التنبيهات!',
      url: '/'
    });
  }

  async showRealBrowserNotification(opts: IBrowserNotificationOptions): Promise<void> {
    if (!isPlatformBrowser(this.platformId) || !('Notification' in window)) return;
    if (Notification.permission !== 'granted') return;

    if (opts.playChime !== false) {
      this.playNotificationChime();
    }

    const resolvedUrl = this.resolveActionUrl(opts.url, {
      category: opts.category,
      title: opts.title,
      body: opts.body
    });
    const title = opts.title || 'Spider Math Platform';
    const notifOptions: NotificationOptions = {
      body: opts.body,
      icon: '/assets/branding/spider-math-logo-v3.png?v=4',
      badge: '/assets/branding/favicon-32x32-v3.png?v=3',
      tag: opts.tag || `spider-${Date.now()}`,
      data: {
        url: resolvedUrl,
        category: opts.category || null,
        title,
        body: opts.body || ''
      }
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
}
