import { memo, useMemo, useRef, useState, type PointerEvent } from 'react'
import type { HistorySample } from '../types'
import type { AlarmEvent } from '../lib/alarm'
import type { Marker, Range } from '../lib/analysis'
import { toSeries } from '../lib/series'
import { fmt, locale, t } from '../lib/i18n'

const POINTS = 400
const DRAG_PX = 12 // less is a tap

interface HistoryGraphProps {
  history: HistorySample[]
  avg: number
  isListening: boolean
  minDisplay: number
  maxDisplay: number
  alarmEvents?: AlarmEvent[]
  markers?: Marker[]
  selection: Range | null
  onSelect: (range: Range | null) => void
}

/** Drag sideways to select a stretch, tap to read one moment. */
export const HistoryGraph = memo(function HistoryGraph({
  history,
  avg,
  isListening,
  minDisplay,
  maxDisplay,
  alarmEvents = [],
  markers = [],
  selection,
  onSelect,
}: HistoryGraphProps) {
  const [hoverX, setHoverX] = useState<number | null>(null) // 0..1
  const drag = useRef<{ x: number; t: number; moved: boolean } | null>(null)

  const tStart = history[0]?.t ?? 0
  const tEnd = history[history.length - 1]?.t ?? 0
  const span = Math.max(1, tEnd - tStart)
  const x = (ms: number) => Math.max(0, Math.min(100, ((ms - tStart) / span) * 100))
  const y = (db: number) =>
    100 - ((Math.max(minDisplay, Math.min(maxDisplay, db)) - minDisplay) / (maxDisplay - minDisplay)) * 100

  const { points, line, band } = useMemo(() => {
    const series = toSeries(history, POINTS)
    const at = (p: { t: number }, db: number) => `${x(p.t).toFixed(2)} ${y(db).toFixed(2)}`
    return {
      points: series.flat(),
      line: series.map((s) => `M${s.map((p) => at(p, p.db)).join('L')}`).join(''),
      // From the average up to the highest level, so short loud sounds stay visible
      band: series
        .map((s) => `M${s.map((p) => at(p, p.max)).join('L')}L${[...s].reverse().map((p) => at(p, p.db)).join('L')}Z`)
        .join(''),
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [history, minDisplay, maxDisplay])

  const clock = (ms: number) =>
    new Date(ms).toLocaleTimeString(locale(), {
      hour: '2-digit',
      minute: '2-digit',
      second: span < 3_600_000 ? '2-digit' : undefined,
    })

  const hoverT = hoverX === null ? null : tStart + hoverX * span
  const hover =
    hoverT === null || points.length === 0
      ? null
      : points.reduce((a, b) => (Math.abs(b.t - hoverT) < Math.abs(a.t - hoverT) ? b : a))

  const locate = (e: PointerEvent<HTMLDivElement>) => {
    const box = e.currentTarget.getBoundingClientRect()
    return Math.max(0, Math.min(1, (e.clientX - box.left) / box.width))
  }
  const onDown = (e: PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture?.(e.pointerId)
    drag.current = { x: e.clientX, t: tStart + locate(e) * span, moved: false }
    setHoverX(locate(e))
  }
  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current
    if (d && (d.moved || Math.abs(e.clientX - d.x) > DRAG_PX)) {
      d.moved = true
      const at = tStart + locate(e) * span
      setHoverX(null)
      onSelect({ from: Math.min(d.t, at), to: Math.max(d.t, at) })
    } else {
      setHoverX(locate(e))
    }
  }
  const onUp = () => {
    if (drag.current && !drag.current.moved && selection) onSelect(null)
    drag.current = null
  }

  if (history.length < 2) {
    return (
      <div className="flex items-center justify-center h-full text-slate-400 text-sm">
        {isListening ? t('Collecting data…') : t('Press START to see the level over time')}
      </div>
    )
  }

  return (
    <div className="flex flex-col w-full h-full">
      <div className="h-5 ml-9 text-[11px] font-mono tabular text-slate-300 text-right whitespace-nowrap">
        {hover
          ? `${clock(hover.t)} · ${fmt(hover.db)} dB · ${t('max {db}', { db: fmt(hover.max) })}`
          : selection
            ? ''
            : t('Tap to read, drag to select')}
      </div>
      <div className="flex flex-1 min-h-0">
        <div className="flex flex-col justify-between w-9 text-[11px] text-slate-400 font-mono text-right pr-1">
          {[1, 0.75, 0.5, 0.25, 0].map((part) => (
            <span key={part}>{Math.round(minDisplay + (maxDisplay - minDisplay) * part)}</span>
          ))}
        </div>
        <div
          data-level-graph
          className="relative flex-1 border-l border-slate-800 bg-black/20"
          style={{ touchAction: 'pan-y' }}
          onPointerDown={onDown}
          onPointerMove={onMove}
          onPointerUp={onUp}
          onPointerCancel={() => (drag.current = null)}
          onPointerLeave={() => setHoverX(null)}
        >
          <svg
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            className="absolute inset-0 w-full h-full"
            role="img"
            aria-label={t('Level over time')}
          >
            {alarmEvents
              .filter((e) => e.end >= tStart && e.start <= tEnd)
              .map((e) => (
                <rect key={e.start} data-alarm-band x={x(e.start)} y="0" width={Math.max(0.5, x(e.end) - x(e.start))} height="100" fill="#ef4444" opacity="0.25" />
              ))}
            {[25, 50, 75].map((v) => (
              <line key={v} x1="0" y1={v} x2="100" y2={v} stroke="#1e2530" vectorEffect="non-scaling-stroke" />
            ))}
            <path d={band} fill="#00e5ff" opacity="0.2" />
            <path d={line} fill="none" stroke="#00e5ff" strokeWidth="1.5" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
            {avg > -Infinity && (
              <line x1="0" y1={y(avg)} x2="100" y2={y(avg)} stroke="#e2e8f0" strokeDasharray="4 4" opacity="0.6" vectorEffect="non-scaling-stroke" />
            )}
            {selection && selection.to >= tStart && selection.from <= tEnd && (
              <rect data-selection x={x(selection.from)} y="0" width={Math.max(0.5, x(selection.to) - x(selection.from))} height="100" fill="#e2e8f0" opacity="0.18" />
            )}
            {markers
              .filter((m) => m.t >= tStart && m.t <= tEnd)
              .map((m) => (
                <line key={m.t} data-marker x1={x(m.t)} x2={x(m.t)} y1="0" y2="100" stroke="#f59e0b" strokeWidth="2" vectorEffect="non-scaling-stroke" />
              ))}
            {hover && (
              <line x1={x(hover.t)} x2={x(hover.t)} y1="0" y2="100" stroke="#94a3b8" vectorEffect="non-scaling-stroke" />
            )}
          </svg>
        </div>
      </div>
      <div className="flex items-center justify-between ml-9 h-5 text-[11px] text-slate-400 font-mono">
        <span>{clock(tStart)}</span>
        <span>{clock(tEnd)}</span>
      </div>
    </div>
  )
})
