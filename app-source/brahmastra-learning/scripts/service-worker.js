const scope = self.registration.scope;
const prefix = 'brahmastra-' + scope;
const cacheName = prefix + '__BUILD_ID__';
const urls = __APP_FILES__.map((file) => new URL(file, scope).href);
const entry = new URL('index.html', scope).href;

// An installed window can still request a lazy chunk from the previous build.
// Restrict fallback to this scope's versioned caches and fingerprinted assets.
async function previousBuild() {
  const builds = (await caches.keys()).filter(key =>
    key !== cacheName && key.startsWith(prefix) && /^[a-f0-9]{14}$/.test(key.slice(prefix.length)));
  return builds.at(-1);
}

self.addEventListener('message', event => {
  if (event.data?.type !== 'CHECK_APP_ENTRY' || typeof event.data.entry !== 'string') return;
  event.source?.postMessage({type: 'APP_ENTRY_STATUS', current: urls.includes(event.data.entry)});
});

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    await (await caches.open(cacheName)).addAll(urls.map(url => new Request(url, { cache: 'reload' })));
    await self.skipWaiting();
  })());
});
self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const previous = await previousBuild();
    for (const key of await caches.keys()) {
      if (key.startsWith(prefix) && /^[a-f0-9]{14}$/.test(key.slice(prefix.length)) && key !== cacheName && key !== previous) await caches.delete(key);
    }
    await self.clients.claim();
  })());
});
self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  if (!event.request.url.startsWith(scope)) return;
  const path = new URL(event.request.url).pathname;
  if (event.request.mode === 'navigate' && (path === new URL(scope).pathname || path === new URL(entry).pathname)) {
    event.respondWith((async () => {
      try {
        const response = await fetch(event.request, { cache: 'no-cache' });
        if (response.ok) return response;
      } catch { /* Open the offline shell when the network is unavailable. */ }
      return (await (await caches.open(cacheName)).match(entry)) ?? Response.error();
    })());
  } else if (urls.includes(event.request.url)) {
    event.respondWith((async () => {
      const cache = await caches.open(cacheName);
      return (await cache.match(event.request)) || fetch(event.request);
    })());
  } else if (/^assets\/[^/?]+-[\w-]{8,}\.(?:js|css)$/.test(event.request.url.slice(scope.length))) {
    event.respondWith((async () => {
      const previous = await previousBuild();
      const cached = previous && await caches.match(event.request, { cacheName: previous });
      return cached || fetch(event.request);
    })());
  }
});
self.addEventListener('push', (event) => {
  let message = {};
  try { message = event.data?.json() || {}; } catch { /* Use the default reminder. */ }
  event.waitUntil(self.registration.showNotification(message.title || 'Time to learn', {
    body: message.body || 'Your Brahmastra practice is ready.',
    icon: new URL('icon-192.png', scope).href,
    tag: message.tag || 'brahmastra-reminder',
    data: { url: scope },
  }));
});
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const client of windows) {
      if (client.url.startsWith(scope)) {
        const home = await client.navigate(scope);
        return home?.focus();
      }
    }
    return self.clients.openWindow(scope);
  })());
});
