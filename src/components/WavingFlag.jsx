import { useEffect, useRef } from 'react'

// Vector Israel flag (official 220x160 proportions) that waves by redrawing its
// outlines. One continuous shape each, so no seams at any screen scale.
// The pole is on the right: x = 220 is fixed, x = 0 is the free end.

const PERIOD_MS = 2200
const FRAME_MS  = 33          // ~30 fps is smooth and light enough for TVs
const WAVES     = 1.25

const phaseAt = (x, time) => ((220 - x) / 220) * WAVES * 2 * Math.PI - (time / PERIOD_MS) * 2 * Math.PI
const lift    = (x, time) => 8 * Math.pow((220 - x) / 220, 0.8) * Math.sin(phaseAt(x, time))

// Closed outline through the corners, with every edge subdivided so it can bend
function outline(corners, time, steps) {
  let d = ''
  for (let c = 0; c < corners.length; c++) {
    const [x1, y1] = corners[c]
    const [x2, y2] = corners[(c + 1) % corners.length]
    for (let i = 0; i < steps; i++) {
      const x = x1 + ((x2 - x1) * i) / steps
      const y = y1 + ((y2 - y1) * i) / steps + lift(x, time)
      d += (d ? 'L' : 'M') + x.toFixed(1) + ' ' + y.toFixed(1)
    }
  }
  return d + 'Z'
}

const rect = (top, bottom) => [[0, top], [220, top], [220, bottom], [0, bottom]]
const SHAPES = {
  field:   [rect(0, 160), 32],
  stripe1: [rect(15, 40), 32],
  stripe2: [rect(120, 145), 32],
  tri1:    [[[110, 51], [135.11, 94.5], [84.89, 94.5]], 8],
  tri2:    [[[110, 109], [84.89, 65.5], [135.11, 65.5]], 8],
}
const STOPS = Array.from({ length: 17 }, (_, i) => i / 16)

const draw = (name, time) => outline(SHAPES[name][0], time, SHAPES[name][1])

// Folds: darker where the cloth slopes away from the light
function shadeAt(offset, time) {
  const x = offset * 220
  return 0.16 * Math.max(0, Math.cos(phaseAt(x, time))) * Math.min(1, (220 - x) / 70)
}

export default function WavingFlag() {
  const svgRef = useRef(null)

  useEffect(() => {
    const svg = svgRef.current
    const paths = svg.querySelectorAll('path[data-shape]')
    const stops = svg.querySelectorAll('stop')
    let frame, last = 0

    function tick(time) {
      frame = requestAnimationFrame(tick)
      if (time - last < FRAME_MS) return
      last = time
      for (let i = 0; i < paths.length; i++) {
        paths[i].setAttribute('d', draw(paths[i].getAttribute('data-shape'), time))
      }
      for (let i = 0; i < stops.length; i++) {
        stops[i].setAttribute('stop-opacity', shadeAt(STOPS[i], time).toFixed(3))
      }
    }

    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [])

  const shape = (name, props) => <path data-shape={name} d={draw(name, 0)} {...props} />

  return (
    <svg
      ref={svgRef}
      role="img"
      aria-label="דגל ישראל"
      width="205"
      height="159"
      viewBox="-3 -13 238 185"
      style={{ display: 'block', flexShrink: 0, direction: 'ltr' }}
    >
      <defs>
        <linearGradient id="flag-shade" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="220" y2="0">
          {STOPS.map(o => <stop key={o} offset={o} stopColor="#0b1d48" stopOpacity={shadeAt(o, 0)} />)}
        </linearGradient>
      </defs>

      {shape('field',   { fill: '#fff' })}
      {shape('stripe1', { fill: '#0038b8' })}
      {shape('stripe2', { fill: '#0038b8' })}
      {shape('tri1',    { fill: 'none', stroke: '#0038b8', strokeWidth: 5.5 })}
      {shape('tri2',    { fill: 'none', stroke: '#0038b8', strokeWidth: 5.5 })}
      {shape('field',   { fill: 'url(#flag-shade)' })}

      <rect x="220" y="-4" width="8" height="176" rx="4" fill="#c9d2e0" />
      <circle cx="224" cy="-5" r="7" fill="#e8c35a" />
    </svg>
  )
}
