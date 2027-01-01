// Tells the background music that the gallery is showing a video, so the two
// are never heard together.
let active = false
const listeners = new Set()

export function setVideoActive(value) {
  if (value === active) return
  active = value
  listeners.forEach(fn => fn(active))
}

export function subscribeVideo(fn) {
  listeners.add(fn)
  fn(active)
  return () => listeners.delete(fn)
}
