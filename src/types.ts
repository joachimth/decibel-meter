export type Weighting = 'A' | 'C' | 'Z'
export type ResponseTime = 'slow' | 'fast' | 'impulse'

export interface MeterSettings {
  weighting: Weighting
  responseTime: ResponseTime
  calibrationOffset: number // dB offset added to measured value
  minDisplay: number // min dB on gauge scale
  maxDisplay: number // max dB on gauge scale
  dynamicRange: number // spectrum dB range
  alarmEnabled: boolean
  alarmThreshold: number // dB in the selected weighting
  alarmHoldSec: number // seconds over the threshold before the alarm shows
}

export interface MeterStats {
  current: number
  min: number // lowest time-weighted level
  max: number // highest time-weighted level
  avg: number // equivalent continuous level (Leq) in the selected weighting
  peak: number // highest sample peak, unweighted
  laeq: number // A-weighted Leq, used by the dosimeter
  doses: number[] // noise dose in %, one per DOSE_STANDARDS entry
}

export interface HistorySample {
  t: number // timestamp ms
  db: number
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
  settings: MeterSettings
}

export type Tab = 'meter' | 'spectrum' | 'dosimeter' | 'reverb' | 'history' | 'settings'
