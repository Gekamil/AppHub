// Service Worker de AppHub para funcionamiento offline y actualizaciones automáticas (OTA)
const CACHE_NAME = 'apphub-cache-v69'
const PRECACHE_ASSETS = [
  '/',
  '/index.html',
  '/manifest.webmanifest',
  '/favicon.svg'
]

// Instalación: Precargar shell de la aplicación
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      // con la página van sus archivos, para que la copia guardada abra entera
      return cache.addAll(PRECACHE_ASSETS)
        .then(() => cache.match('/')).then((r) => r.text())
        .then((html) => cache.addAll([...new Set(html.match(/\/assets\/[^"']+/g))]))
        .catch(() => {})
    })
  )
  self.skipWaiting()
})

// Activación: Purgar cachés antiguas
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => {
      return Promise.all(
        keys.map((key) => {
          if (key !== CACHE_NAME) {
            return caches.delete(key)
          }
        })
      )
    })
  )
  self.clients.claim()
})

// Estrategia Network-First con fallback a caché
// Permite que cualquier cambio subido a Render o al servidor se reciba al instante
self.addEventListener('fetch', (event) => {
  const req = event.request
  if (req.method !== 'GET') return

  // Ignorar peticiones a APIs de sincronización en vivo o websockets
  const url = new URL(req.url)
  if (url.pathname.startsWith('/api') || url.pathname.includes('/sse') || url.protocol === 'ws:' || url.protocol === 'wss:') {
    return
  }

  // La conexión con la nube va directa: interceptarla puede retrasar o cortar los cambios de otros dispositivos
  // y lo que se abre de Google Drive ya se guarda aparte: aquí ocuparía el doble
  if (/^(firestore|identitytoolkit|securetoken|www)\.googleapis\.com$/.test(url.hostname)) return

  // Lo que nunca cambia (archivos con huella y tipografía) sale de la copia guardada: abre sin esperar a la red
  if ((url.origin === location.origin && url.pathname.startsWith('/assets/')) || /^fonts\.g/.test(url.hostname)) {
    event.respondWith(caches.match(req, { ignoreVary: true }).then((hit) => hit || fetch(req).then((res) => {
      if (res.status === 200) { const copy = res.clone(); event.waitUntil(caches.open(CACHE_NAME).then((c) => c.put(req, copy)).catch(() => {})) }
      return res
    })))
    return
  }

  const net = fetch(req)
    .then((networkResponse) => {
      if (networkResponse && networkResponse.status === 200) {
        const resClone = networkResponse.clone()
        caches.open(CACHE_NAME).then((cache) => {
          cache.put(req, resClone).catch(() => {})
        })
      }
      return networkResponse
    })
    .catch(() => {
      return caches.match(req, { ignoreVary: true }).then((cachedResponse) => {
        if (cachedResponse) return cachedResponse
        if (req.mode === 'navigate') {
          return caches.match('/')
        }
      })
    })
  // Al abrir la app, si la red tarda se usa la página guardada en vez de dejar la pantalla en blanco
  if (req.mode === 'navigate') {
    event.waitUntil(net)
    event.respondWith(Promise.race([net, new Promise((ok) => setTimeout(() => caches.match('/').then((hit) => hit && ok(hit)), 700))]))
    return
  }
  event.respondWith(net)
})

// Avisos que llegan con la app cerrada
self.addEventListener('push', (event) => {
  let d = {}
  try { d = event.data.json() } catch (e) {}
  event.waitUntil(self.registration.showNotification(d.t || 'StudentHub', { body: d.b || '', icon: '/logo.png', badge: '/logo.png', tag: d.g || undefined, silent: !d.s, requireInteraction: !!d.s }))
})
self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  event.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((l) => (l[0] ? l[0].focus() : self.clients.openWindow('/'))))
})
