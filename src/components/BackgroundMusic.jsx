import { useState, useEffect, useMemo, useRef, useCallback } from 'react'
import { useSettings } from '../contexts/SettingsContext'
import { parseConfig, parseTracks, isMusicTime } from '../lib/music'
import { subscribeVideo, subscribeVideoSound } from '../lib/videoState'
import { createReporter } from '../lib/screenStatus'
import { loadTrack, forgetOtherTracks } from '../lib/trackCache'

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

  return <MusicPlayer config={config} tracks={tracks} onStatus={onStatus} />
}

// Plays the tracks one after another, forever, while the schedule allows
export function MusicPlayer({ config, tracks, onStatus }) {
  const [now, setNow]         = useState(() => new Date())
  const [video, setVideo]     = useState(false)
  const [current, setCurrent] = useState(null)   // id of the track being played
  const [blocked, setBlocked] = useState(false)
  const [sounding, setSounding]     = useState(false)  // music is coming out
  const [videoSound, setVideoAudio] = useState(false)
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

  useEffect(() => {
    const audio = new Audio()
    audioRef.current = audio
    let errorTimer = null
    let playingId = null

    function next() {
      const list = tracksRef.current
      if (!list.length) return
      const i = list.findIndex(t => t.id === playingId)
      const following = list[(i + 1) % list.length]
      if (following.id === playingId) {       // only one track: start it over
        audio.load()
        start()
      } else {
        setCurrent(following.id)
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
    audio.setTrack = (id, src) => { playingId = id; audio.src = src }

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
      audioRef.current = null
    }
  }, [])

  useEffect(() => {
    if (!url) return
    const audio = audioRef.current
    const id = track.id
    let cancelled = false
    setCurrent(id)           // stay on this one if the list is reordered
    audio.pending = true
    loadTrack(url).then(src => {
      if (cancelled) return
      audio.pending = false
      audio.setTrack(id, src)
      start()
    })
    return () => { cancelled = true }
  }, [url])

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
  else if (!tracks.length)             label = 'אין קטעים'
  else if (!isMusicTime(config, now))  label = 'שעות שקט'
  else if (blocked)                    label = 'צריך ללחוץ OK בשלט'
  else if (config.volume <= 0)         label = 'עוצמה 0'
  else {
    on = sounding
    label = sounding ? 'מוזיקה' : 'אין קול'
  }

  useEffect(() => {
    if (onStatus) onStatus({ on, label })
  }, [on, label])

  return null   // nothing is shown on the lobby screen
}
