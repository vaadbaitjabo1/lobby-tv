// Music tracks are downloaded once per screen, saved on the screen's disk
// (Cache Storage) and played from there. A screen that cannot save a track does
// not play it: streaming it again every round would use up the storage traffic
// quota and take the rest of the site down with it.
const STORE  = 'music'
const BUDGET = 800 * 1024 * 1024       // most a screen may download in 30 days
const PERIOD = 30 * 24 * 3600 * 1000
const RETRY  = 10 * 60 * 1000          // after a failed download
const UNSAVEABLE = 24 * 3600 * 1000    // after the disk refused a track

const pending = new Map()   // url → promise, so a track is never fetched twice at once
const listeners = new Set()
let state = { downloading: false, bytes: 0, problem: '' }

function update(change) {
  state = { ...state, ...change }
  listeners.forEach(fn => fn(state))
}

export function subscribeDownloads(fn) {
  listeners.add(fn)
  fn(state)
  return () => listeners.delete(fn)
}

// small notes that survive a reload; a screen without localStorage just skips them
function read(key) {
  try { return JSON.parse(window.localStorage.getItem(key)) } catch { return null }
}
function write(key, value) {
  try { window.localStorage.setItem(key, JSON.stringify(value)) } catch { /* full or blocked */ }
}

function spent() {
  const used = read('music-traffic')
  return used && Date.now() - used.since < PERIOD ? used : { since: Date.now(), bytes: 0 }
}

// phones that open the lobby page must not download the music
export function isPhone() {
  return /iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent)
}

async function openStore() {
  if (!window.caches) return null
  try { return await window.caches.open(STORE) } catch { return null }
}

async function download(url, store) {
  const blocked = read('music-blocked:' + url)
  if (blocked && Date.now() < blocked.until) throw new Error(blocked.reason)

  const used = spent()
  if (used.bytes >= BUDGET) throw new Error('הגיע למגבלת ההורדה החודשית')

  const block = (reason, time) => {
    write('music-blocked:' + url, { until: Date.now() + time, reason })
    return new Error(reason)
  }
  update({ downloading: true })
  try {
    let response, body
    try {
      response = await window.fetch(url)
      if (!response.ok) throw new Error('HTTP ' + response.status)
      // counted before the body arrives, so broken downloads count too
      const size = Number(response.headers.get('content-length')) || 0
      write('music-traffic', { since: used.since, bytes: used.bytes + size })
      body = await response.blob()
      if (!size) write('music-traffic', { since: used.since, bytes: used.bytes + body.size })
    } catch {
      throw block('ההורדה נכשלה', RETRY)
    }
    update({ bytes: state.bytes + body.size })
    try {
      await store.put(url, new Response(body, { headers: { 'Content-Type': 'audio/mpeg' } }))
    } catch {
      throw block('לא מצליח לשמור מוזיקה', UNSAVEABLE)
    }
  } finally {
    update({ downloading: false })
  }
}

// Makes sure the track is saved on this screen. Resolves to true or false.
export function prepareTrack(url) {
  if (!pending.has(url)) {
    const job = (async () => {
      const store = await openStore()
      if (!store) throw new Error('לא מצליח לשמור מוזיקה')
      if (!(await store.match(url))) {
        // ask the browser not to clear the saved music when it runs low on space
        if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {})
        await download(url, store)
      }
      update({ problem: '' })
      return true
    })()
      .catch(error => { update({ problem: error.message }); return false })
      .then(saved => { pending.delete(url); return saved })
    pending.set(url, job)
  }
  return pending.get(url)
}

// A local address for the audio element, or null. Revoke it when done with it.
export async function openTrack(url) {
  if (!(await prepareTrack(url))) return null
  const store = await openStore()
  const saved = store && await store.match(url)
  return saved ? URL.createObjectURL(await saved.blob()) : null
}

// Drops saved tracks that were deleted in the admin
export async function forgetOtherTracks(urls) {
  const store = await openStore()
  if (!store || !urls.length) return
  const keep = new Set(urls.map(url => new URL(url, window.location.href).href))
  const keys = await store.keys()
  await Promise.all(keys.filter(request => !keep.has(request.url)).map(request => store.delete(request)))
}
