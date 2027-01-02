import { describe, expect, it } from 'vitest'
import { byHour, byPeriod, findEvents, periodOf, summarize } from '../lib/analysis'
import type { HistorySample } from '../types'

const at = (h: number, m = 0) => new Date(2026, 5, 10, h, m).getTime()

/** Levels given per stretch: [seconds, dB, max] */
function build(start: number, step: number, ...parts: [number, number, number?][]): HistorySample[] {
  const out: HistorySample[] = []
  let t = start
  for (const [seconds, db, max] of parts) {
    for (let i = 0; i < (seconds * 1000) / step; i++) out.push({ t: (t += step), db, max: max ?? db })
  }
  return out
}

describe('findEvents', () => {
  it('finds loud sounds with their time, length and level', () => {
    const samples = build(0, 250, [60, 40], [5, 70, 75], [60, 40])
    const events = findEvents(samples)
    expect(events).toHaveLength(1)
    expect(events[0].start).toBe(60_000)
    expect(events[0].end).toBe(65_000)
    expect(events[0].max).toBe(75)
    expect(events[0].avg).toBeCloseTo(70, 5)
  })

  it('counts barks close together as one event and later ones as another', () => {
    const samples = build(0, 250, [60, 40], [1, 65], [2, 40], [1, 65], [20, 40], [1, 65], [60, 40])
    expect(findEvents(samples)).toHaveLength(2)
  })

  it('notices a click that only shows in the highest level', () => {
    expect(findEvents(build(0, 250, [30, 40], [0.25, 44, 62], [30, 40]))).toHaveLength(1)
  })

  it('stays quiet in steady noise', () => {
    expect(findEvents(build(0, 250, [300, 70]))).toEqual([])
    expect(findEvents([])).toEqual([])
  })

  it('uses the background of the time, not of the whole measurement', () => {
    // A noisy evening, then a quiet night with one sound that is no louder than the evening
    const samples = build(0, 2000, [3600, 60], [3600, 30], [10, 50], [3600, 30])
    const events = findEvents(samples)
    const night = events.filter((e) => e.start >= 7_190_000)
    expect(night).toHaveLength(1)
    expect(events).toHaveLength(1)
  })

  it('does not join sounds across a pause', () => {
    const a = build(0, 250, [30, 40], [2, 70])
    const b = build(300_000, 250, [2, 70], [30, 40])
    expect(findEvents([...a, ...b])).toHaveLength(2)
  })
})

describe('summarize', () => {
  const samples = build(0, 250, [10, 40], [10, 60, 66])
  it('averages by energy', () => {
    expect(summarize(samples)!.avg).toBeCloseTo(57.03, 1)
    expect(summarize(samples)!.seconds).toBe(20)
  })
  it('covers only the chosen stretch', () => {
    const s = summarize(samples, { from: 11_000, to: 15_000 })!
    expect(s).toMatchObject({ max: 66, background: 60 })
    expect(s.avg).toBeCloseTo(60, 5)
    expect(summarize(samples, { from: 50_000, to: 60_000 })).toBeNull()
  })
})

describe('periods', () => {
  it('follows the limits of the Danish guidelines', () => {
    expect([6, 7, 17, 18, 21, 22, 0].map((h) => periodOf(at(h)))).toEqual([
      'night', 'day', 'day', 'evening', 'evening', 'night', 'night',
    ])
  })

  it('splits a measurement', () => {
    const samples = build(at(21), 2000, [3600, 50], [7200, 30])
    const [evening, night] = byPeriod(samples)
    expect([evening.name, night.name]).toEqual(['evening', 'night'])
    expect(evening.avg).toBeCloseTo(50, 1)
    expect(night.avg).toBeCloseTo(30, 0)
    expect(byHour(samples).length).toBeGreaterThanOrEqual(3)
  })
})
