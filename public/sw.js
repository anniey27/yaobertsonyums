/* Light offline shell for Add to Home Screen / PWA — scoped to this app path only. */
const CACHE = 'yums-shell-v4'

self.addEventListener('install', (event) => {
  const base = self.registration.scope
  const PRECACHE = [
    base,
    `${base}index.html`,
    `${base}manifest.webmanifest`,
    `${base}favicon-v3.svg`,
    `${base}apple-touch-icon-v3.png`,
    `${base}icons/yums-192-v3.png`,
    `${base}icons/yums-512-v3.png`,
  ]
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(PRECACHE))
      .then(() => self.skipWaiting())
      .catch(() => self.skipWaiting()),
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  )
})

self.addEventListener('fetch', (event) => {
  const req = event.request
  if (req.method !== 'GET') return

  const url = new URL(req.url)
  if (url.origin !== self.location.origin) return
  // Stay inside this app’s scope (e.g. /yaobertsonyums/) — never claim the domain root
  if (!url.href.startsWith(self.registration.scope)) return

  const shell = `${self.registration.scope}index.html`

  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone()
          caches.open(CACHE).then((cache) => cache.put(shell, copy))
          return res
        })
        .catch(() => caches.match(shell)),
    )
    return
  }

  event.respondWith(
    caches.match(req).then((cached) => {
      const fetching = fetch(req)
        .then((res) => {
          if (res.ok) {
            const copy = res.clone()
            caches.open(CACHE).then((cache) => cache.put(req, copy))
          }
          return res
        })
        .catch(() => cached)
      return cached || fetching
    }),
  )
})
