/**
 * Pure browser capability detection, VAPID key conversion, and Web Push preference storage helpers.
 */

export const PUSH_USER_DISABLED_KEY = 'spider_push_user_disabled';
export const PUSH_AUTO_PROMPTED_KEY = 'spider_push_auto_prompted';
export const NOTIF_PROMPT_DISMISSED_KEY = 'spider_notif_prompt_dismissed';

export interface IBrowserPushCapabilities {
  readonly isIosNeedsHomeScreen: boolean;
  readonly isNotificationSupported: boolean;
  readonly permission: NotificationPermission;
  readonly isPushSupported: boolean;
}

export function detectBrowserPushCapabilities(): IBrowserPushCapabilities {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return {
      isIosNeedsHomeScreen: false,
      isNotificationSupported: false,
      permission: 'default',
      isPushSupported: false
    };
  }

  const ua = navigator.userAgent || '';
  const isIos =
    /iPad|iPhone|iPod/.test(ua) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const isStandalone =
    (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) ||
    Boolean((navigator as any).standalone);

  const isNotificationSupported = 'Notification' in window;
  const permission: NotificationPermission = isNotificationSupported
    ? Notification.permission
    : 'default';

  const isPushSupported =
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    isNotificationSupported &&
    (!isIos || isStandalone);

  return {
    isIosNeedsHomeScreen: isIos && !isStandalone,
    isNotificationSupported,
    permission,
    isPushSupported
  };
}

export function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export function areUint8ArraysEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

export function readPushManuallyDisabled(): boolean {
  if (typeof localStorage === 'undefined') return false;
  try {
    return localStorage.getItem(PUSH_USER_DISABLED_KEY) === 'true';
  } catch {
    return false;
  }
}

export function writePushManuallyDisabled(disabled: boolean): void {
  if (typeof localStorage === 'undefined') return;
  try {
    if (disabled) localStorage.setItem(PUSH_USER_DISABLED_KEY, 'true');
    else localStorage.removeItem(PUSH_USER_DISABLED_KEY);
  } catch {
    // Ignore storage errors
  }
}

export function readAutoPromptedThisSession(): boolean {
  if (typeof sessionStorage === 'undefined') return false;
  try {
    return sessionStorage.getItem(PUSH_AUTO_PROMPTED_KEY) === '1';
  } catch {
    return false;
  }
}

export function markAutoPromptedThisSession(): void {
  if (typeof sessionStorage === 'undefined') return;
  try {
    sessionStorage.setItem(PUSH_AUTO_PROMPTED_KEY, '1');
  } catch {
    // Ignore storage errors
  }
}
