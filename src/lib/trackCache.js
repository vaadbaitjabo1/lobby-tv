// Each screen downloads a music track once and keeps it (also after a page
// reload). Without this every round of the playlist could download it again
// and use up the storage traffic quota.
const STORE = 'music'
const ready = new Map()   // url → promise of a local address for the audio element

function openStore() {
  return window.caches ? window.caches.open(STORE).catch(() => null) : Promise.resolve(null)
}

async function fetchTrack(url) {
  const store = await openStore()
  let response = store && await store.match(url).catch(() => null)
  if (!response) {
    response = await window.fetch(url)
    if (!response.ok) throw new Error('HTTP ' + response.status)
    // a full or missing disk store is fine, the copy in memory still works
    if (store) await store.put(url, response.clone()).catch(() => {})
  }
  return URL.createObjectURL(await response.blob())
}

export function loadTrack(url) {
  if (!ready.has(url)) {
    ready.set(url, fetchTrack(url).catch(() => {
      ready.delete(url)   // try again next time
      return url          // meanwhile play straight from the link
    }))
  }
  return ready.get(url)
}

// Drops stored tracks that were deleted in the admin
export async function forgetOtherTracks(urls) {
  const store = await openStore()
  if (!store || !urls.length) return
  const keep = new Set(urls.map(url => new URL(url, window.location.href).href))
  const keys = await store.keys()
  await Promise.all(keys.filter(request => !keep.has(request.url)).map(request => store.delete(request)))
}
