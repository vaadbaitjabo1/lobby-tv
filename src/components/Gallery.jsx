import { useState, useEffect, useRef, useContext } from 'react'
import { StageScale } from './ScreenStage'
import { useGallery } from '../hooks/useGallery'
import { setVideoActive, setVideoSound } from '../lib/videoState'

function getYouTubeId(url) {
  try {
    const u = new URL(url)
    if (u.hostname.includes('youtube.com')) return u.searchParams.get('v')
    if (u.hostname === 'youtu.be') return u.pathname.slice(1)
  } catch {}
  return null
}

const IMAGE_MS        =  7000
const MUTE_RETRY_MS   =  6000   // not playing yet → the browser probably blocked sound
const NO_PLAYER_MS    = 60000   // player never answered (very old browser)
const STUCK_MS        = 45000   // playback stopped advancing
const YT_ORIGIN       = 'https://www.youtube-nocookie.com'

function buildEmbedUrl(videoId, loop) {
  const params = new URLSearchParams({
    autoplay: '1',
    mute: '0',
    controls: '0',
    rel: '0',
    modestbranding: '1',
    iv_load_policy: '3',
    disablekb: '1',
    playsinline: '1',
    fs: '0',
    vq: 'hd1080',
    hd: '1',
    enablejsapi: '1',    // lets us hear when the video ends
    origin: window.location.origin,
  })
  if (loop) {
    params.set('loop', '1')
    params.set('playlist', videoId)   // required for loop to work
  }
  return `${YT_ORIGIN}/embed/${videoId}?${params}`
}

// Plays one video to its end, then calls onDone. A single gallery item just loops.
function YouTubeSlide({ videoId, loop, title, onDone }) {
  const frameRef = useRef(null)
  const onDoneRef = useRef(onDone)
  onDoneRef.current = onDone
  // YouTube picks quality from the player's own size, so size it in real screen
  // pixels and scale it back up, undoing the stage scale
  const scale = useContext(StageScale)
  const playerH = 1200 * scale

  useEffect(() => {
    const startedAt = Date.now()
    let heard = false, playing = false, triedMuted = false, done = false
    let lastTime = null, lastProgress = Date.now()
    let state = null, muted = false

    const post = msg => {
      const win = frameRef.current && frameRef.current.contentWindow
      if (win) win.postMessage(JSON.stringify(msg), YT_ORIGIN)
    }
    const command = (func, args = []) => post({ event: 'command', func, args })
    const finish = () => {
      if (done || loop) return
      done = true
      onDoneRef.current()
    }

    function onMessage(e) {
      if (!frameRef.current || e.source !== frameRef.current.contentWindow) return
      let data
      try { data = JSON.parse(e.data) } catch { return }
      if (!heard) { heard = true; command('addEventListener', ['onStateChange']) }

      const info = data.info
      const newState = data.event === 'onStateChange' ? info : info && info.playerState
      if (newState != null) state = newState
      if (info && info.muted != null) muted = info.muted
      setVideoSound(state === 1 && !muted)
      if (state === 1) playing = true
      if (info && info.currentTime != null && info.currentTime !== lastTime) {
        lastTime = info.currentTime
        lastProgress = Date.now()
      }
      if (newState === 0) finish()
    }

    window.addEventListener('message', onMessage)
    const tick = setInterval(() => {
      const elapsed = Date.now() - startedAt
      if (!heard) {
        post({ event: 'listening', id: videoId, channel: 'widget' })
        if (elapsed > NO_PLAYER_MS) finish()
        return
      }
      if (!playing && !triedMuted && elapsed > MUTE_RETRY_MS) {
        triedMuted = true
        muted = true
        command('mute')
        command('playVideo')
      }
      if (Date.now() - lastProgress > STUCK_MS) finish()
    }, 1000)

    return () => {
      window.removeEventListener('message', onMessage)
      clearInterval(tick)
      setVideoSound(false)
    }
  }, [videoId, loop])

  return (
    <iframe
      ref={frameRef}
      src={buildEmbedUrl(videoId, loop)}
      title={title || 'YouTube'}
      allow="autoplay; encrypted-media"
      allowFullScreen
      style={{
        position: 'absolute',
        top: '50%',
        left: '50%',
        height: playerH,
        width: playerH * 16 / 9,
        transform: `translate(-50%, -50%) scale(${1 / scale})`,
        border: 'none',
      }}
    />
  )
}

export default function Gallery() {
  const items = useGallery()
  const [index, setIndex] = useState(0)
  const [visible, setVisible] = useState(true)
  const toRef = useRef(null)

  // items can shrink while we're showing one of them
  const current = items.length ? index % items.length : 0
  const currentUrl = items[current] ? items[current].url : null
  const isYouTube = currentUrl ? !!getYouTubeId(currentUrl) : false

  function advance() {
    if (items.length < 2) return
    setVisible(false)
    toRef.current = setTimeout(() => {
      setIndex(i => (i + 1) % items.length)
      setVisible(true)
    }, 400)
  }

  // Images move on after a fixed time; videos call advance() when they end
  useEffect(() => {
    if (items.length < 2 || isYouTube) return
    const id = setTimeout(advance, IMAGE_MS)
    return () => clearTimeout(id)
  }, [current, items.length, isYouTube])

  useEffect(() => () => clearTimeout(toRef.current), [])

  // background music pauses while a video is on screen
  useEffect(() => {
    setVideoActive(isYouTube)
    return () => setVideoActive(false)
  }, [isYouTube])

  if (!items.length) return (
    <div style={{
      flex: 1,
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      flexDirection: 'column',
      gap: '1rem',
      background: 'linear-gradient(135deg, #dbeafe 0%, #bfdbfe 100%)',
      color: '#1e40af',
    }}>
      <span style={{ fontSize: '4rem' }}>🖼️</span>
      <span style={{ fontSize: '1rem', fontWeight: 600 }}>גלריה</span>
      <span style={{ fontSize: '0.8rem', opacity: 0.7 }}>הוסף תמונות דרך האדמין</span>
    </div>
  )

  const item = items[current]
  const ytId = getYouTubeId(item.url)

  return (
    <div style={{ flex: 1, position: 'relative', overflow: 'hidden', background: '#000' }}>
      {ytId ? (
        <div style={{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, overflow: 'hidden', opacity: visible ? 1 : 0, transition: 'opacity 0.4s ease' }}>
          <YouTubeSlide
            key={current + ':' + ytId}
            videoId={ytId}
            loop={items.length < 2}
            title={item.title}
            onDone={advance}
          />
          <div style={{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, zIndex: 1 }} />
        </div>
      ) : (
        // the whole picture is shown; a blurred copy fills whatever is left over
        <div key={current} style={{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, overflow: 'hidden', opacity: visible ? 1 : 0, transition: 'opacity 0.4s ease' }}>
          <img
            src={item.url}
            alt=""
            style={{
              position: 'absolute', top: 0, left: 0, width: '100%', height: '100%',
              objectFit: 'cover', transform: 'scale(1.15)',
              filter: 'blur(24px)', WebkitFilter: 'blur(24px)', opacity: 0.75,
            }}
          />
          <img
            src={item.url}
            alt={item.title || ''}
            style={{
              position: 'absolute', top: 0, left: 0, width: '100%', height: '100%',
              objectFit: 'contain',
            }}
          />
        </div>
      )}
      {item.title && (
        <div style={{
          position: 'absolute', bottom: 0, right: 0, left: 0,
          background: 'linear-gradient(transparent, rgba(0,0,0,0.65))',
          color: '#fff',
          padding: '2rem 1rem 0.8rem',
          fontSize: '0.95rem', fontWeight: 600,
          opacity: visible ? 1 : 0,
          transition: 'opacity 0.4s ease',
          pointerEvents: 'none',
        }}>
          {item.title}
        </div>
      )}
    </div>
  )
}
