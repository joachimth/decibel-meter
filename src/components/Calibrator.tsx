import { useEffect, useRef, useState } from 'react'
import { DBFS_REFERENCE } from '../hooks/useAudioMeter'
import { CALIBRATION_MAX } from '../lib/settings'
import { t } from '../lib/i18n'
import type { Weighting } from '../types'

const SECONDS = 10

interface CalibratorProps {
  weighting: Weighting
  isListening: boolean
  start: () => Promise<boolean>
  getEnergy: () => { seconds: number; energy: number }
  onCalibrate: (offset: number) => void
}

/** Compare with a real sound level meter: measure for a while, type its average, done. */
export function Calibrator({ weighting, isListening, start, getEnergy, onCalibrate }: CalibratorProps) {
  const [progress, setProgress] = useState<number | null>(null) // 0..1 while measuring
  const [measured, setMeasured] = useState<number | null>(null) // dB without calibration
  const [reference, setReference] = useState('')
  const [done, setDone] = useState(false)
  const from = useRef({ seconds: 0, energy: 0 })
  const measuring = progress !== null

  useEffect(() => {
    if (!measuring) return
    if (!isListening) {
      setProgress(null)
      return
    }
    const timer = setInterval(() => {
      const now = getEnergy()
      const seconds = now.seconds - from.current.seconds
      if (seconds < 0) return setProgress(null) // the measurement was reset
      if (seconds < SECONDS) return setProgress(seconds / SECONDS)
      setProgress(null)
      const energy = now.energy - from.current.energy
      if (energy > 0) setMeasured(DBFS_REFERENCE + 10 * Math.log10(energy / seconds))
    }, 100)
    return () => clearInterval(timer)
  }, [getEnergy, isListening, measuring])

  // A level in another weighting cannot be compared
  useEffect(() => {
    setMeasured(null)
    setProgress(null)
  }, [weighting])

  const begin = async () => {
    setDone(false)
    setMeasured(null)
    if (!isListening && !(await start())) return
    from.current = getEnergy()
    setProgress(0)
  }

  const value = Number(reference.replace(',', '.'))
  const offset = measured === null ? NaN : Math.round((value - measured) * 10) / 10
  const plausible = reference.trim() !== '' && Math.abs(offset) <= CALIBRATION_MAX

  if (measured !== null) {
    return (
      <form
        className="flex flex-col gap-2"
        onSubmit={(e) => {
          e.preventDefault()
          if (!plausible) return
          onCalibrate(offset)
          setMeasured(null)
          setReference('')
          setDone(true)
        }}
      >
        <label className="text-sm text-slate-300" htmlFor="reference-level">
          {t('What average did the other meter show, in dB({w})?', { w: weighting })}
        </label>
        <div className="flex gap-2">
          <input
            id="reference-level"
            autoFocus
            inputMode="decimal"
            value={reference}
            onChange={(e) => setReference(e.target.value)}
            className="flex-1 min-w-0 min-h-[44px] px-3 rounded-lg bg-meter-surface border border-meter-border text-slate-200 font-mono text-base focus:border-meter-glow/40 outline-none"
          />
          <button
            type="submit"
            disabled={!plausible}
            className="min-h-[44px] px-4 rounded-lg text-sm font-bold bg-meter-glow/20 text-meter-glow border border-meter-glow/40 disabled:opacity-40"
          >
            {t('Use')}
          </button>
        </div>
        {reference.trim() !== '' && !plausible && (
          <p role="alert" className="text-sm text-amber-400">
            {t('That is too far from what the phone measured. Check the number and the weighting.')}
          </p>
        )}
      </form>
    )
  }

  return (
    <div className="flex flex-col gap-2">
      <p className="text-[13px] text-slate-400 leading-relaxed">
        {t('Put a real sound level meter next to the phone, set it to dB({w}), and play a steady noise. Start both at the same time.', { w: weighting })}
      </p>
      <button
        onClick={() => void begin()}
        disabled={measuring}
        className="relative overflow-hidden min-h-[44px] px-4 rounded-lg text-sm font-bold bg-meter-glow/20 text-meter-glow border border-meter-glow/40"
      >
        {measuring && (
          <span className="absolute inset-y-0 left-0 bg-meter-glow/20" style={{ width: `${progress * 100}%` }} />
        )}
        <span className="relative">
          {measuring
            ? t('Measuring, {s} s left', { s: Math.ceil(SECONDS * (1 - progress)) })
            : t('Measure for {s} seconds', { s: SECONDS })}
        </span>
      </button>
      {done && <p role="status" className="text-sm text-green-400">{t('Calibrated. The app now shows the same as the other meter.')}</p>}
    </div>
  )
}
