import { describe, it, expect } from 'vitest'
import { bandEdge, computeBands, nextScale, releaseBands, SPECTRUM_BANDS } from '../lib/spectrum'
import { cWeightDb } from '../lib/db'

/** What AnalyserNode returns for a sine: Blackman window, then |X| / N in dB. */
function analyse(freq: number, amplitude: number, sampleRate: number, n = 4096): Float32Array {
  const out = new Float32Array(n / 2)
  const x = Array.from({ length: n }, (_, i) => {
    const w = 0.42 - 0.5 * Math.cos((2 * Math.PI * i) / n) + 0.08 * Math.cos((4 * Math.PI * i) / n)
    return w * amplitude * Math.sin((2 * Math.PI * freq * i) / sampleRate)
  })
  const center = Math.round((freq * n) / sampleRate)
  out.fill(-Infinity)
  for (let k = Math.max(0, center - 8); k <= Math.min(n / 2 - 1, center + 8); k++) {
    let re = 0
    let im = 0
    for (let i = 0; i < n; i++) {
      re += x[i] * Math.cos((2 * Math.PI * k * i) / n)
      im -= x[i] * Math.sin((2 * Math.PI * k * i) / n)
    }
    out[k] = 20 * Math.log10(Math.hypot(re, im) / n)
  }
  return out
}

const totalDb = (bands: Float32Array) =>
  10 * Math.log10(bands.reduce((sum, db) => sum + Math.pow(10, db / 10), 0))

describe('computeBands', () => {
  for (const sampleRate of [48000, 44100, 16000]) {
    for (const freq of [200, 1000, 5000]) {
      it(`puts a ${freq} Hz tone in the right band at ${sampleRate} Hz`, () => {
        const bands = computeBands(analyse(freq, 0.1, sampleRate), sampleRate, 'Z', 115)
        const loudest = bands.indexOf(Math.max(...bands))
        expect(bandEdge(loudest)).toBeLessThanOrEqual(freq * 1.05)
        expect(bandEdge(loudest + 1)).toBeGreaterThanOrEqual(freq * 0.95)
      })
    }
  }

  it('adds up to the level of the signal', () => {
    // Amplitude 0.1 is RMS 0.0707, 23 dB below full scale
    expect(totalDb(computeBands(analyse(1000, 0.1, 48000), 48000, 'Z', 115))).toBeCloseTo(92, 1)
  })

  it('applies the frequency weighting', () => {
    const data = analyse(8000, 0.1, 48000)
    const z = totalDb(computeBands(data, 48000, 'Z', 115))
    const c = totalDb(computeBands(data, 48000, 'C', 115))
    expect(c - z).toBeCloseTo(cWeightDb(8000), 0)
  })

  it('leaves bands above Nyquist empty', () => {
    const bands = computeBands(new Float32Array(2048).fill(-60), 16000, 'Z', 115)
    expect(bands).toHaveLength(SPECTRUM_BANDS)
    expect(bands[SPECTRUM_BANDS - 1]).toBe(-Infinity)
  })
})

describe('nextScale', () => {
  const bands = (db: number) => new Float32Array([-Infinity, db])

  it('keeps quiet rooms and silence on the base scale', () => {
    expect(nextScale(null, bands(8), 80, 0).top).toBe(60)
    expect(nextScale(null, null, 80, 0).top).toBe(60)
    expect(nextScale(null, bands(-Infinity), 80, 0).top).toBe(60)
  })

  it('makes room for a loud sound at once', () => {
    expect(nextScale({ top: 60, neededAt: 0 }, bands(93), 80, 16).top).toBe(100)
  })

  it('holds the scale, then steps back down to the base', () => {
    let s = nextScale(null, bands(93), 80, 0)
    s = nextScale(s, bands(20), 80, 2000)
    expect(s.top).toBe(100)
    s = nextScale(s, bands(20), 80, 3100)
    expect(s.top).toBe(90)
    for (let t = 3200; t < 20000; t += 100) s = nextScale(s, bands(20), 80, t)
    expect(s.top).toBe(60)
  })

  it('follows a change of the range setting', () => {
    expect(nextScale({ top: 60, neededAt: 0 }, bands(8), 120, 16).top).toBe(100)
  })
})

describe('releaseBands', () => {
  const all = (db: number) => new Float32Array(SPECTRUM_BANDS).fill(db)

  it('rises at once', () => {
    expect(releaseBands(all(20), all(70), 0.016)[5]).toBe(70)
  })

  it('falls steadily through a gap in the signal', () => {
    expect(releaseBands(all(50), null, 0.1)[5]).toBeCloseTo(47, 3)
    expect(releaseBands(all(50), all(-Infinity), 0.5)[5]).toBeCloseTo(35, 3)
  })

  it('stops at the current level', () => {
    expect(releaseBands(all(50), all(49), 1)[5]).toBe(49)
  })

  it('handles the first frame without a signal', () => {
    expect(releaseBands(null, null, 0.016)[0]).toBe(-Infinity)
  })
})
