import { describe, expect, it } from 'vitest'
import { toSeries } from '../lib/series'

const every = (ms: number, count: number, from = 0) =>
  Array.from({ length: count }, (_, i) => ({ t: from + i * ms, db: 50, max: 55 }))

describe('toSeries', () => {
  it('reduces long measurements but keeps short loud sounds', () => {
    const samples = every(250, 14400)
    samples[7000].max = 99
    const [points, ...rest] = toSeries(samples, 400)
    expect(rest).toEqual([])
    expect(points.length).toBeLessThanOrEqual(400)
    expect(points[5].db).toBeCloseTo(50, 5)
    expect(Math.max(...points.map((p) => p.max))).toBe(99)
  })

  it('splits at pauses, also when samples are far apart', () => {
    expect(toSeries([...every(250, 20), ...every(250, 20, 60_000)], 400)).toHaveLength(2)
    expect(toSeries(every(8000, 50), 400)).toHaveLength(1)
  })

  it('reads measurements saved by older versions', () => {
    expect(toSeries([{ t: 0, db: 40 }, { t: 250, db: 60 }], 400)[0][1].max).toBe(60)
  })
})
