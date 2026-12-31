import { useState, useEffect, useMemo, useRef } from 'react'
import { useSettings } from '../contexts/SettingsContext'
import { parseConfig, parseTracks, isMusicTime } from '../lib/music'
import { subscribeVideo } from '../lib/videoState'

const CHECK_MS = 15000   // re-check the schedule, and retry if sound was blocked
const ERROR_MS =  5000   // pause before skipping a track that won't load

export default function BackgroundMusic() {
  const settings = useSettings()
  const config = useMemo(() => parseConfig(settings.music_config), [settings.music_config])
  const tracks = useMemo(
    () => parseTracks(settings.music_tracks).filter(t => t.active !== false),
    [settings.music_tracks],
  )
  return <MusicPlayer config={config} tracks={tracks} />
}

// Plays the tracks one after another, forever, while the schedule allows
export function MusicPlayer({ config, tracks }) {
  const [now, setNow]         = useState(() => new Date())
  const [video, setVideo]     = useState(false)
  const [current, setCurrent] = useState(null)   // id of the track being played
  const [blocked, setBlocked] = useState(false)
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
    if (!audio || !playRef.current) return
    const result = audio.play()               // old browsers return nothing
    if (result && result.then) {
      result.then(
        () => setBlocked(false),
        err => { if (err && err.name === 'NotAllowedError') setBlocked(true) },
      )
    }
  }

  useEffect(() => subscribeVideo(setVideo), [])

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
      audio.removeEventListener('error', onError)
      audio.pause()
      audioRef.current = null
    }
  }, [])

  useEffect(() => {
    if (!url) return
    audioRef.current.setTrack(track.id, url)
    setCurrent(track.id)     // stay on this one if the list is reordered
  }, [url])

  useEffect(() => {
    audioRef.current.volume = Math.min(1, Math.max(0, config.volume / 100))
  }, [config.volume])

  useEffect(() => {
    if (play) start()
    else { audioRef.current.pause(); setBlocked(false) }
  }, [play, url])

  if (!blocked || !play) return null
  return (
    <div style={{
      position: 'absolute', left: '1.6rem', bottom: '6rem', zIndex: 20,
      background: 'rgba(0,0,0,0.65)', color: '#fff', direction: 'rtl',
      borderRadius: '2rem', padding: '0.4rem 1.1rem', fontSize: '1.1rem', fontWeight: 600,
    }}>
      🔇 להפעלת המוזיקה לחצו OK בשלט
    </div>
  )
}
