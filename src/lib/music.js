// Background music: settings shape and schedule rules.
// Both live in the `settings` table as JSON strings (music_config, music_tracks).

export const DEFAULT_CONFIG = {
  enabled: true,
  volume: 30,
  from: '07:00',
  to: '22:00',
  shabbatQuiet: true,
  shabbatFrom: '15:00',   // Friday
  shabbatTo: '21:00',     // Saturday
}

function parse(json, fallback) {
  try {
    const value = JSON.parse(json)
    return value == null ? fallback : value
  } catch {
    return fallback
  }
}

export function parseConfig(json) {
  return { ...DEFAULT_CONFIG, ...parse(json, {}) }
}

export function parseTracks(json) {
  const list = parse(json, [])
  return Array.isArray(list) ? list.filter(t => t && t.url) : []
}

function minutes(text) {
  const [h, m] = String(text).split(':').map(Number)
  return h * 60 + (m || 0)
}

export function isMusicTime(config, now) {
  if (!config.enabled) return false
  const day  = now.getDay()
  const mins = now.getHours() * 60 + now.getMinutes()

  if (config.shabbatQuiet) {
    if (day === 5 && mins >= minutes(config.shabbatFrom)) return false
    if (day === 6 && mins <  minutes(config.shabbatTo))   return false
  }

  const from = minutes(config.from), to = minutes(config.to)
  if (from === to) return true                        // all day
  if (from < to)   return mins >= from && mins < to
  return mins >= from || mins < to                    // past midnight
}
