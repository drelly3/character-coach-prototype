/* This worker has no fetch handler and does not cache app pages. */
self.addEventListener('install', event => event.waitUntil(self.skipWaiting()));
self.addEventListener('notificationclick', event => {
  event.notification.close();
  event.waitUntil((async () => {
    const dest = new URL('./', self.registration.scope).href;
    const clients = await self.clients.matchAll({type:'window', includeUncontrolled:true});
    const tab = clients.find(client => client.url.startsWith(dest));
    if (tab) await tab.focus(); else await self.clients.openWindow(dest);
  })());
});
