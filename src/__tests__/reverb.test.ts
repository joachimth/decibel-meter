import { describe, it, expect } from 'vitest'
import {
  analyseImpulse,
  averageBands,
  ImpulseCapture,
  midReverbTime,
  octaveFilter,
  REVERB_BANDS,
  type ReverbResult,
} from '../lib/reverb'

function noiseSource(seed: number) {
  let s = seed
  const uniform = () => {
    // mulberry32
    s = (s + 0x6d2b79f5) | 0
    let t = Math.imul(s ^ (s >>> 15), 1 | s)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return (((t ^ (t >>> 14)) >>> 0) + 0.5) / 4294967296
  }
  return () => Math.sqrt(-2 * Math.log(uniform())) * Math.cos(2 * Math.PI * uniform())
}

/** Exponentially decaying noise with a known RT60, on top of steady background noise. */
function room(rt60: number, { rate = 48000, level = 0.3, background = 1e-5, seed = 1, lead = 2, second = 0 } = {}) {
  const rand = noiseSource(seed)
  const x = new Float32Array(Math.round(rate * (lead + Math.max(1.5, rt60 * 1.5) + 1)))
  for (let i = 0; i < x.length; i++) x[i] = background * rand()
  for (const [at, gain] of [[0, 1], [0.35, second]]) {
    const start = Math.round(rate * (lead + at))
    for (let i = start; i < x.length; i++) {
      x[i] += gain * level * rand() * Math.pow(10, (-3 * (i - start)) / rate / rt60)
    }
  }
  return x
}

function capture(x: Float32Array, rate = 48000) {
  const c = new ImpulseCapture(rate)
  for (let i = 0; i < x.length && c.phase !== 'done'; i += 2048) c.push(x.slice(i, i + 2048))
  return c
}

describe('reverberation time', () => {
  for (const rate of [48000, 44100]) {
    for (const rt60 of [0.3, 0.6, 1.2, 3]) {
      it(`finds ${rt60} s at ${rate} Hz`, () => {
        const c = capture(room(rt60, { rate }), rate)
        expect(c.phase).toBe('done')
        const { bands, clipped } = analyseImpulse(c.recording())
        expect(clipped).toBe(false)
        for (const b of bands) {
          expect(b.rt60, `${b.freq} Hz`).not.toBeNull()
          // Random noise gives real scatter in the narrow low bands
          const tolerance = b.freq < 500 ? 0.2 : 0.1
          expect(Math.abs(b.rt60! / rt60 - 1), `${b.freq} Hz: ${b.rt60}`).toBeLessThan(tolerance)
        }
      })
    }
  }

  it('is not biased by background noise', () => {
    const values = Array.from({ length: 10 }, (_, i) => {
      const { bands } = analyseImpulse(capture(room(0.8, { background: 0.003, seed: i + 1 })).recording())
      return midReverbTime(bands)
    })
    expect(values.every((v) => v !== null)).toBe(true)
    expect(Math.abs(values.reduce<number>((a, b) => a + b!, 0) / 10 / 0.8 - 1)).toBeLessThan(0.04)
  })

  it('gives no number when the decay drowns in noise', () => {
    const { bands } = analyseImpulse({ samples: room(0.8, { background: 0.03 }), onset: 96000, sampleRate: 48000 })
    expect(bands.every((b) => b.rt60 === null)).toBe(true)
  })

  it('gives no number when another sound interrupts the decay', () => {
    const { bands } = analyseImpulse(capture(room(0.3, { second: 0.2 })).recording())
    expect(midReverbTime(bands)).toBeNull()
  })

  it('reports an overloaded microphone', () => {
    const x = room(0.6, { level: 1 }).map((v) => Math.max(-1, Math.min(1, v)))
    expect(analyseImpulse(capture(x).recording()).clipped).toBe(true)
  })

  it('skips bands above the range of a low sample rate', () => {
    const { bands } = analyseImpulse(capture(room(0.6, { rate: 8000 }), 8000).recording())
    expect(bands[5].rt60).toBeNull()
    expect(bands[3].rt60).not.toBeNull()
  })
})

describe('octaveFilter', () => {
  it('passes its own band and rejects the others', () => {
    const tone = Float32Array.from({ length: 48000 }, (_, i) => Math.sin((2 * Math.PI * 1000 * i) / 48000))
    const level = (f: number) => {
      const y = octaveFilter(tone, f, 48000).slice(24000)
      return 10 * Math.log10(y.reduce((a, v) => a + v * v, 0) / y.length / 0.5)
    }
    expect(Math.abs(level(1000))).toBeLessThan(1)
    expect(level(500)).toBeLessThan(-10)
    expect(level(4000)).toBeLessThan(-30)
  })
})

describe('ImpulseCapture', () => {
  it('ignores the tap on the button and keeps waiting without a clap', () => {
    const x = room(0.05, { lead: 0.1 })
    const c = capture(x)
    expect(c.phase).toBe('ready')
  })

  it('does not trigger on digital silence', () => {
    expect(capture(new Float32Array(48000 * 3)).phase).toBe('ready')
  })
})

describe('averageBands', () => {
  it('averages the claps that gave a value', () => {
    const result = (rt60: number | null): ReverbResult => ({
      clipped: false,
      bands: REVERB_BANDS.map((freq) => ({ freq, rt60, method: rt60 === null ? null : 'T30', decay: [] })),
    })
    const avg = averageBands([result(0.4), result(null), result(0.6)])
    expect(avg[0].rt60).toBeCloseTo(0.5)
    expect(avg[0].count).toBe(2)
    expect(midReverbTime(avg)).toBeCloseTo(0.5)
    expect(midReverbTime(averageBands([]))).toBeNull()
  })
})
