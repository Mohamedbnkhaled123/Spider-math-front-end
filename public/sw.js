// Spider Math Platform — Real-Time Web Push & PWA Service Worker
const CONTROL_CHARS_RE = /[\x00-\x1f\x7f]/;

function isSafeInternalPath(rawUrl) {
  if (typeof rawUrl !== 'string') return false;
  const trimmed = rawUrl.trim();
  if (!trimmed || CONTROL_CHARS_RE.test(trimmed) || trimmed.includes('\\')) {
    return false;
  }
  if (!trimmed.startsWith('/') || trimmed.startsWith('//')) {
    return false;
  }
  try {
    const parsed = new URL(trimmed, self.location.origin);
    if (parsed.origin !== self.location.origin) return false;
    if (parsed.username || parsed.password) return false;
    if (!parsed.pathname.startsWith('/') || parsed.pathname.startsWith('//')) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

function sanitizeInternalPath(rawUrl, fallback = '/') {
  const safeFallback = isSafeInternalPath(fallback) ? fallback.trim() : '/';
  if (!isSafeInternalPath(rawUrl)) return safeFallback;
  const parsed = new URL(rawUrl.trim(), self.location.origin);
  return `${parsed.pathname}${parsed.search}${parsed.hash}`;
}

function isSameOriginClient(clientUrl) {
  if (typeof clientUrl !== 'string') return false;
  try {
    return new URL(clientUrl).origin === self.location.origin;
  } catch {
    return false;
  }
}

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const notifData = event.notification.data || {};
  const safePath = sanitizeInternalPath(notifData.url, '/');
  const resolvedUrl = new URL(safePath, self.location.origin);
  if (resolvedUrl.origin !== self.location.origin) {
    return;
  }
  const resolvedHref = resolvedUrl.href;

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if (isSameOriginClient(client.url) && 'focus' in client) {
          client.postMessage({
            type: 'NOTIFICATION_CLICK_NAVIGATE',
            url: safePath,
            category: notifData.category || null,
            title: notifData.title || event.notification.title || null,
            body: notifData.body || event.notification.body || null,
            notificationId: notifData.notificationId || null
          });
          return client.focus();
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(resolvedHref);
      }
      return undefined;
    })
  );
});

self.addEventListener('push', (event) => {
  let data = {
    title: 'منصة سبايدر ماث التعليمية',
    body: 'لديك إشعار جديد في حسابك',
    url: '/',
    icon: '/assets/branding/spider-math-logo-v3.png?v=4',
    badge: '/assets/branding/favicon-32x32-v3.png?v=3',
    tag: `spider-math-${Date.now()}`,
    category: 'GENERAL',
    notificationId: null
  };

  if (event.data) {
    try {
      const parsed = event.data.json();
      data = { ...data, ...parsed };
    } catch {
      const fallbackText = event.data.text();
      if (fallbackText) {
        data.body = fallbackText;
      }
    }
  }

  const safeNotificationUrl = sanitizeInternalPath(data.url, '/');
  const sanitizedPayload = {
    ...data,
    url: safeNotificationUrl
  };

  const options = {
    body: sanitizedPayload.body || '',
    icon: sanitizedPayload.icon || '/assets/branding/spider-math-logo-v3.png?v=4',
    badge: sanitizedPayload.badge || '/assets/branding/favicon-32x32-v3.png?v=3',
    dir: 'rtl',
    lang: 'ar',
    vibrate: [200, 100, 200],
    timestamp: Date.now(),
    tag: sanitizedPayload.tag || `spider-math-${Date.now()}`,
    renotify: true,
    data: {
      url: safeNotificationUrl,
      notificationId: sanitizedPayload.notificationId || null,
      category: sanitizedPayload.category || 'GENERAL',
      title: sanitizedPayload.title || '',
      body: sanitizedPayload.body || ''
    }
  };

  event.waitUntil(
    Promise.all([
      self.registration.showNotification(sanitizedPayload.title || 'منصة سبايدر ماث', options),
      self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
        for (const client of clientList) {
          if (isSameOriginClient(client.url)) {
            client.postMessage({
              type: 'PUSH_NOTIFICATION_RECEIVED',
              payload: sanitizedPayload
            });
          }
        }
      })
    ])
  );
});

// Automatically recover when mobile browser / FCM rotates the push endpoint token
self.addEventListener('pushsubscriptionchange', (event) => {
  event.waitUntil(
    (async () => {
      try {
        const appServerKey = event.oldSubscription?.options?.applicationServerKey;
        if (appServerKey && self.registration?.pushManager) {
          await self.registration.pushManager.subscribe({
            userVisibleOnly: true,
            applicationServerKey: appServerKey
          });
        }
      } catch {
        // Client page will re-sync on next activation if silent re-subscribe is unavailable
      }
      const clientList = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      for (const client of clientList) {
        if (isSameOriginClient(client.url)) {
          client.postMessage({ type: 'PUSH_SUBSCRIPTION_CHANGED' });
        }
      }
    })()
  );
});
