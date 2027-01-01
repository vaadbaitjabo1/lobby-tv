// Lets the admin see which lobby screens are open and whether each one has sound.
// Uses Supabase Realtime presence: nothing is stored, and a screen that closes
// drops off the list by itself.
import { supabase } from './supabase'

const CHANNEL = 'screens'
const SETTLE_MS = 1500   // don't report the short gap between two tracks

// `#/tv?name=1` names a screen; otherwise guess the device from the browser
export function screenName() {
  const query = window.location.hash.split('?')[1] || ''
  const name = (new URLSearchParams(query).get('name') || '').slice(0, 30)
  if (name) return /^\d+$/.test(name) ? `מסך ${name}` : name

  const ua = navigator.userAgent
  const device =
    /Tizen/i.test(ua)        ? 'טלוויזיה Samsung' :
    /Web0S|webOS/i.test(ua)  ? 'טלוויזיה LG' :
    /TCL/i.test(ua)          ? 'טלוויזיה TCL' :
    /Haier/i.test(ua)        ? 'טלוויזיה Haier' :
    /iPhone|iPad|Mobile/i.test(ua) ? 'טלפון' :
    /Android|AFT/i.test(ua)  ? 'טלוויזיה או סטרימר (Android)' :
    /Windows|Macintosh/i.test(ua)  ? 'מחשב' : 'מסך'
  return `${device} · ${window.innerWidth}×${window.innerHeight}`
}

// Lobby screen side
export function createReporter() {
  const key = Math.random().toString(36).slice(2)
  const since = new Date().toISOString()
  let status = null, ready = false, timer = null

  const channel = supabase.channel(CHANNEL, { config: { presence: { key } } })
  const send = () => {
    if (ready && status) channel.track({ name: screenName(), since, ...status })
  }
  channel
    .on('presence', { event: 'sync' }, () => {})
    .subscribe(state => {            // also runs again after a reconnect
      ready = state === 'SUBSCRIBED'
      send()
    })

  return {
    report(next) {
      status = next
      clearTimeout(timer)
      timer = setTimeout(send, SETTLE_MS)
    },
    close() {
      clearTimeout(timer)
      supabase.removeChannel(channel)
    },
  }
}

// Admin side: calls onChange with the list of connected screens
export function watchScreens(onChange) {
  const channel = supabase.channel(CHANNEL)
  channel
    .on('presence', { event: 'sync' }, () => {
      const state = channel.presenceState()
      onChange(Object.keys(state)
        .map(key => ({ key, ...state[key][state[key].length - 1] }))
        .filter(screen => screen.label)
        .sort((a, b) => a.name.localeCompare(b.name, 'he')))
    })
    .subscribe()
  return () => { supabase.removeChannel(channel) }
}
