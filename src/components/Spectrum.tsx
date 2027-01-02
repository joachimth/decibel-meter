import { useEffect, useRef, useState } from 'react'
import {
  BAND_LABELS,
  holdPeaks,
  nextScale,
  releaseBands,
  SPECTRUM_BANDS,
  SPECTRUM_FLOOR,
  type BandPeaks,
  type SpectrumScale,
  type Tone,
} from '../lib/spectrum'
import { levelColor } from '../lib/reference'
import { fmt, t } from '../lib/i18n'

interface SpectrumProps {
  getSpectrum: () => { bands: Float32Array; tone: () => Tone | null } | null
  dynamicRange: number
  hasSignal: boolean
  isListening: boolean
}

const AXIS = [31.5, 63, 125, 250, 500, 1000, 2000, 4000, 8000, 16000].map((f) => ({
  pos: ((BAND_LABELS.indexOf(f) + 0.5) / SPECTRUM_BANDS) * 100,
  label: f >= 1000 ? `${f / 1000}k` : `${Math.floor(f)}`,
}))

const MIN_FRAME_MS = 24
const ROWS_PER_S = 20
const TONE_INTERVAL_MS = 250

function drawBars(ctx: CanvasRenderingContext2D, bands: Float32Array, peaks: BandPeaks, topDb: number) {
  const { width, height } = ctx.canvas
  ctx.clearRect(0, 0, width, height)
  const slot = width / SPECTRUM_BANDS
  const dpr = window.devicePixelRatio || 1
  const gap = Math.min(slot / 4, 2 * dpr)
  const y = (db: number) => Math.min(1, (db - SPECTRUM_FLOOR) / (topDb - SPECTRUM_FLOOR)) * height
  for (let i = 0; i < SPECTRUM_BANDS; i++) {
    const h = y(bands[i])
    if (h > 0) {
      ctx.fillStyle = levelColor(bands[i])
      ctx.fillRect(i * slot, height - h, slot - gap, h)
    }
    const p = y(peaks.db[i])
    if (p > 0) {
      ctx.fillStyle = '#94a3b8'
      ctx.fillRect(i * slot, height - p, slot - gap, 2 * dpr)
    }
  }
}

/** Dark blue for quiet, through cyan and yellow, to red for loud. */
function heat(db: number, top: number): string {
  const x = Math.max(0, Math.min(1, (db - SPECTRUM_FLOOR) / (top - SPECTRUM_FLOOR)))
  return `hsl(${Math.round(230 - 230 * x)} 85% ${Math.round(6 + 50 * Math.min(1, x * 1.4))}%)`
}

/** Newest sound at the top, sliding down. */
function drawRow(ctx: CanvasRenderingContext2D, bands: Float32Array, topDb: number, rowHeight: number) {
  const { canvas } = ctx
  ctx.drawImage(canvas, 0, rowHeight)
  const slot = canvas.width / SPECTRUM_BANDS
  for (let i = 0; i < SPECTRUM_BANDS; i++) {
    ctx.fillStyle = heat(bands[i], topDb)
    ctx.fillRect(Math.floor(i * slot), 0, Math.ceil(slot), rowHeight)
  }
}

export function Spectrum({ getSpectrum, dynamicRange, hasSignal, isListening }: SpectrumProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [view, setView] = useState<'bars' | 'time'>('bars')
  const [topDb, setTopDb] = useState(SPECTRUM_FLOOR + dynamicRange)
  const [tone, setTone] = useState<Tone | null>(null)

  // Drawn on a canvas, outside React, so the graph keeps moving on slow phones
  useEffect(() => {
    const canvas = canvasRef.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx || !isListening) return

    let raf = 0
    let last = performance.now()
    let lastTone = 0
    let lastRow = last
    let shown: Float32Array | null = null
    let peaks: BandPeaks | null = null
    let scale: SpectrumScale | null = null

    const frame = () => {
      raf = requestAnimationFrame(frame)
      const now = performance.now()
      // About 30 frames a second look smooth and save battery. Goes by time, not by
      // skipping frames: phones in low power mode only draw 30 to begin with
      if (now - last < MIN_FRAME_MS) return
      const dt = (now - last) / 1000
      last = now
      const spectrum = getSpectrum()
      shown = releaseBands(shown, spectrum?.bands ?? null, dt)
      peaks = holdPeaks(peaks, shown, dt)
      scale = nextScale(scale, shown, dynamicRange, now)
      setTopDb(scale.top)
      if (now - lastTone > TONE_INTERVAL_MS) {
        lastTone = now
        setTone(spectrum?.tone() ?? null)
      }

      const dpr = window.devicePixelRatio || 1
      const width = Math.round(canvas.clientWidth * dpr)
      const height = Math.round(canvas.clientHeight * dpr)
      if (canvas.width !== width) canvas.width = width
      if (canvas.height !== height) canvas.height = height
      if (view === 'bars') {
        drawBars(ctx, shown, peaks, scale.top)
      } else if (now - lastRow >= 1000 / ROWS_PER_S) {
        lastRow = now
        // A fixed range, so a colour keeps its meaning all the way down
        drawRow(ctx, shown, SPECTRUM_FLOOR + dynamicRange + 20, Math.round(2 * dpr))
      }
    }
    raf = requestAnimationFrame(frame)
    return () => {
      cancelAnimationFrame(raf)
      ctx.clearRect(0, 0, canvas.width, canvas.height)
      setTone(null)
    }
  }, [getSpectrum, dynamicRange, isListening, view])

  const message = !isListening
    ? t('Press START to see the spectrum')
    : hasSignal
      ? null
      : t('No sound from the microphone')

  return (
    <div className="flex flex-col w-full h-full">
      <div className="flex items-center justify-between gap-3 mb-2">
        <div className="min-w-0 text-sm text-slate-400" aria-live="off">
          {tone ? (
            <>
              {t('Clear tone')}{' '}
              <span className="font-mono tabular font-bold text-slate-100">
                {tone.freq >= 1000 ? `${fmt(tone.freq / 1000, 2)} kHz` : `${fmt(tone.freq, tone.freq < 200 ? 1 : 0)} Hz`}
              </span>{' '}
              <span className="font-mono tabular">{fmt(tone.db, 0)} dB</span>
            </>
          ) : (
            isListening && t('No clear tone')
          )}
        </div>
        <div className="flex flex-shrink-0 gap-1" role="group" aria-label={t('View')}>
          {(['bars', 'time'] as const).map((v) => (
            <button
              key={v}
              onClick={() => setView(v)}
              aria-pressed={view === v}
              className={`min-h-[44px] px-3 rounded-lg text-sm border ${
                view === v
                  ? 'bg-meter-glow/20 text-meter-glow border-meter-glow/40'
                  : 'bg-meter-surface text-slate-400 border-meter-border'
              }`}
            >
              {v === 'bars' ? t('Now') : t('Over time')}
            </button>
          ))}
        </div>
      </div>
      <div className="flex flex-1 min-h-0">
        <div className="flex flex-col justify-between w-9 text-[11px] text-slate-400 font-mono text-right pr-1">
          {view === 'bars' ? (
            [1, 0.75, 0.5, 0.25, 0].map((part) => (
              <span key={part}>{Math.round(SPECTRUM_FLOOR + (topDb - SPECTRUM_FLOOR) * part)}</span>
            ))
          ) : (
            <span>{t('now')}</span>
          )}
        </div>
        <div className="relative flex-1 border-l border-slate-800">
          <canvas
            ref={canvasRef}
            role="img"
            aria-label={t('Frequency spectrum')}
            className="absolute inset-0 w-full h-full"
          />
          {message && (
            <div className="absolute inset-0 flex items-center justify-center text-center text-slate-400 text-sm">{message}</div>
          )}
        </div>
      </div>
      <div className="relative h-5 ml-9">
        {AXIS.map((a) => (
          <div
            key={a.label}
            className="absolute text-[11px] text-slate-400 font-mono -translate-x-1/2"
            style={{ left: `${a.pos}%`, top: 2 }}
          >
            {a.label}
          </div>
        ))}
      </div>
    </div>
  )
}
