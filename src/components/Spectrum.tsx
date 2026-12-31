import { SPECTRUM_MAX_FREQ, SPECTRUM_MIN_FREQ } from '../lib/spectrum'

interface SpectrumProps {
  bands: Float32Array | null // dB SPL per band
  dynamicRange: number
  minDisplay: number
  isListening: boolean
}

export function Spectrum({ bands, dynamicRange, minDisplay, isListening }: SpectrumProps) {
  // Anchored at the bottom of the gauge range so everyday levels are visible;
  // a single band is always well below the overall level.
  const bottomDb = minDisplay
  const topDb = minDisplay + dynamicRange

  const dbToHeight = (db: number) => {
    const clamped = Math.max(bottomDb, Math.min(topDb, db))
    return ((clamped - bottomDb) / (topDb - bottomDb)) * 100
  }

  const dbToColor = (db: number) => {
    const pct = dbToHeight(db)
    if (pct < 30) return '#22c55e'
    if (pct < 60) return '#eab308'
    if (pct < 80) return '#f97316'
    return '#ef4444'
  }

  // Frequency labels at octave intervals
  const freqLabels = [50, 100, 200, 500, 1000, 2000, 5000, 10000, 20000]
  const labelPositions = freqLabels.map((f) => ({
    pos:
      (Math.log(f / SPECTRUM_MIN_FREQ) / Math.log(SPECTRUM_MAX_FREQ / SPECTRUM_MIN_FREQ)) * 100,
    label: f >= 1000 ? `${f / 1000}k` : `${f}`,
  }))

  return (
    <div className="flex flex-col w-full h-full pr-2">
      {/* dB scale on left */}
      <div className="flex flex-1 min-h-0">
        <div className="flex flex-col justify-between w-10 py-1 text-[10px] text-slate-500 font-mono text-right pr-1">
          <span>{topDb}</span>
          <span>{Math.round(topDb - dynamicRange * 0.25)}</span>
          <span>{Math.round(topDb - dynamicRange * 0.5)}</span>
          <span>{Math.round(topDb - dynamicRange * 0.75)}</span>
          <span>{bottomDb}</span>
        </div>
        <div className="relative flex-1 border-l border-slate-800">
          {!bands ? (
            <div className="flex items-center justify-center h-full text-slate-600 text-sm">
              {isListening ? 'Analyzing...' : 'Start measurement to see spectrum'}
            </div>
          ) : (
            <div className="flex items-end gap-px h-full">
              {Array.from(bands, (db, i) => (
                <div
                  key={i}
                  className="spec-bar flex-1 rounded-t-sm min-w-0"
                  style={{
                    height: `${dbToHeight(db)}%`,
                    backgroundColor: dbToColor(db),
                    opacity: isListening ? 0.85 : 0.3,
                    boxShadow: dbToHeight(db) > 80 ? `0 0 4px ${dbToColor(db)}80` : 'none',
                  }}
                />
              ))}
            </div>
          )}
        </div>
      </div>
      {/* Frequency labels */}
      <div className="relative h-5 ml-10 border-l border-slate-800">
        {labelPositions.map((lp, i) => (
          <div
            key={i}
            className="absolute text-[10px] text-slate-500 font-mono -translate-x-1/2"
            style={{ left: `${lp.pos}%`, top: 0 }}
          >
            {lp.label}
          </div>
        ))}
      </div>
    </div>
  )
}
