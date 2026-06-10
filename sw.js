const CACHE = 'sound-to-logo-v4'
const ASSETS = [
  '/',
  '/style.css',
  '/frontend/script.js',
  '/manifest.webmanifest',
  '/icons/icon-192.svg',
  '/icons/icon-512.svg'
]

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(CACHE).then(function (cache) {
      return cache.addAll(ASSETS)
    })
  )
  self.skipWaiting()
})

self.addEventListener('activate', function (event) {
  event.waitUntil(self.clients.claim())
})

self.addEventListener('fetch', function (event) {
  if (event.request.method !== 'GET') return
  const url = new URL(event.request.url)
  if (url.pathname.startsWith('/generate')) return

  event.respondWith(
    fetch(event.request)
      .then(function (response) {
        return response
      })
      .catch(function () {
        return caches.match(event.request)
      })
  )
})
