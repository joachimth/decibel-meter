import { useEffect, useMemo, useState } from 'react'
import type { AlarmEvent } from '../lib/alarm'
import { byHour, byPeriod, findEvents, inRange, summarize, PERIOD_LABELS, type Marker, type Range } from '../lib/analysis'
import { formatElapsed, formatLength } from '../lib/export'
import { fmt, locale, t } from '../lib/i18n'
import type { HistorySample } from '../types'
import { HistoryGraph } from './HistoryGraph'

interface LevelAnalysisProps {
  samples: HistorySample[]
  avg: number
  isListening: boolean
  minDisplay: number
  maxDisplay: number
  alarmEvents: AlarmEvent[]
  markers: Marker[]
  onMarkers: (markers: Marker[]) => void
  graphClass: string
}

const SHOWN = 5
const MIN_ZOOM_SAMPLES = 4
const BUTTON = 'min-h-[44px] px-3 rounded-lg bg-meter-surface border border-meter-border text-sm text-slate-300'
const HEADING = 'text-sm font-medium text-slate-300'

/** The level over time, with what stands out in it. */
export function LevelAnalysis({
  samples,
  avg,
  isListening,
  minDisplay,
  maxDisplay,
  alarmEvents,
  markers,
  onMarkers,
  graphClass,
}: LevelAnalysisProps) {
  const [selection, setSelection] = useState<Range | null>(null)
  const [zoom, setZoom] = useState<Range | null>(null)
  const [allEvents, setAllEvents] = useState(false)

  // A reset or new measurement: the old times mean nothing any more
  const first = samples[0]?.t
  useEffect(() => {
    if (first === undefined) {
      setSelection(null)
      setZoom(null)
    }
  }, [first])

  const shown = useMemo(() => (zoom ? inRange(samples, zoom) : samples), [samples, zoom])
  const selected = useMemo(() => (selection ? summarize(samples, selection) : null), [samples, selection])
  const events = useMemo(() => findEvents(samples), [samples])
  const periods = useMemo(() => byPeriod(samples), [samples])
  const hours = useMemo(() => byHour(samples), [samples])

  const clock = (ms: number) => new Date(ms).toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit', second: '2-digit' })
  const loudest = [...events].sort((a, b) => b.max - a.max)
  const listed = (allEvents ? loudest : loudest.slice(0, SHOWN)).sort((a, b) => a.start - b.start)
  const canZoom = selection !== null && inRange(samples, selection).length >= MIN_ZOOM_SAMPLES

  return (
    <div className="flex flex-col gap-4">
      <div>
        <div className={graphClass}>
          <HistoryGraph
            history={shown}
            avg={avg}
            isListening={isListening}
            minDisplay={minDisplay}
            maxDisplay={maxDisplay}
            alarmEvents={alarmEvents}
            markers={markers}
            selection={selection}
            onSelect={setSelection}
          />
        </div>
        {samples.length > 1 && (
        <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 mt-2 text-[11px] text-slate-400">
              <span className="flex items-center gap-1">
                <span className="w-3 h-0.5 bg-cyan-400" /> {t('Level')}
              </span>
              <span className="flex items-center gap-1">
                <span className="w-3 h-2 bg-cyan-400/30" /> {t('Up to max')}
              </span>
              <span className="flex items-center gap-1">
                <span className="w-3 border-t border-dashed border-slate-200" /> {t('Average')}
              </span>
              {alarmEvents.length > 0 && (
                <span className="flex items-center gap-1">
                  <span className="w-2 h-2 bg-red-500/40" /> {t('Alarm')}
                </span>
              )}
            </div>
        )}
        {(selection || zoom) && (
          <div className="flex flex-wrap items-center gap-2 mt-2">
            {selection && (
              <p className="flex-1 min-w-[12rem] text-sm text-slate-300 tabular" aria-live="polite">
                {clock(selection.from)}–{clock(selection.to)}
                <br />
                {selected
                  ? t('Average {avg} · max {max} · background {bg} dB', {
                      avg: fmt(selected.avg),
                      max: fmt(selected.max),
                      bg: fmt(selected.background),
                    })
                  : t('Nothing was measured here.')}
              </p>
            )}
            {canZoom && (
              <button
                className={BUTTON}
                onClick={() => {
                  setZoom(selection)
                  setSelection(null)
                }}
              >
                {t('Zoom in')}
              </button>
            )}
            {zoom && (
              <button className={BUTTON} onClick={() => setZoom(null)}>
                {t('Show all')}
              </button>
            )}
          </div>
        )}
      </div>

      {markers.length > 0 && (
        <section>
          <h3 className={HEADING}>{t('Your marks')}</h3>
          <ul>
            {markers.map((m) => (
              <li key={m.t} className="flex items-center gap-2 mt-1">
                <span className="font-mono tabular text-sm text-amber-400">{clock(m.t)}</span>
                <input
                  aria-label={t('What happened at {time}?', { time: clock(m.t) })}
                  placeholder={t('What happened?')}
                  defaultValue={m.text}
                  maxLength={80}
                  onBlur={(e) => {
                    const text = e.target.value.trim()
                    if (text !== m.text) onMarkers(markers.map((o) => (o.t === m.t ? { ...o, text } : o)))
                  }}
                  className="flex-1 min-w-0 min-h-[44px] px-3 rounded-lg bg-meter-surface border border-meter-border text-slate-200 text-base focus:border-meter-glow/40 outline-none"
                />
                <button
                  className={BUTTON}
                  aria-label={t('Remove the mark at {time}', { time: clock(m.t) })}
                  onClick={() => onMarkers(markers.filter((o) => o.t !== m.t))}
                >
                  ×
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {events.length > 0 && (
        <section data-events>
          <h3 className={HEADING}>{t('Sounds that stood out ({n})', { n: events.length })}</h3>
          <p className="text-[13px] text-slate-400">{t('At least 10 dB over the background. Tap one to see it on the graph.')}</p>
          <ul className="mt-1 divide-y divide-meter-border">
            {listed.map((e) => (
              <li key={e.start}>
                <button
                  className="flex w-full min-h-[44px] items-center justify-between gap-3 text-sm text-slate-300 tabular"
                  onClick={() => {
                    setZoom(null)
                    setSelection({ from: e.start, to: e.end })
                  }}
                >
                  <span className="font-mono">{clock(e.start)}</span>
                  <span className="text-slate-400">{formatLength(e.end - e.start)}</span>
                  <span className="font-mono">{t('max {db}', { db: fmt(e.max) })} dB</span>
                </button>
              </li>
            ))}
          </ul>
          {events.length > SHOWN && (
            <button className={`${BUTTON} mt-1`} onClick={() => setAllEvents(!allEvents)}>
              {allEvents ? t('Show the {n} loudest', { n: SHOWN }) : t('Show all')}
            </button>
          )}
        </section>
      )}

      {(periods.length > 1 || hours.length > 2) && (
        <section data-periods>
          <h3 className={HEADING}>{t('Through the day')}</h3>
          <table className="w-full text-sm text-slate-300 tabular">
            <thead>
              <tr className="text-[11px] text-slate-400">
                <th />
                <th className="py-1 text-right font-medium">{t('Measured')}</th>
                <th className="text-right font-medium">{t('Average')}</th>
                <th className="text-right font-medium">{t('Max')}</th>
                <th className="text-right font-medium">{t('Background')}</th>
              </tr>
            </thead>
            <tbody>
              {[
                ...periods.map((p) => ({ key: p.name as string, label: t(PERIOD_LABELS[p.name]), strong: true, ...p })),
                ...(hours.length > 2
                  ? hours.map((h) => ({
                      key: String(h.start),
                      label: new Date(h.start).toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit' }),
                      strong: false,
                      ...h,
                    }))
                  : []),
              ].map((r) => (
                <tr key={r.key} className={r.strong ? 'text-slate-100' : 'text-slate-400'}>
                  <td className="py-1">{r.label}</td>
                  <td className="text-right">{formatElapsed(r.seconds * 1000)}</td>
                  <td className="text-right">{fmt(r.avg)}</td>
                  <td className="text-right">{fmt(r.max)}</td>
                  <td className="text-right">{fmt(r.background)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {periods.length > 1 && (
            <p className="text-[13px] text-slate-400">{t('The same hours as the Danish noise guidelines use on weekdays.')}</p>
          )}
        </section>
      )}
    </div>
  )
}
