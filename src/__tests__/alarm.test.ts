import { describe, it, expect } from 'vitest'
import { AlarmTracker } from '../lib/alarm'

/** Feed a constant level every 100 ms; returns the last alarm state. */
function feed(a: AlarmTracker, db: number, from: number, to: number): boolean {
  let on = false
  for (let t = from; t <= to; t += 100) on = a.process(db, t)
  return on
}

describe('AlarmTracker', () => {
  const make = () => new AlarmTracker({ threshold: 85, holdMs: 3000 })

  it('triggers only after the hold time', () => {
    const a = make()
    expect(feed(a, 90, 0, 2900)).toBe(false)
    expect(a.process(90, 3000)).toBe(true)
    expect(a.count).toBe(1)
  })

  it('ignores a short burst', () => {
    const a = make()
    feed(a, 100, 0, 1000)
    expect(feed(a, 50, 1100, 9000)).toBe(false)
    expect(a.count).toBe(0)
  })

  it('treats a short dip as the same exceedance', () => {
    const a = make()
    feed(a, 90, 0, 2000)
    feed(a, 70, 2100, 2600)
    expect(feed(a, 92, 2700, 4000)).toBe(true)
    expect(a.events).toEqual([{ start: 0, end: 4000, maxDb: 92 }])
  })

  it('counts separate exceedances', () => {
    const a = make()
    feed(a, 90, 0, 4000)
    expect(feed(a, 50, 4100, 7000)).toBe(false)
    feed(a, 95, 7100, 11000)
    expect(a.count).toBe(2)
    expect(a.events[0]).toEqual({ start: 0, end: 4000, maxDb: 90 })
  })

  it('does not count a gap in readings as noise', () => {
    const a = make()
    a.process(90, 0)
    expect(a.process(90, 60000)).toBe(false)
  })

  it('keeps past events when limits change, and clears them on reset', () => {
    const a = make()
    feed(a, 90, 0, 4000)
    a.configure({ threshold: 95, holdMs: 3000 })
    expect(feed(a, 90, 4100, 9000)).toBe(false)
    expect(a.count).toBe(1)
    a.reset()
    expect(a.count).toBe(0)
  })
})
