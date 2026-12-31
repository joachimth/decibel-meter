import { useEffect, useRef, useState } from 'react'
import {
  nextScale,
  releaseBands,
  SPECTRUM_BANDS,
  SPECTRUM_FLOOR,
  SPECTRUM_MAX_FREQ,
  SPECTRUM_MIN_FREQ,
  type SpectrumScale,
} from '../lib/spectrum'

interface SpectrumProps {
  getBands: () => Float32Array | null // current level per band in dB SPL
  dynamicRange: number
  hasSignal: boolean
  isListening: boolean
}

// Same limits as the gauge, so a color always means the same level
function dbToColor(db: number): string {
  if (db < 60) return '#22c55e'
  if (db < 80) return '#eab308'
  if (db < 100) return '#f97316'
  return '#ef4444'
}

const FREQ_LABELS = [50, 100, 200, 500, 1000, 2000, 5000, 10000, 20000].map((f) => ({
  pos: (Math.log(f / SPECTRUM_MIN_FREQ) / Math.log(SPECTRUM_MAX_FREQ / SPECTRUM_MIN_FREQ)) * 100,
  label: f >= 1000 ? `${f / 1000}k` : `${f}`,
}))

function draw(canvas: HTMLCanvasElement, bands: Float32Array, topDb: number) {
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  const { width, height } = canvas
  ctx.clearRect(0, 0, width, height)
  const slot = width / SPECTRUM_BANDS
  const gap = Math.min(slot / 4, window.devicePixelRatio || 1)
  bands.forEach((db, i) => {
    const h = Math.min(1, (db - SPECTRUM_FLOOR) / (topDb - SPECTRUM_FLOOR)) * height
    if (!(h > 0)) return
    ctx.fillStyle = dbToColor(db)
    ctx.fillRect(i * slot, height - h, slot - gap, h)
  })
}

export function Spectrum({ getBands, dynamicRange, hasSignal, isListening }: SpectrumProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [topDb, setTopDb] = useState(SPECTRUM_FLOOR + dynamicRange)

  // Drawn on a canvas, outside React, so the graph keeps moving on slow phones
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas || !isListening) return

    let raf = 0
    let last = performance.now()
    let shown: Float32Array | null = null
    let scale: SpectrumScale | null = null

    const frame = () => {
      raf = requestAnimationFrame(frame)
      const now = performance.now()
      shown = releaseBands(shown, getBands(), (now - last) / 1000)
      last = now
      scale = nextScale(scale, shown, dynamicRange, now)
      setTopDb(scale.top)

      const dpr = window.devicePixelRatio || 1
      const width = Math.round(canvas.clientWidth * dpr)
      const height = Math.round(canvas.clientHeight * dpr)
      if (canvas.width !== width) canvas.width = width
      if (canvas.height !== height) canvas.height = height
      draw(canvas, shown, scale.top)
    }
    raf = requestAnimationFrame(frame)
    return () => {
      cancelAnimationFrame(raf)
      canvas.getContext('2d')?.clearRect(0, 0, canvas.width, canvas.height)
    }
  }, [getBands, dynamicRange, isListening])

  const message = !isListening
    ? 'Start measurement to see spectrum'
    : hasSignal
      ? null
      : 'No sound from the microphone'

  return (
    <div className="flex flex-col w-full h-full pr-2">
      {/* dB scale on left */}
      <div className="flex flex-1 min-h-0">
        <div className="flex flex-col justify-between w-10 py-1 text-[10px] text-slate-500 font-mono text-right pr-1">
          {[1, 0.75, 0.5, 0.25, 0].map((part) => (
            <span key={part}>{Math.round(SPECTRUM_FLOOR + (topDb - SPECTRUM_FLOOR) * part)}</span>
          ))}
        </div>
        <div className="relative flex-1 border-l border-slate-800">
          <canvas ref={canvasRef} role="img" aria-label="Frequency spectrum" className="absolute inset-0 w-full h-full" />
          {message && (
            <div className="absolute inset-0 flex items-center justify-center text-slate-500 text-sm">{message}</div>
          )}
        </div>
      </div>
      {/* Frequency labels */}
      <div className="relative h-5 ml-10 border-l border-slate-800">
        {FREQ_LABELS.map((lp) => (
          <div
            key={lp.label}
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
