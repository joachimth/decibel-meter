import { useState } from 'react'
import { fmt, t } from '../lib/i18n'
import { BAND_LABELS, SPECTRUM_BANDS } from '../lib/spectrum'

interface BandGraphProps {
  /** One or two sets of levels per third-octave band */
  series: { levels: number[]; color: string }[]
}

const RANGE_DB = 70
const label = (f: number) => (f >= 1000 ? `${f / 1000}k` : `${Math.floor(f)}`)
const hz = (f: number) => (f >= 1000 ? `${fmt(f / 1000, f % 1000 ? 2 : 0)} kHz` : `${fmt(f, f % 1 ? 1 : 0)} Hz`)

/** Average spectrum. With two series, the bars stand side by side. */
export function BandGraph({ series }: BandGraphProps) {
  const [picked, setPicked] = useState<number | null>(null)
  const loudest = Math.max(...series.flatMap((s) => s.levels))
  if (!Number.isFinite(loudest)) return null
  const top = Math.ceil((loudest + 1) / 10) * 10
  const height = (db: number) => Math.max(0, Math.min(100, ((db - (top - RANGE_DB)) / RANGE_DB) * 100))
  const values = picked === null ? [] : series.map((s) => s.levels[picked])

  return (
    <div>
      <div className="h-5 text-[11px] font-mono tabular text-slate-300 text-right">
        {picked === null
          ? t('Touch a band to read it')
          : `${hz(BAND_LABELS[picked])} · ${values.map((v) => fmt(v)).join(' / ')} dB${
              values.length === 2 && Number.isFinite(values[1] - values[0])
                ? ` (${values[1] > values[0] ? '+' : ''}${fmt(values[1] - values[0])})`
                : ''
            }`}
      </div>
      <div className="flex h-40">
        <div className="flex flex-col justify-between w-9 text-[11px] text-slate-400 font-mono text-right pr-1">
          <span>{top}</span>
          <span>{top - RANGE_DB / 2}</span>
          <span>{top - RANGE_DB}</span>
        </div>
        <div
          className="flex flex-1 min-w-0 border-l border-b border-slate-800 bg-black/20"
          style={{ touchAction: 'pan-y' }}
          role="img"
          aria-label={t('Average spectrum')}
          onPointerDown={pick}
          onPointerMove={pick}
        >
          {BAND_LABELS.map((f, i) => (
            <div key={f} className={`flex flex-1 items-end px-px ${picked === i ? 'bg-white/10' : ''}`}>
              {series.map((s) => (
                <div key={s.color} className="flex-1" style={{ height: `${height(s.levels[i])}%`, backgroundColor: s.color }} />
              ))}
            </div>
          ))}
        </div>
      </div>
      <div className="flex ml-9 text-[11px] text-slate-400 font-mono">
        {BAND_LABELS.map((f, i) => (
          <span key={f} className="relative flex-1 h-4">
            {i % 3 === 2 && <span className="absolute left-1/2 -translate-x-1/2">{label(f)}</span>}
          </span>
        ))}
      </div>
    </div>
  )

  function pick(e: React.PointerEvent<HTMLDivElement>) {
    const box = e.currentTarget.getBoundingClientRect()
    const i = Math.floor(((e.clientX - box.left) / box.width) * SPECTRUM_BANDS)
    setPicked(Math.max(0, Math.min(SPECTRUM_BANDS - 1, i)))
  }
}
