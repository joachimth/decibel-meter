import { useState, type PointerEvent } from 'react'
import type { ReverbBand } from '../lib/reverb'
import { fmt, t } from '../lib/i18n'

const FLOOR_DB = -60
const W = 320
const H = 150
const LEFT = 30
const BOTTOM = 18
const TOP = 6
const RIGHT = 8

/** How the sound of one impulse dies out in one frequency band. */
export function DecayGraph({ band }: { band: ReverbBand }) {
  const [hoverT, setHoverT] = useState<number | null>(null)
  const points = band.decay.filter((p) => p.db >= FLOOR_DB)
  if (points.length < 2) return null

  const tMax = Math.max(points[points.length - 1].t, band.rt60 ?? 0, 0.1)
  const x = (t: number) => LEFT + (t / tMax) * (W - LEFT - RIGHT)
  const y = (db: number) => TOP + (db / FLOOR_DB) * (H - TOP - BOTTOM)
  const hover =
    hoverT === null ? null : points.reduce((a, b) => (Math.abs(b.t - hoverT) < Math.abs(a.t - hoverT) ? b : a))

  const onPointer = (e: PointerEvent<SVGSVGElement>) => {
    const box = e.currentTarget.getBoundingClientRect()
    const px = ((e.clientX - box.left) / box.width) * W
    setHoverT(((px - LEFT) / (W - LEFT - RIGHT)) * tMax)
  }

  return (
    <div>
      <div className="flex justify-between text-[11px] font-mono text-slate-400 mb-1">
        <span>{t('Decay of the latest clap')}</span>
        <span className="tabular">{hover ? t('{db} dB at {s} s', { db: fmt(hover.db, 0), s: fmt(hover.t, 2) }) : ''}</span>
      </div>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="w-full"
        style={{ touchAction: 'pan-y' }}
        role="img"
        aria-label={t('Sound level over time after the clap')}
        onPointerMove={onPointer}
        onPointerDown={onPointer}
        onPointerLeave={() => setHoverT(null)}
      >
        {[0, -20, -40, -60].map((db) => (
          <g key={db}>
            <line x1={LEFT} x2={W - RIGHT} y1={y(db)} y2={y(db)} stroke="#1e2530" />
            <text x={LEFT - 5} y={y(db) + 3} textAnchor="end" fontSize="9" fill="#94a3b8" className="font-mono">
              {db}
            </text>
          </g>
        ))}
        {[0, 0.5, 1].map((f) => (
          <text
            key={f}
            x={x(f * tMax)}
            y={H - 4}
            textAnchor={f === 0 ? 'start' : f === 1 ? 'end' : 'middle'}
            fontSize="9"
            fill="#94a3b8"
            className="font-mono"
          >
            {fmt(f * tMax, 2)} s
          </text>
        ))}
        <path
          d={points.map((p, i) => `${i === 0 ? 'M' : 'L'}${x(p.t).toFixed(1)} ${y(p.db).toFixed(1)}`).join('')}
          fill="none"
          stroke="#00e5ff"
          strokeWidth="2"
          strokeLinejoin="round"
        />
        {hover && (
          <>
            <line x1={x(hover.t)} x2={x(hover.t)} y1={TOP} y2={H - BOTTOM} stroke="#475569" />
            <circle cx={x(hover.t)} cy={y(hover.db)} r="4" fill="#00e5ff" stroke="#131820" strokeWidth="2" />
          </>
        )}
      </svg>
    </div>
  )
}
