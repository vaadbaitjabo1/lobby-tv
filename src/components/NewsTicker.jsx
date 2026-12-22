import { useState, useEffect, useRef } from 'react'
import { useNewsTicker } from '../hooks/useNewsTicker'

// How long each slide stays on screen
const NEWS_MS   = 4000   // each headline
const MARKET_MS = 5000   // each index / the currencies
const ANIM_MS   = 700    // push-up transition

// New slide pushes the old one up. translate3d keeps it GPU-composited on TV browsers.
const TICKER_KEYFRAMES = `
  @keyframes ticker-in {
    from { transform: translate3d(0, 100%, 0);  opacity: 0; }
    to   { transform: translate3d(0, 0, 0);     opacity: 1; }
  }
  @keyframes ticker-out {
    from { transform: translate3d(0, 0, 0);     opacity: 1; }
    to   { transform: translate3d(0, -100%, 0); opacity: 0; }
  }
`

function fmtTime(ms) {
  if (!ms) return ''
  const d = new Date(ms)
  return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0')
}

function Slide({ slide, anim }) {
  const isMarket = slide.type === 'market'
  // "HH:MM : headline" — time first, then the text
  const t = fmtTime(slide.at)
  const timePrefix = t
    ? `<span style="direction:ltr;unicode-bidi:isolate;opacity:.65;font-weight:400">${t}</span><span style="opacity:.65">&nbsp;:&nbsp;&nbsp;</span>`
    : ''
  const animation = anim
    ? `${anim === 'in' ? 'ticker-in' : 'ticker-out'} ${ANIM_MS}ms cubic-bezier(0.16, 1, 0.3, 1) both`
    : 'none'

  return (
    <div style={{
      position: 'absolute',
      top: 0, right: 0, bottom: 0, left: 0,
      display: 'flex',
      alignItems: 'center',
      justifyContent: isMarket ? 'center' : 'flex-start',
      padding: isMarket ? '0 0.6rem' : '0 1.6rem',
      color: 'var(--color-primary)',
      fontSize: '1.45rem',
      fontWeight: isMarket ? 600 : 500,
      lineHeight: 1.25,
      willChange: 'transform, opacity',
      backfaceVisibility: 'hidden',
      animation,
      WebkitAnimation: animation,
    }}>
      <div
        dangerouslySetInnerHTML={{ __html: timePrefix + slide.html }}
        style={isMarket ? { whiteSpace: 'nowrap' } : {
          display: '-webkit-box',
          WebkitLineClamp: 2,
          WebkitBoxOrient: 'vertical',
          overflow: 'hidden',
        }}
      />
    </div>
  )
}

// Shows one slide at a time, pushing the previous one up
function Rotator({ slides, hold, placeholder }) {
  const slidesRef = useRef(slides)
  slidesRef.current = slides
  const idxRef = useRef(0)

  // cur = slide on screen, prev = slide currently being pushed out, k = tick counter
  const [view, setView] = useState({ cur: null, prev: null, k: 0 })

  // Show the first slide as soon as data exists
  useEffect(() => {
    if (!view.cur && slides.length) {
      idxRef.current = 0
      setView({ cur: slides[0], prev: null, k: 0 })
    }
  }, [slides.length, view.cur])

  // Advance to the next slide after the current one has had its time
  useEffect(() => {
    if (!view.cur) return
    const id = setTimeout(() => {
      const list = slidesRef.current
      if (!list.length) return
      idxRef.current = (idxRef.current + 1) % list.length
      const next = list[idxRef.current]
      setView(v => ({ cur: next, prev: list.length > 1 ? v.cur : null, k: v.k + 1 }))
    }, hold)
    return () => clearTimeout(id)
  }, [view.k, view.cur, hold])

  // Drop the old slide once it has finished leaving
  useEffect(() => {
    if (!view.prev) return
    const id = setTimeout(() => setView(v => ({ ...v, prev: null })), ANIM_MS + 100)
    return () => clearTimeout(id)
  }, [view.k, view.prev])

  if (!view.cur) return <Slide slide={{ type: 'news', html: placeholder }} anim={null} />

  return (
    <>
      {view.prev && <Slide key={`s${view.k - 1}`} slide={view.prev} anim="out" />}
      <Slide key={`s${view.k}`} slide={view.cur} anim={view.prev ? 'in' : null} />
    </>
  )
}

// Two light cards, each with its label on the right (RTL)
const cardStyle = {
  display: 'flex',
  height: '100%',
  overflow: 'hidden',
  background: '#eaf2ff',
  border: '2px solid var(--color-border)',
  borderRadius: '0.9rem',
  boxShadow: '0 3px 12px rgba(13,45,107,0.12)',
}

const labelStyle = {
  flexShrink: 0,
  background: 'var(--color-accent)',
  color: '#ffffff',
  fontWeight: 900,
  fontSize: '1.4rem',
  padding: '0 1.4rem',
  display: 'flex',
  alignItems: 'center',
  letterSpacing: '0.05em',
  zIndex: 1,
}

const areaStyle = { overflow: 'hidden', position: 'relative' }

export default function NewsTicker() {
  const { news, market } = useNewsTicker()

  return (
    <footer style={{
      height: '4.2rem',
      margin: '0.65rem 0.8rem',
      display: 'flex',
      flexShrink: 0,
    }}>
      <style>{TICKER_KEYFRAMES}</style>

      <div style={{ ...cardStyle, flex: '1 1 0', minWidth: 0 }}>
        <div style={labelStyle}>חדשות</div>
        <div style={{ ...areaStyle, flex: '1 1 0', minWidth: 0 }}>
          <Rotator slides={news} hold={NEWS_MS} placeholder="טוען חדשות…" />
        </div>
      </div>

      <div style={{ ...cardStyle, flexShrink: 0, marginRight: '1rem' }}>
        <div style={labelStyle}>שווקים</div>
        <div style={{ ...areaStyle, width: '23rem' }}>
          <Rotator slides={market} hold={MARKET_MS} placeholder="טוען מדדים…" />
        </div>
      </div>
    </footer>
  )
}
