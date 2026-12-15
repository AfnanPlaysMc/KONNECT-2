// Konnect by Oxa Studios Service Worker for Background & PWA Push Notifications
self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SET_USER_ID' && event.data.userId) {
    const userId = String(event.data.userId);
    event.waitUntil(
      caches.open('konnect-user-cache').then((cache) => {
        return cache.put('/userId', new Response(userId));
      })
    );
  }
});

self.addEventListener('push', (event) => {
  let pushData = null;
  if (event.data) {
    try {
      pushData = event.data.json();
    } catch {
      try {
        pushData = { title: 'Konnect by Oxa Studios', body: event.data.text() };
      } catch {}
    }
  }

  const title = (pushData && pushData.title) || 'Konnect by Oxa Studios';
  const body = (pushData && pushData.body) || 'You have a new message or call update.';
  const tag = (pushData && pushData.type === 'call') ? 'konnect-call' : 'konnect-notif';

  event.waitUntil(
    self.registration.showNotification(title, {
      body,
      icon: '/favicon.svg',
      badge: '/favicon.svg',
      tag,
      renotify: true,
      requireInteraction: pushData?.type === 'call',
      data: {
        chatId: pushData?.chatId || null,
        type: pushData?.type || 'message'
      },
      vibrate: pushData?.type === 'call' ? [300, 150, 300, 150, 300] : [200, 100, 200],
      actions: [
        { action: 'open', title: 'Open Konnect' }
      ]
    })
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const chatId = event.notification?.data?.chatId;
  const targetUrl = self.location.origin + (chatId ? '/konnectmain' : '/');

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windowClients) => {
      for (let i = 0; i < windowClients.length; i++) {
        const client = windowClients[i];
        if ('focus' in client) {
          return client.focus();
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
    })
  );
});
