import { describe, it, expect } from 'vitest'
import { LevelEngine } from '../lib/engine'
import { WeightingFilter } from '../lib/filters'
import { aWeightDb, cWeightDb } from '../lib/db'

const SR = 48000
const sine = (freq: number, amplitude: number, seconds: number, sr = SR) =>
  Float32Array.from({ length: Math.round(seconds * sr) }, (_, i) => amplitude * Math.sin((2 * Math.PI * freq * i) / sr))

/** Push in microphone-sized chunks, with a clock that follows the sound. */
function feed(engine: LevelEngine, samples: Float32Array, startMs = 0, sr = SR) {
  for (let i = 0; i < samples.length; i += 1024) {
    engine.push(samples.subarray(i, i + 1024), startMs + ((i + 1024) / sr) * 1000)
  }
}

const silence = (seconds: number) => new Float32Array(Math.round(seconds * SR))
const AMP = 0.1
const LEVEL = 115 + 20 * Math.log10(AMP / Math.SQRT2) // 92 dB

describe('WeightingFilter', () => {
  // Tolerances of a class 1 sound level meter, IEC 61672-1 table 3
  const limits: [number, number, number][] = [
    [31.5, 1.5, -1.5], [63, 1, -1], [125, 1, -1], [250, 1, -1], [500, 1, -1], [1000, 0.7, -0.7],
    [2000, 1, -1], [4000, 1, -1], [8000, 1.5, -2.5], [12500, 2, -5], [16000, 2.5, -16],
  ]
  for (const sr of [48000, 44100]) {
    it(`keeps A and C within class 1 limits at ${sr} Hz`, () => {
      for (const [freq, hi, lo] of limits) {
        const filter = new WeightingFilter(sr)
        let a = 0
        let c = 0
        sine(freq, 1, 1, sr).forEach((x, i) => {
          filter.process(x)
          if (i < sr / 2) return
          a += filter.outA ** 2
          c += filter.outC ** 2
        })
        for (const error of [
          10 * Math.log10(a / (sr / 4)) - aWeightDb(freq),
          10 * Math.log10(c / (sr / 4)) - cWeightDb(freq),
        ]) {
          expect(error).toBeLessThan(hi)
          expect(error).toBeGreaterThan(lo)
        }
      }
    })
  }
})

describe('LevelEngine', () => {
  it('measures a steady tone the same in every figure', () => {
    const e = new LevelEngine(SR)
    feed(e, sine(1000, AMP, 5))
    const s = e.stats('A', 'fast', 115)
    for (const v of [s.avg, s.laeq, s.min, s.max, s.l10, s.l50, s.l90, s.lastMinute]) expect(v).toBeCloseTo(LEVEL, 0)
    expect(s.peak).toBeCloseTo(LEVEL + 3, 0)
    expect(e.level('Z', 'slow', 115)).toBeCloseTo(LEVEL, 1)
  })

  it('weights low tones', () => {
    const e = new LevelEngine(SR)
    feed(e, sine(100, AMP, 3))
    expect(e.stats('A', 'fast', 115).avg).toBeCloseTo(LEVEL - 19.1, 0)
    expect(e.stats('C', 'fast', 115).avg).toBeCloseTo(LEVEL - 0.3, 0)
  })

  it('catches a click far shorter than a screen update', () => {
    const e = new LevelEngine(SR)
    const quiet = sine(1000, 0.001, 3)
    quiet.set(sine(1000, 0.5, 0.005), 2 * SR)
    feed(e, quiet)
    expect(e.stats('A', 'fast', 115).peak).toBeCloseTo(115 - 6, 0)
  })

  it('responds to tone bursts as IEC 61672-1 table 4 requires', () => {
    const response = (ms: number, speed: 'fast' | 'slow') => {
      const e = new LevelEngine(SR)
      const x = sine(4000, 0.0001, 3)
      x.set(sine(4000, AMP, ms / 1000), 2 * SR)
      feed(e, x)
      const steady = new LevelEngine(SR)
      feed(steady, sine(4000, AMP, 2))
      return e.stats('A', speed, 115).max - steady.stats('A', speed, 115).avg
    }
    expect(response(200, 'fast')).toBeCloseTo(-1.0, 0)
    expect(response(50, 'fast')).toBeCloseTo(-4.8, 0)
    expect(response(10, 'fast')).toBeCloseTo(-11.1, 0)
    expect(response(200, 'slow')).toBeCloseTo(-7.4, 0)
  })

  it('falls at the IEC rates', () => {
    const e = new LevelEngine(SR)
    feed(e, sine(1000, AMP, 3))
    const before = e.level('A', 'fast', 115)
    const slowBefore = e.level('A', 'slow', 115)
    feed(e, sine(1000, 1e-5, 0.5))
    expect(before - e.level('A', 'fast', 115)).toBeCloseTo(17.4, 0) // 34.7 dB/s
    expect(slowBefore - e.level('A', 'slow', 115)).toBeCloseTo(2.2, 0) // 4.3 dB/s
  })

  it('separates loud moments, typical level and background', () => {
    const e = new LevelEngine(SR)
    feed(e, sine(1000, 0.01, 8))
    feed(e, sine(1000, 0.1, 2))
    const s = e.stats('A', 'fast', 115)
    expect(s.l10).toBeCloseTo(92, 0)
    expect(s.l50).toBeCloseTo(72, 0)
    expect(s.l90).toBeCloseTo(72, 0)
    expect(s.avg).toBeGreaterThan(84)
  })

  it('computes doses, also when calibration changes afterwards', () => {
    const e = new LevelEngine(SR)
    feed(e, sine(1000, AMP, 10.5))
    const offset = 115 - LEVEL
    const [eu, niosh, osha] = e.stats('A', 'fast', offset + 88).doses
    const expected = (100 * 10) / 3600 / 4 // 88 dB is allowed for 4 hours
    expect(eu / expected).toBeCloseTo(1, 1)
    expect(niosh / expected).toBeCloseTo(1, 1)
    expect(osha).toBeCloseTo((100 * 10) / 3600 / (8 * Math.pow(2, 2 / 5)), 2)
    const quiet = e.stats('A', 'fast', offset + 75).doses
    expect(quiet[0]).toBeGreaterThan(0)
    expect(quiet.slice(1)).toEqual([0, 0])
  })

  it('does not let a stopped microphone or silence lower the minimum', () => {
    const e = new LevelEngine(SR)
    feed(e, sine(1000, AMP, 2))
    feed(e, silence(1))
    expect(e.hasSignal).toBe(true)
    feed(e, silence(3))
    expect(e.hasSignal).toBe(false)
    expect(e.level('A', 'fast', 115)).toBe(-Infinity)
    const measured = e.seconds
    feed(e, silence(2))
    expect(e.seconds).toBe(measured)
    feed(e, sine(1000, AMP, 2))
    expect(e.hasSignal).toBe(true)
    expect(e.stats('A', 'fast', 115).min).toBeCloseTo(LEVEL, 0)
  })

  it('continues after stop and start, also at another sample rate', () => {
    const e = new LevelEngine(SR)
    feed(e, sine(1000, AMP, 2.5))
    e.connect(16000)
    feed(e, sine(1000, AMP, 2.5, 16000), 10_000, 16000)
    expect(e.seconds).toBeCloseTo(4, 1)
    expect(e.stats('A', 'fast', 115).avg).toBeCloseTo(LEVEL, 1)
  })

  it('notices when the microphone is overloaded', () => {
    const e = new LevelEngine(SR)
    feed(e, sine(1000, 0.5, 1))
    expect(e.clippedAt).toBeNull()
    feed(e, sine(1000, 1, 1))
    expect(e.clippedAt).not.toBeNull()
  })

  it('keeps the whole measurement in the log by thinning it out', () => {
    const e = new LevelEngine(SR, 16)
    feed(e, sine(1000, 0.01, 6.5))
    feed(e, sine(1000, AMP, 6), 6500)
    const log = e.history('A', 'fast', 115)
    expect(log.length).toBeLessThanOrEqual(16)
    expect(log[0].t).toBeLessThan(2000)
    expect(log[log.length - 1].t).toBeGreaterThan(11_000)
    expect(log[0].db).toBeCloseTo(72, 0)
    expect(log[log.length - 1].db).toBeCloseTo(92, 0)
  })

  it('clears everything on reset', () => {
    const e = new LevelEngine(SR)
    feed(e, sine(1000, AMP, 2))
    e.reset()
    expect(e.seconds).toBe(0)
    expect(e.history('A', 'fast', 115)).toEqual([])
    expect(e.stats('A', 'fast', 115).avg).toBe(-Infinity)
  })
})
