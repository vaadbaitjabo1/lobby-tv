import { useState, useEffect, useLayoutEffect, useRef } from 'react'
import { useBusinesses } from '../hooks/useBusinesses'
import { useSettings } from '../contexts/SettingsContext'

export default function BusinessPromo() {
  const businesses = useBusinesses()
  const settings   = useSettings()
  const [index, setIndex]     = useState(0)
  const [visible, setVisible] = useState(true)
  const toRef = useRef(null)

  const intervalMs = (parseInt(settings.rotation_business) || 10) * 1000

  useEffect(() => {
    if (businesses.length < 2) return
    const id = setInterval(() => {
      setVisible(false)
      toRef.current = setTimeout(() => {
        setIndex(i => (i + 1) % businesses.length)
        setVisible(true)
      }, 400)
    }, intervalMs)
    return () => {
      clearInterval(id)
      if (toRef.current) { clearTimeout(toRef.current); toRef.current = null }
    }
  }, [businesses.length, intervalMs])

  const biz = businesses[index]

  return (
    <div style={{ display: 'flex', flexDirection: 'column', background: '#fff', height: '100%', overflow: 'hidden' }}>

      {/* כותרת */}
      <div style={{
        background: 'linear-gradient(135deg, #0891b2 0%, #06b6d4 100%)',
        padding: '0.5rem 1rem',
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        flexShrink: 0,
      }}>
        <span style={{ color: '#fff', fontWeight: 800, fontSize: '1.45rem' }}>
          {settings.business_promo_title || 'נפרגן לעסקים של דיירי הבניין 👏🏼'}
        </span>
        <span style={{ fontSize: '1.4rem' }}>🏪</span>
      </div>

      {/* תוכן — ריק */}
      {businesses.length === 0 && (
        <div style={{
          flex: 1, background: '#ecfdf5',
          display: 'flex', flexDirection: 'column',
          alignItems: 'center', justifyContent: 'center',
          gap: '0.5rem', padding: '1rem',
        }}>
          <span style={{ fontSize: '2.2rem' }}>🏢</span>
          <div style={{ fontWeight: 700, fontSize: '0.95rem', color: '#065f46', textAlign: 'center' }}>
            קידום עסקים מקומיים
          </div>
          <div style={{ fontSize: '0.8rem', color: '#8890a4', textAlign: 'center' }}>
            פרסום עסקי לדיירי הבניין — בקרוב
          </div>
        </div>
      )}

      {/* תוכן — עסק פעיל: טקסט למעלה, תמונה למטה */}
      {businesses.length > 0 && (
        <div style={{
          flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden',
          opacity: visible ? 1 : 0, transition: 'opacity 0.4s ease',
        }}>

          {/* טקסט — הגופן גדל עד כמה שהמקום מאפשר */}
          <FittedText biz={biz} />

          {/* תמונה — שאר הגובה, contain = תמונה מלאה ללא חיתוך */}
          <div style={{ flex: '1 1 0', overflow: 'hidden', background: '#f1f5f9', position: 'relative' }}>
            {biz.image_url ? (
              <img
                src={biz.image_url}
                alt=""
                style={{
                  position: 'absolute', top: 0, right: 0, bottom: 0, left: 0,
                  width: '100%', height: '100%',
                  objectFit: 'contain', display: 'block',
                }}
                onError={e => { e.target.style.display = 'none' }}
              />
            ) : (
              <div style={{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <span style={{ fontSize: '5rem' }}>🏢</span>
              </div>
            )}
          </div>
        </div>
      )}

      {/* פס התקדמות */}
      {businesses.length > 0 && (
        <div style={{ height: '3px', background: '#e0f2fe', flexShrink: 0, overflow: 'hidden' }}>
          <div key={index} style={{
            height: '100%', width: '100%', background: '#0891b2',
            transformOrigin: '0% 50%',
            animation: `biz-progress ${intervalMs}ms linear forwards`,
            willChange: 'transform',
          }} />
        </div>
      )}

    </div>
  )
}

// Name and phone are large but balanced; they shrink only if the box is too small
const MAX_TEXT_PX = 17   // base size: name is twice this, phone a little more
function FittedText({ biz }) {
  const boxRef = useRef(null)

  useLayoutEffect(() => {
    function fits(box, size) {
      box.style.fontSize = size + 'px'
      let height = parseFloat(getComputedStyle(box).paddingBottom) || 0
      for (const el of box.children) {
        if (el.scrollWidth > el.clientWidth + 1) return false
        const css = getComputedStyle(el)
        height += el.offsetHeight + parseFloat(css.marginTop) + parseFloat(css.marginBottom)
      }
      const name = box.children[0]
      if (name.offsetHeight > parseFloat(getComputedStyle(name).lineHeight) * 2 + 2) return false
      return height <= box.clientHeight - 12
    }
    function fit() {
      const box = boxRef.current
      if (!box) return
      let low = 8, high = MAX_TEXT_PX
      while (high - low > 0.5) {
        const mid = (low + high) / 2
        if (fits(box, mid)) low = mid
        else high = mid
      }
      box.style.fontSize = (fits(box, MAX_TEXT_PX) ? MAX_TEXT_PX : low) + 'px'
    }
    fit()
    if (document.fonts) document.fonts.ready.then(fit)
    const id = setInterval(fit, 3000)   // the box changes with the screen shape
    return () => clearInterval(id)
  }, [biz])

  const line = { flexShrink: 0 }
  return (
    <div ref={boxRef} style={{
      flex: '0 0 42%', overflow: 'hidden', direction: 'rtl',
      display: 'flex', flexDirection: 'column', justifyContent: 'center',
      padding: '0 1rem 0.6em', textAlign: 'center', borderBottom: '1px solid #e5e7eb',
    }}>
      <div style={{ ...line, fontWeight: 800, fontSize: '2em', color: '#0891b2', lineHeight: 1.2 }}>
        {biz.name}
      </div>
      <div style={{
        ...line, fontSize: '1.1em', color: '#4b5563', lineHeight: 1.4, margin: '0.75em 0 0.9em',
        display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden',
      }}>
        {biz.description}
      </div>
      <div style={line}>
        {biz.phone && (
          <span style={{
            display: 'inline-block', direction: 'ltr', whiteSpace: 'nowrap',
            fontWeight: 800, fontSize: '2.1em', lineHeight: 1.25, letterSpacing: '0.02em',
            color: '#0e7490', background: '#ecfeff', border: '1px solid #a5f3fc',
            borderRadius: '2em', padding: '0 0.7em',
          }}>
            {biz.phone}
          </span>
        )}
      </div>
    </div>
  )
}
