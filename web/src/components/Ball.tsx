import { useId } from 'react'

const R = 48
const pt = (deg: number, r: number) => [50 + r * Math.cos((deg * Math.PI) / 180), 50 + r * Math.sin((deg * Math.PI) / 180)] as const
const f = (n: number) => n.toFixed(2)

/** Six curved pinwheel panels (yellow, white, blue, repeated) like the ball in the SSVC logo. */
const PANELS = Array.from({ length: 6 }, (_, k) => {
  const a = k * 60 - 90
  const [x1, y1] = pt(a, R)
  const [x2, y2] = pt(a + 60, R)
  const [c1x, c1y] = pt(a - 28, 26)
  const [c2x, c2y] = pt(a + 32, 26)
  return { d: `M50 50 Q${f(c1x)} ${f(c1y)} ${f(x1)} ${f(y1)} A${R} ${R} 0 0 1 ${f(x2)} ${f(y2)} Q${f(c2x)} ${f(c2y)} 50 50 Z`, fill: ['#f9c326', '#ffffff', '#1d57c8'][k % 3] }
})

export default function Ball({ className = '' }: { className?: string }) {
  const id = useId()
  return (
    <svg viewBox="0 0 100 100" className={className} aria-hidden>
      <defs>
        <radialGradient id={`s${id}`} cx="35%" cy="30%" r="80%">
          <stop offset="0" stopColor="#fff" stopOpacity=".55" />
          <stop offset=".45" stopColor="#fff" stopOpacity="0" />
          <stop offset="1" stopColor="#000" stopOpacity=".45" />
        </radialGradient>
        <clipPath id={`c${id}`}><circle cx="50" cy="50" r="48" /></clipPath>
      </defs>
      <g clipPath={`url(#c${id})`}>
        {PANELS.map((p, i) => <path key={i} d={p.d} fill={p.fill} stroke="#140607" strokeWidth="1.6" strokeLinejoin="round" />)}
        <circle cx="50" cy="50" r="48" fill={`url(#s${id})`} />
      </g>
      <circle cx="50" cy="50" r="48" fill="none" stroke="#140607" strokeWidth="2.4" />
    </svg>
  )
}
