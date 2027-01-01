export type Weighting = 'A' | 'C' | 'Z'
export type ResponseTime = 'slow' | 'fast' | 'impulse'
export type DoseStandardId = 'EU' | 'NIOSH' | 'OSHA'
export type Language = 'auto' | 'da' | 'en'

export interface MeterSettings {
  language: Language
  weighting: Weighting
  responseTime: ResponseTime
  calibrationOffset: number // dB offset added to measured value
  calibratedMic: string // name of the microphone the calibration was made with, '' if set by hand
  micId: string // chosen microphone, '' for the default
  minDisplay: number // min dB on gauge scale
  maxDisplay: number // max dB on gauge scale
  dynamicRange: number // spectrum dB range
  doseStandard: DoseStandardId
  alarmEnabled: boolean
  alarmThreshold: number // dB in the selected weighting
  alarmHoldSec: number // seconds over the threshold before the alarm shows
}

/** Results so far, in the selected weighting and response unless noted. */
export interface MeterStats {
  min: number // lowest time-weighted level
  max: number // highest time-weighted level
  avg: number // equivalent continuous level (Leq)
  peak: number // highest sample peak, C-weighted (LCpeak)
  laeq: number // A-weighted Leq
  l10: number // level exceeded 10% of the time, fast response
  l50: number
  l90: number
  lastMinute: number // Leq of the last minute
  doses: number[] // noise dose in %, one per DOSE_STANDARDS entry
}

export interface HistorySample {
  t: number // timestamp ms
  db: number // Leq since the previous sample
  max?: number // highest time-weighted level since then. Missing in older measurements
}

export interface SessionRecord {
  id: string
  name: string
  startTs: number
  endTs: number
  samples: HistorySample[]
  min: number
  max: number
  avg: number
  peak: number
  /** Missing in measurements saved by older versions, whose peak is unweighted */
  stats?: MeterStats
  settings: MeterSettings
}

export type Tab = 'meter' | 'spectrum' | 'dosimeter' | 'reverb' | 'history' | 'settings'
