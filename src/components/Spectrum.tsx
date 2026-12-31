import { useEffect, useState } from 'react'
import { nextScale, SPECTRUM_MAX_FREQ, SPECTRUM_MIN_FREQ, type SpectrumScale } from '../lib/spectrum'

interface SpectrumProps {
  bands: Float32Array | null // dB SPL per band
  dynamicRange: number
  hasSignal: boolean
  isListening: boolean
}

export function Spectrum({ bands, dynamicRange, hasSignal, isListening }: SpectrumProps) {
  const [scale, setScale] = useState<SpectrumScale>(() =>
    nextScale(null, bands, dynamicRange, performance.now()),
  )
  useEffect(() => {
    setScale((prev) => nextScale(prev, bands, dynamicRange, performance.now()))
  }, [bands, dynamicRange])

  const topDb = scale.top
  const bottomDb = topDb - dynamicRange

  const dbToHeight = (db: number) => {
    const clamped = Math.max(bottomDb, Math.min(topDb, db))
    return ((clamped - bottomDb) / (topDb - bottomDb)) * 100
  }

  // Same limits as the gauge, so a color always means the same level
  const dbToColor = (db: number) => {
    if (db < 60) return '#22c55e'
    if (db < 80) return '#eab308'
    if (db < 100) return '#f97316'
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
              {!isListening ? 'Start measurement to see spectrum' : hasSignal ? 'Analyzing...' : 'No sound from the microphone'}
            </div>
          ) : (
            <div className="absolute inset-0 flex items-end gap-px">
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
