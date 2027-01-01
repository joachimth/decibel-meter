// Lets the app open without a connection. Online, the newest version always wins.
const CACHE = 'dbmeter'
const ANY = { ignoreVary: true } // servers may vary on headers that do not matter here
const EXTRAS = ['manifest.json', 'icon-180.png', 'icon-192.png', 'icon-512.png']

/** Store a page together with the files it uses, then drop files from older versions. */
async function store(response) {
  const cache = await caches.open(CACHE)
  const html = await response.clone().text()
  const files = [...html.matchAll(/(?:src|href)="([^"]*\/assets\/[^"]+)"/g)].map((m) => new URL(m[1], self.location).href)
  const wanted = [...files, ...EXTRAS.map((f) => new URL(f, self.location).href)]
  await Promise.all(
    wanted.map(async (url) => {
      if (!(await cache.match(url, ANY))) await cache.add(url)
    }),
  )
  // Last, so the stored page never points at files that are not there
  await cache.put('./', response)
  const keep = new Set([...wanted, new URL('./', self.location).href])
  for (const request of await cache.keys()) if (!keep.has(request.url)) await cache.delete(request)
}

const fetchPage = () => fetch('./', { cache: 'no-cache' })

self.addEventListener('install', (event) => {
  event.waitUntil(
    fetchPage().then((response) => {
      if (!response.ok) throw new Error('No page to store')
      return store(response)
    }),
  )
  self.skipWaiting()
})

self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()))

async function openPage(event) {
  const cached = await caches.match('./', ANY)
  const fresh = fetchPage().then((response) => {
    if (!response.ok) throw new Error('Page failed')
    event.waitUntil(store(response.clone()).catch(() => {}))
    return response
  })
  if (!cached) return fresh
  // A very slow connection should not keep the app from opening
  const slow = new Promise((resolve) => setTimeout(resolve, 3000, cached))
  return Promise.race([fresh, slow]).catch(() => cached)
}

self.addEventListener('fetch', (event) => {
  const { request } = event
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return
  if (request.mode === 'navigate') event.respondWith(openPage(event))
  else event.respondWith(caches.match(request, ANY).then((hit) => hit ?? fetch(request)))
})
