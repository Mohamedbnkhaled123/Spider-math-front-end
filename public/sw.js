// Spider Math Platform — Real-Time Web Push & PWA Service Worker
self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const rawUrl = event.notification.data?.url || '/';
  const resolvedHref = new URL(rawUrl, self.location.origin).href;

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if (client.url.startsWith(self.location.origin) && 'focus' in client) {
          client.postMessage({
            type: 'NOTIFICATION_CLICK_NAVIGATE',
            url: rawUrl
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

  const options = {
    body: data.body || '',
    icon: data.icon || '/assets/branding/spider-math-logo-v3.png?v=4',
    badge: data.badge || '/assets/branding/favicon-32x32-v3.png?v=3',
    dir: 'rtl',
    lang: 'ar',
    vibrate: [200, 100, 200],
    tag: data.tag || `spider-math-${Date.now()}`,
    renotify: true,
    data: {
      url: data.url || '/',
      notificationId: data.notificationId || null,
      category: data.category || 'GENERAL'
    }
  };

  event.waitUntil(
    Promise.all([
      self.registration.showNotification(data.title || 'منصة سبايدر ماث', options),
      self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
        for (const client of clientList) {
          if (client.url.startsWith(self.location.origin)) {
            client.postMessage({
              type: 'PUSH_NOTIFICATION_RECEIVED',
              payload: data
            });
          }
        }
      })
    ])
  );
});
