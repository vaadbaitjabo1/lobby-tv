// What the gallery video is doing, for the background music (the two are never
// heard together) and for the sound indicator on screen.
function store() {
  let value = false
  const listeners = new Set()
  return {
    set(next) {
      if (next === value) return
      value = next
      listeners.forEach(fn => fn(value))
    },
    subscribe(fn) {
      listeners.add(fn)
      fn(value)
      return () => listeners.delete(fn)
    },
  }
}

const active  = store()   // a video is on screen
const audible = store()   // it is playing with sound

export const setVideoActive = active.set
export const subscribeVideo = active.subscribe
export const setVideoSound = audible.set
export const subscribeVideoSound = audible.subscribe
