// A push arrives empty (src/push.js): ask the panel what happened and show it. A push must always show something.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

self.addEventListener('push', (event) => {
  event.waitUntil((async () => {
    let latest;
    try {
      latest = (await (await fetch('/api/data', { cache: 'no-store' })).json()).alerts[0];
    } catch {
      latest = null;
    }
    await self.registration.showNotification(latest?.title || 'Game Access', {
      body: latest?.body || 'Hay un aviso. Abrí el panel.',
      tag: latest ? `alert-${latest.id}` : 'alert',
      icon: '/icon-192.png',
    });
  })());
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil((async () => {
    const [open] = await self.clients.matchAll({ type: 'window' });
    if (open) return open.focus();
    return self.clients.openWindow('/');
  })());
});
