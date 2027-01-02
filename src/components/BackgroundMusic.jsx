import { useState, useEffect, useMemo, useRef, useCallback } from 'react'
import { useSettings } from '../contexts/SettingsContext'
import { parseConfig, parseTracks, isMusicTime } from '../lib/music'
import { subscribeVideo, subscribeVideoSound } from '../lib/videoState'
import { createReporter } from '../lib/screenStatus'
import { openTrack, prepareTrack, forgetOtherTracks, subscribeDownloads, isPhone } from '../lib/trackCache'

const CHECK_MS = 15000   // re-check the schedule, and retry if sound was blocked
const ERROR_MS =  5000   // pause before skipping a track that won't load

export default function BackgroundMusic() {
  const settings = useSettings()
  const config = useMemo(() => parseConfig(settings.music_config), [settings.music_config])
  const tracks = useMemo(
    () => parseTracks(settings.music_tracks).filter(t => t.active !== false),
    [settings.music_tracks],
  )

  useEffect(() => {
    forgetOtherTracks(parseTracks(settings.music_tracks).map(t => t.url)).catch(() => {})
  }, [settings.music_tracks])

  // tell the admin what this screen is playing
  const status   = useRef(null)
  const reporter = useRef(null)
  const onStatus = useCallback(next => {
    status.current = next
    if (reporter.current) reporter.current.report(next)
  }, [])
  useEffect(() => {
    reporter.current = createReporter()
    if (status.current) reporter.current.report(status.current)
    return () => { reporter.current.close(); reporter.current = null }
  }, [])

  const phone = isPhone()   // someone opening the lobby page on a phone
  return (
    <MusicPlayer config={config} tracks={phone ? [] : tracks} onStatus={onStatus}
      off={phone ? 'טלפון, בלי מוזיקה' : ''} />
  )
}

// Plays the tracks one after another, forever, while the schedule allows
export function MusicPlayer({ config, tracks, onStatus, off }) {
  const [now, setNow]         = useState(() => new Date())
  const [video, setVideo]     = useState(false)
  const [current, setCurrent] = useState(null)   // id of the track being played
  const [blocked, setBlocked] = useState(false)
  const [sounding, setSounding]     = useState(false)  // music is coming out
  const [videoSound, setVideoAudio] = useState(false)
  const [attempt, setAttempt]       = useState(0)
  const [downloads, setDownloads]   = useState({ downloading: false, bytes: 0, problem: '' })
  const audioRef  = useRef(null)
  const tracksRef = useRef(tracks)
  tracksRef.current = tracks

  const play = tracks.length > 0 && !video && isMusicTime(config, now)
  const track = tracks.find(t => t.id === current) || tracks[0]
  const url = track ? track.url : null
  const playRef = useRef(play)
  playRef.current = play

  function start() {
    const audio = audioRef.current
    if (!audio || audio.pending || !playRef.current) return
    const result = audio.play()               // old browsers return nothing
    if (result && result.then) {
      result.then(
        () => setBlocked(false),
        err => { if (err && err.name === 'NotAllowedError') setBlocked(true) },
      )
    }
  }

  useEffect(() => subscribeVideo(setVideo), [])
  useEffect(() => subscribeVideoSound(setVideoAudio), [])
  useEffect(() => subscribeDownloads(setDownloads), [])

  useEffect(() => {
    const audio = new Audio()
    audioRef.current = audio
    let errorTimer = null
    let address = null      // local address of the track in memory

    function next() {
      const list = tracksRef.current
      if (!list.length) return
      const i = list.findIndex(t => t.id === audio.wanted)
      const following = list[(i + 1) % list.length]
      if (following.id !== audio.wanted) setCurrent(following.id)
      else if (audio.failed) setAttempt(n => n + 1)
      else {                // only one track: start it over
        audio.load()
        start()
      }
    }
    const onError = () => { clearTimeout(errorTimer); errorTimer = setTimeout(next, ERROR_MS) }
    const heard = () => setSounding(true)
    const silent = () => setSounding(false)
    const silentOn = ['pause', 'waiting', 'ended', 'error', 'emptied']
    audio.addEventListener('playing', heard)
    silentOn.forEach(e => audio.addEventListener(e, silent))
    audio.addEventListener('ended', next)
    audio.addEventListener('error', onError)
    audio.skip = onError
    audio.use = src => {
      if (src) audio.src = src
      else { audio.removeAttribute('src'); audio.load() }
      if (address) URL.revokeObjectURL(address)
      address = src
    }

    const tick = setInterval(() => {
      setNow(new Date())
      if (audio.paused) start()
    }, CHECK_MS)

    // Browsers may refuse sound until someone presses a key (OK on the remote)
    const unlock = () => start()
    const events = ['keydown', 'click', 'touchstart']
    events.forEach(e => window.addEventListener(e, unlock))

    return () => {
      events.forEach(e => window.removeEventListener(e, unlock))
      clearInterval(tick)
      clearTimeout(errorTimer)
      audio.removeEventListener('ended', next)
      audio.removeEventListener('playing', heard)
      silentOn.forEach(e => audio.removeEventListener(e, silent))
      audio.removeEventListener('error', onError)
      audio.pause()
      audio.use(null)
      audioRef.current = null
    }
  }, [])

  useEffect(() => {
    if (!url) return
    const audio = audioRef.current
    const id = track.id
    let cancelled = false
    setCurrent(id)           // stay on this one if the list is reordered
    audio.wanted = id
    audio.pending = true
    openTrack(url).then(src => {
      if (cancelled) { if (src) URL.revokeObjectURL(src); return }
      audio.pending = false
      audio.failed = !src
      audio.use(src)
      if (!src) { audio.skip(); return }   // could not be saved: try the others
      start()
      // save the next one already, so the change between tracks is smooth
      const list = tracksRef.current
      const following = list[(list.findIndex(t => t.id === id) + 1) % list.length]
      if (following && following.url !== url) prepareTrack(following.url)
    })
    return () => { cancelled = true }
  }, [url, attempt])

  useEffect(() => {
    audioRef.current.volume = Math.min(1, Math.max(0, config.volume / 100))
  }, [config.volume])

  useEffect(() => {
    if (play) start()
    else { audioRef.current.pause(); setBlocked(false) }
  }, [play])

  let on = false, label
  if (video) {
    on = videoSound
    label = videoSound ? 'סרטון' : 'סרטון בלי קול'
  }
  else if (!config.enabled)            label = 'מוזיקה כבויה'
  else if (off)                        label = off
  else if (!tracks.length)             label = 'אין קטעים'
  else if (!isMusicTime(config, now))  label = 'שעות שקט'
  else if (blocked)                    label = 'צריך ללחוץ OK בשלט'
  else if (config.volume <= 0)         label = 'עוצמה 0'
  else {
    on = sounding
    label = sounding ? 'מוזיקה' : downloads.downloading ? 'מוריד מוזיקה…' : 'אין קול'
  }

  const mb = Math.round(downloads.bytes / 1048576)
  const note = downloads.problem
  useEffect(() => {
    if (onStatus) onStatus({ on, label, mb, note })
  }, [on, label, mb, note])

  return null   // nothing is shown on the lobby screen
}
