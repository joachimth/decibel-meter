import type { HistorySample } from '../types'

export interface SeriesPoint {
  t: number
  db: number // Leq of the samples in this point
  max: number
}

/**
 * Reduce a measurement to about as many points as the screen can show. Returns
 * one list per unbroken stretch, so pauses are drawn as gaps.
 */
export function toSeries(samples: HistorySample[], points: number): SeriesPoint[][] {
  if (samples.length === 0) return []
  const steps = samples.slice(1).map((s, i) => s.t - samples[i].t).sort((a, b) => a - b)
  const gap = Math.max(2000, 4 * (steps[steps.length >> 1] ?? 0))
  const perPoint = Math.max(1, Math.ceil(samples.length / points))

  const out: SeriesPoint[][] = []
  let energy = 0
  let max = -Infinity
  let count = 0
  const flush = (t: number) => {
    if (count > 0) out[out.length - 1].push({ t, db: 10 * Math.log10(energy / count), max })
    energy = count = 0
    max = -Infinity
  }
  samples.forEach((s, i) => {
    if (i === 0 || s.t - samples[i - 1].t > gap) {
      if (i > 0) flush(samples[i - 1].t)
      out.push([])
    }
    energy += Math.pow(10, s.db / 10)
    max = Math.max(max, s.max ?? s.db)
    if (++count === perPoint) flush(s.t)
  })
  flush(samples[samples.length - 1].t)
  return out
}
