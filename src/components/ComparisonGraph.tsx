import type { HistorySample } from '../types'
import { formatElapsed } from '../lib/export'
import { t } from '../lib/i18n'
import { toSeries } from '../lib/series'

interface ComparisonGraphProps {
  series: { samples: HistorySample[]; color: string }[]
  minDisplay: number
  maxDisplay: number
}

/** Several measurements on one graph, each starting at zero elapsed time. */
export function ComparisonGraph({ series, minDisplay, maxDisplay }: ComparisonGraphProps) {
  const duration = Math.max(
    1,
    ...series.map(({ samples }) => (samples.length ? samples[samples.length - 1].t - samples[0].t : 0)),
  )
  const y = (db: number) =>
    100 - ((Math.max(minDisplay, Math.min(maxDisplay, db)) - minDisplay) / (maxDisplay - minDisplay)) * 100
  const path = (samples: HistorySample[]) =>
    toSeries(samples, 400)
      .map((stretch) => `M${stretch.map((p) => `${(((p.t - samples[0].t) / duration) * 100).toFixed(2)} ${y(p.db).toFixed(2)}`).join('L')}`)
      .join('')

  return (
    <div>
      <div className="flex h-44">
        <div className="flex flex-col justify-between w-9 text-[11px] text-slate-400 font-mono text-right pr-1">
          <span>{maxDisplay}</span>
          <span>{Math.round((maxDisplay + minDisplay) / 2)}</span>
          <span>{minDisplay}</span>
        </div>
        <svg
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          className="flex-1 min-w-0 h-full border-l border-slate-800 bg-black/20"
          role="img"
          aria-label={t('Levels of the two measurements over time')}
        >
          <line x1="0" y1="50" x2="100" y2="50" stroke="#1e2530" strokeWidth="1" vectorEffect="non-scaling-stroke" />
          {series.map(({ samples, color }) => (
            <path
              key={color}
              d={path(samples)}
              fill="none"
              stroke={color}
              strokeWidth="1.5"
              vectorEffect="non-scaling-stroke"
            />
          ))}
        </svg>
      </div>
      <div className="flex justify-between ml-9 text-[11px] text-slate-400 font-mono">
        <span>00:00</span>
        <span>{formatElapsed(duration)}</span>
      </div>
    </div>
  )
}
