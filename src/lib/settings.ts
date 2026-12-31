import type { MeterSettings } from '../types'

export const DEFAULT_SETTINGS: MeterSettings = {
  weighting: 'A',
  responseTime: 'fast',
  calibrationOffset: 0,
  minDisplay: 20,
  maxDisplay: 120,
  dynamicRange: 80,
  alarmEnabled: false,
  alarmThreshold: 85,
  alarmHoldSec: 3,
}

/** Limits for the noise alarm. */
export const ALARM_MIN = 30
export const ALARM_MAX = 130
export const ALARM_HOLD_MIN = 1
export const ALARM_HOLD_MAX = 60

/** Limits for the gauge scale (dB). */
export const DISPLAY_MIN = 0
export const DISPLAY_MAX = 160
export const DISPLAY_MIN_SPAN = 20

function num(value: unknown, fallback: number, lo: number, hi: number): number {
  return typeof value === 'number' && Number.isFinite(value)
    ? Math.min(hi, Math.max(lo, value))
    : fallback
}

/**
 * Merge stored settings with the defaults and repair invalid values, so
 * settings saved by an older version (or a broken gauge range) still work.
 */
export function sanitizeSettings(stored: unknown): MeterSettings {
  const s = (stored && typeof stored === 'object' ? stored : {}) as Partial<MeterSettings>
  const d = DEFAULT_SETTINGS
  let minDisplay = num(s.minDisplay, d.minDisplay, DISPLAY_MIN, DISPLAY_MAX)
  let maxDisplay = num(s.maxDisplay, d.maxDisplay, DISPLAY_MIN, DISPLAY_MAX)
  if (maxDisplay - minDisplay < DISPLAY_MIN_SPAN) {
    minDisplay = d.minDisplay
    maxDisplay = d.maxDisplay
  }
  return {
    ...d,
    ...s,
    weighting: s.weighting && ['A', 'C', 'Z'].includes(s.weighting) ? s.weighting : d.weighting,
    responseTime:
      s.responseTime && ['slow', 'fast', 'impulse'].includes(s.responseTime)
        ? s.responseTime
        : d.responseTime,
    calibrationOffset: num(s.calibrationOffset, d.calibrationOffset, -20, 20),
    minDisplay,
    maxDisplay,
    dynamicRange: num(s.dynamicRange, d.dynamicRange, 40, 120),
    alarmEnabled: typeof s.alarmEnabled === 'boolean' ? s.alarmEnabled : d.alarmEnabled,
    alarmThreshold: num(s.alarmThreshold, d.alarmThreshold, ALARM_MIN, ALARM_MAX),
    alarmHoldSec: num(s.alarmHoldSec, d.alarmHoldSec, ALARM_HOLD_MIN, ALARM_HOLD_MAX),
  }
}
