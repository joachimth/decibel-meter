import type { HistorySample } from '../types'

/** A note the user puts on the time line, for example "the dog next door". */
export interface Marker {
  t: number // ms since epoch
  text: string
}

export interface NoiseEvent {
  start: number // ms since epoch
  end: number
  avg: number
  max: number
}

export interface Range {
  from: number
  to: number
}

export interface Summary {
  seconds: number // measured time, without pauses
  avg: number
  max: number
  background: number // level exceeded 90% of the time
}

const power = (db: number) => Math.pow(10, db / 10)
const peakOf = (s: HistorySample) => s.max ?? s.db

/** Normal time between two samples. Long measurements are stored more coarsely. */
function sampleStep(samples: HistorySample[]): number {
  const steps = samples.slice(1).map((s, i) => s.t - samples[i].t).sort((a, b) => a - b)
  return steps[steps.length >> 1] || 250
}

/** The level that 90% of the samples are at or above. */
function backgroundOf(samples: HistorySample[]): number {
  if (samples.length === 0) return -Infinity
  const sorted = samples.map((s) => s.db).sort((a, b) => a - b)
  return sorted[Math.floor(sorted.length * 0.1)]
}

export function inRange(samples: HistorySample[], { from, to }: Range): HistorySample[] {
  return samples.filter((s) => s.t >= from && s.t <= to)
}

function summarizeWith(samples: HistorySample[], step: number): Summary {
  return {
    seconds: (samples.length * step) / 1000,
    avg: 10 * Math.log10(samples.reduce((sum, s) => sum + power(s.db), 0) / samples.length),
    max: samples.reduce((max, s) => Math.max(max, peakOf(s)), -Infinity),
    background: backgroundOf(samples),
  }
}

/** Figures for a part of the measurement, or null when nothing was measured in it. */
export function summarize(samples: HistorySample[], range?: Range): Summary | null {
  const part = range ? inRange(samples, range) : samples
  return part.length === 0 ? null : summarizeWith(part, sampleStep(samples))
}

const BLOCK_MS = 10 * 60_000
const START_DB = 10 // over the background: clearly noticeable
const END_DB = 5
const JOIN_MS = 3000 // a dog barks several times, that is one event
const MIN_MEASURED_MS = 10_000

/**
 * Find the sounds that stand out. The background is taken from the ten minutes
 * around each sound, so a quiet night after a busy evening gets its own scale.
 */
export function findEvents(samples: HistorySample[]): NoiseEvent[] {
  if (samples.length < 2) return []
  const step = sampleStep(samples)
  if (samples.length * step < MIN_MEASURED_MS) return []

  const blocks = new Map<number, HistorySample[]>()
  const blockOf = (t: number) => Math.floor((t - samples[0].t) / BLOCK_MS)
  for (const s of samples) {
    const b = blockOf(s.t)
    const list = blocks.get(b)
    if (list) list.push(s)
    else blocks.set(b, [s])
  }
  // A short last block holds too little to know its background
  const enough = Math.min(samples.length, BLOCK_MS / step / 4)
  const all = backgroundOf(samples)
  const background = new Map([...blocks].map(([b, list]) => [b, list.length >= enough ? backgroundOf(list) : all]))

  const events: (NoiseEvent & { energy: number; count: number })[] = []
  let open = false
  let lastT = -Infinity
  for (const s of samples) {
    const floor = background.get(blockOf(s.t))!
    const paused = s.t - lastT > Math.max(2000, 4 * step)
    lastT = s.t
    if (paused) open = false
    const last = events[events.length - 1]
    if (open ? s.db < floor + END_DB : peakOf(s) < floor + START_DB) {
      open = false
      continue
    }
    if (open || (last && !paused && s.t - last.end <= Math.max(JOIN_MS, 2 * step))) {
      last.end = s.t
      last.max = Math.max(last.max, peakOf(s))
      last.energy += power(s.db)
      last.count++
    } else {
      events.push({ start: s.t - step, end: s.t, avg: 0, max: peakOf(s), energy: power(s.db), count: 1 })
    }
    open = true
  }
  return events.map(({ energy, count, ...e }) => ({ ...e, avg: 10 * Math.log10(energy / count) }))
}

export type PeriodName = 'day' | 'evening' | 'night'

/** Periods used by the Danish noise guidelines on weekdays. */
export function periodOf(t: number): PeriodName {
  const h = new Date(t).getHours()
  return h >= 7 && h < 18 ? 'day' : h >= 18 && h < 22 ? 'evening' : 'night'
}

export const PERIOD_LABELS: Record<PeriodName, string> = {
  day: 'Day 7–18',
  evening: 'Evening 18–22',
  night: 'Night 22–7',
}

export interface Period extends Summary {
  name: PeriodName
}

export function byPeriod(samples: HistorySample[]): Period[] {
  const step = sampleStep(samples)
  return (['day', 'evening', 'night'] as const).flatMap((name) => {
    const part = samples.filter((s) => periodOf(s.t) === name)
    return part.length === 0 ? [] : [{ name, ...summarizeWith(part, step) }]
  })
}

export interface Hour extends Summary {
  start: number // ms since epoch, on the hour
}

export function byHour(samples: HistorySample[]): Hour[] {
  const step = sampleStep(samples)
  const hours = new Map<number, HistorySample[]>()
  for (const s of samples) {
    const start = new Date(s.t).setMinutes(0, 0, 0)
    const list = hours.get(start)
    if (list) list.push(s)
    else hours.set(start, [s])
  }
  return [...hours].map(([start, list]) => ({ start, ...summarizeWith(list, step) }))
}
