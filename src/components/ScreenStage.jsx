import { createContext, useEffect, useState } from 'react'

// The display is designed for 1920×1080. TV browsers report all sorts of sizes
// (e.g. 960×540 on Haier), so we lay it out at design size and scale the whole thing.
const DESIGN_W = 1920
const DESIGN_H = 1080

export const StageScale = createContext(1)

function measure() {
  const w = window.innerWidth
  const h = window.innerHeight
  const scale = Math.min(w / DESIGN_W, h / DESIGN_H)
  // width/height ≥ the design size: the extra goes to the layout, no black bars
  return { w, h, scale, width: w / scale, height: h / scale }
}

export default function ScreenStage({ children }) {
  const [size, setSize] = useState(measure)

  useEffect(() => {
    const update = () => setSize(old => {
      const next = measure()
      return next.w === old.w && next.h === old.h ? old : next
    })
    window.addEventListener('resize', update)
    // some TV browsers settle on their final size after load without a resize event
    const id = setInterval(update, 3000)
    return () => { window.removeEventListener('resize', update); clearInterval(id) }
  }, [])

  return (
    <StageScale.Provider value={size.scale}>
      <div style={{ position: 'fixed', top: 0, left: 0, width: size.w, height: size.h, overflow: 'hidden' }}>
        <div style={{
          position: 'absolute', top: 0, left: 0,
          width: size.width, height: size.height,
          transform: `scale(${size.scale})`,
          transformOrigin: '0 0',
        }}>
          {children}
        </div>
      </div>
    </StageScale.Provider>
  )
}
