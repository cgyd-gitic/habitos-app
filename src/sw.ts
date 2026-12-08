/// <reference lib="webworker" />
import { precacheAndRoute } from 'workbox-precaching';

declare const self: ServiceWorkerGlobalScope;
precacheAndRoute(self.__WB_MANIFEST);

self.addEventListener('install', () => self.skipWaiting());

// Maniquí 3D: se guarda al abrir Cuerpo por primera vez. Los JS llevan hash (no cambian); el binario
// se sirve desde la caché y se refresca en segundo plano.
const MANIQUI_CACHE = 'maniqui-v1';
const isManiqui = (url: URL) => url.origin === self.location.origin && (/\/maniqui\//.test(url.pathname) || /\/assets\/(Viewer3D|fit\.worker)-[^/]+\.js$/.test(url.pathname));
self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET' || !isManiqui(url)) return;
  event.respondWith((async () => {
    const cache = await caches.open(MANIQUI_CACHE);
    const hit = await cache.match(event.request);
    const refresh = fetch(event.request).then(r => { if (r.ok) void cache.put(event.request, r.clone()); return r; });
    if (hit) {
      if (url.pathname.includes('/maniqui/')) event.waitUntil(refresh.catch(() => undefined));
      return hit;
    }
    return refresh;
  })());
});
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

interface PushPayload { title: string; body: string; kind: string; data?: { silent?: boolean; surgery?: boolean; snoozeToken?: string } }

self.addEventListener('push', (event) => {
  const p = (event.data?.json() ?? { title: 'Hábitos', body: '', kind: 'otro' }) as PushPayload;
  const surgery = Boolean(p.data?.surgery);
  event.waitUntil(self.registration.showNotification(p.title, {
    body: p.body,
    tag: p.kind,
    silent: Boolean(p.data?.silent),
    icon: 'icons/icon-192.png',
    badge: 'icons/icon-192.png',
    data: p.data ?? {},
    // @ts-expect-error: `actions` existe en NotificationOptions de los service workers
    actions: surgery ? [{ action: 'snooze', title: 'Silenciar 4 h' }] : [],
  }));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const data = (event.notification.data ?? {}) as { snoozeToken?: string; url?: string };
  if (event.action === 'snooze' && data.snoozeToken) {
    event.waitUntil(fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/snooze`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', apikey: import.meta.env.VITE_SUPABASE_ANON_KEY },
      body: JSON.stringify({ token: data.snoozeToken }),
    }));
    return;
  }
  event.waitUntil((async () => {
    const all = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    // Solo rutas internas de la app (#/…): el aviso abre esa pantalla.
    const target = data.url?.startsWith('#/') ? self.registration.scope + data.url : null;
    if (all[0]) {
      const c = await all[0].focus();
      if (target && 'navigate' in c) await (c as WindowClient).navigate(target);
      return c;
    }
    return self.clients.openWindow(target ?? self.registration.scope);
  })());
});
