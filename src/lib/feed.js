import { supabase } from './supabase'

// Our Supabase Edge Function (supabase/functions/lobby-feed). Null when unavailable,
// and callers then use their own backup sources.
let request = null
export function fetchFeed() {
  // several parts of the screen ask at the same moment on load: share one request
  if (!request) {
    request = supabase.functions.invoke('lobby-feed', { method: 'GET' })
      .then(({ data, error }) => (error ? null : data))
      .catch(() => null)
      .then(data => { request = null; return data })
  }
  return request
}
