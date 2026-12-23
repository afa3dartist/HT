// HT Roadmap · només notificacions (no desa ni intercepta cap pàgina)
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('push', e => {
  let n = {}; try { n = e.data.json().notification || {}; } catch (x) {}
  const b = parseInt(n.app_badge, 10);
  e.waitUntil(Promise.all([
    self.registration.showNotification(n.title || 'HT Roadmap', { body: n.body || '', data: n.navigate || './', lang: 'ca' }),
    b >= 0 && self.navigator.setAppBadge ? self.navigator.setAppBadge(b).catch(() => {}) : null]));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window' }).then(c => c.length ? c[0].focus() : self.clients.openWindow(e.notification.data || './')));
});
