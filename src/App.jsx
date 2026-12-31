import { useEffect } from 'react'
import ClockDate from './components/ClockDate'
import Weather from './components/Weather'
import NewsTicker from './components/NewsTicker'
import WavingFlag from './components/WavingFlag'
import Gallery from './components/Gallery'
import Announcements from './components/Announcements'
import FeaturedCard from './components/FeaturedCard'
import ShabbatPanel from './components/ShabbatPanel'
import BusinessPromo from './components/BusinessPromo'
import QRBox from './components/QRBox'
import ScreenStage from './components/ScreenStage'
import BackgroundMusic from './components/BackgroundMusic'
import { useShabbat } from './contexts/ShabbatContext'
import { SettingsProvider } from './contexts/SettingsContext'
import { ShabbatProvider } from './contexts/ShabbatContext'

const CELL = {
  borderRadius: '0.8rem',
  overflow: 'hidden',
  border: '1px solid rgba(13,45,107,0.1)',
  boxShadow: '0 2px 8px rgba(13,45,107,0.07)',
  display: 'flex',
  flexDirection: 'column',
  minHeight: 0,
}

// ─── Inner component — must live inside ShabbatProvider ──────────────────────
function AppContent({ tvMode }) {
  const { show } = useShabbat()
  const hashSearch  = window.location.hash.includes('?') ? window.location.hash.split('?')[1] : ''
  const previewMode = new URLSearchParams(hashSearch).has('preview')

  return (
    <div style={{
      width: '100%',
      height: '100%',
      display: 'grid',
      gridTemplateRows: '1fr auto',
      overflow: 'hidden',
      position: 'relative',
      fontFamily: 'var(--font-body)',
      background: 'var(--color-bg)',
    }}>

      {/* ── לוח ראשי ── */}
      <div style={{
        margin: '0.8rem',
        marginBottom: 0,
        borderRadius: '1rem',
        border: '2px solid rgba(13,45,107,0.15)',
        boxShadow: '0 6px 28px rgba(0,0,0,0.16)',
        overflow: 'hidden',
        display: 'flex',
        flexDirection: 'column',
        background: 'var(--color-bg)',
        minHeight: 0,
      }}>

        {/* ── כותרת ── */}
        <div style={{
          display: 'grid',
          gridTemplateColumns: 'minmax(0,1fr) auto minmax(0,1fr)',   // keeps the flag dead centre
          alignItems: 'center',
          height: '10rem',
          padding: '0 1.8rem',
          borderBottom: '1px solid rgba(13,45,107,0.1)',
          flexShrink: 0,
          background: 'var(--color-primary)',
        }}>
          <div style={{ lineHeight: 1.25 }}>
            <div style={{
              fontSize: '2.4rem', fontWeight: 400, fontFamily: 'Fredoka, Rubik, sans-serif',
              color: 'rgba(255,255,255,0.85)',
              letterSpacing: '0.08em', textTransform: 'uppercase',
              marginBottom: '0.2rem',
            }}>
              ברוכים הבאים
            </div>
            <div style={{ fontSize: '4rem', fontWeight: 800, color: '#fff', whiteSpace: 'nowrap' }}>
              ז׳בוטינסקי 1, אזור
            </div>
          </div>
          <WavingFlag />
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end' }}>
            <ClockDate dark compact />
            <div style={{ width: '1px', height: '4.2rem', background: 'rgba(255,255,255,0.2)', flexShrink: 0, margin: '0 1.2rem' }} />
            <Weather dark compact />
          </div>
        </div>

        {/* ── 3 עמודות ── */}
        <div style={{
          flex: 1,
          display: 'grid',
          gridTemplateColumns: '1.15fr 0.9fr 0.75fr',
          gap: '0.65rem',
          padding: '0.65rem',
          overflow: 'hidden',
          minHeight: 0,
        }}>

          {/* ימין — גלריה */}
          <div style={CELL}>
            <Gallery />
          </div>

          {/* אמצע — הודעות + פיד */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem', minHeight: 0 }}>
            <div style={{ ...CELL, flexShrink: 0 }}>
              <Announcements />
            </div>
            <div style={{ ...CELL, flex: 1 }}>
              <FeaturedCard />
            </div>
          </div>

          {/* שמאל — שבת/עסקים + QR */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem', minHeight: 0 }}>
            <div style={{ ...CELL, flex: 1 }}>
              {show && !previewMode ? <ShabbatPanel /> : <BusinessPromo />}
            </div>
            <div style={{ ...CELL, flexShrink: 0, minHeight: '220px' }}>
              <QRBox />
            </div>
          </div>

        </div>
      </div>

      {/* ── פס חדשות ── */}
      <NewsTicker />

      {!previewMode && <BackgroundMusic />}
    </div>
  )
}

// ─── Root — injects global no-cursor CSS when in TV mode ─────────────────────
export default function App({ tvMode = false }) {
  useEffect(() => {
    if (!tvMode) return
    // Set directly on root elements (most reliable for TV browsers)
    document.documentElement.style.cursor = 'none'
    document.body.style.cursor = 'none'
    // Also inject a stylesheet for full coverage
    const style = document.createElement('style')
    style.id = 'tv-no-cursor'
    style.textContent = 'html, body, *, *::before, *::after { cursor: none !important; }'
    document.head.appendChild(style)
    return () => {
      document.documentElement.style.cursor = ''
      document.body.style.cursor = ''
      document.getElementById('tv-no-cursor')?.remove()
    }
  }, [tvMode])

  return (
    <SettingsProvider>
      <ShabbatProvider>
        <ScreenStage>
          <AppContent tvMode={tvMode} />
        </ScreenStage>
      </ShabbatProvider>
    </SettingsProvider>
  )
}
