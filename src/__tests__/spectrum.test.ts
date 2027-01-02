import { describe, it, expect } from 'vitest'
import {
  AverageSpectrum,
  BAND_LABELS,
  bandEdge,
  holdPeaks,
  nextScale,
  releaseBands,
  SPECTRUM_BANDS,
  SpectrumAnalyser,
} from '../lib/spectrum'
import { cWeightDb } from '../lib/db'

/** An analyser that has just heard a sine, with optional noise. */
function hear(freq: number, amplitude: number, sampleRate: number, noise = 0) {
  const a = new SpectrumAnalyser(sampleRate)
  let seed = 1
  const random = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1
  a.push(
    Float32Array.from(
      { length: 20000 },
      (_, i) => amplitude * Math.sin((2 * Math.PI * freq * i) / sampleRate) + noise * random(),
    ),
  )
  return a
}

const totalDb = (bands: Float32Array) =>
  10 * Math.log10(bands.reduce((sum, db) => sum + Math.pow(10, db / 10), 0))

describe('bandEdge', () => {
  it('places every nominal frequency inside its band', () => {
    BAND_LABELS.forEach((f, i) => {
      expect(bandEdge(i)).toBeLessThan(f)
      expect(bandEdge(i + 1)).toBeGreaterThan(f)
    })
  })
})

describe('SpectrumAnalyser', () => {
  for (const sampleRate of [48000, 44100, 16000]) {
    for (const freq of [50, 200, 1000, 5000]) {
      it(`puts a ${freq} Hz tone in the right band at ${sampleRate} Hz`, () => {
        const bands = hear(freq, 0.1, sampleRate).bands('Z', 115)
        expect(BAND_LABELS[bands.indexOf(Math.max(...bands))]).toBe(freq)
        expect(totalDb(bands)).toBeCloseTo(92, 1) // the bands add up to the level
      })
    }
  }

  it('applies the frequency weighting', () => {
    const a = hear(8000, 0.1, 48000)
    expect(totalDb(a.bands('C', 115)) - totalDb(a.bands('Z', 115))).toBeCloseTo(cWeightDb(8000), 1)
  })

  it('leaves bands above Nyquist empty', () => {
    const bands = hear(1000, 0.1, 16000).bands('Z', 115)
    expect(bands).toHaveLength(SPECTRUM_BANDS)
    expect(bands[SPECTRUM_BANDS - 1]).toBe(-Infinity)
  })

  it('finds the exact frequency and level of a tone', () => {
    for (const freq of [63.4, 440, 1234.5, 7000]) {
      const tone = hear(freq, 0.1, 48000, 0.005).tone('Z', 115)
      expect(Math.abs(tone!.freq - freq)).toBeLessThan(0.5)
      expect(tone!.db).toBeCloseTo(92, 0)
    }
  })

  it('reports no tone in noise or silence', () => {
    expect(hear(1000, 0, 48000, 0.1).tone('A', 115)).toBeNull()
    expect(hear(1000, 0, 48000).tone('A', 115)).toBeNull()
  })
})

describe('AverageSpectrum', () => {
  it('averages by energy over the whole measurement', () => {
    const average = new AverageSpectrum()
    expect(average.levels('Z', 115)).toBeNull()
    const loud = hear(1000, 0.1, 48000)
    const quiet = hear(1000, 0.001, 48000)
    for (let i = 0; i < 10; i++) average.add(i < 5 ? loud : quiet, 8192)
    const levels = average.levels('Z', 115)!
    expect(levels[BAND_LABELS.indexOf(1000)]).toBeCloseTo(92 - 3, 1)
    average.reset()
    expect(average.levels('Z', 115)).toBeNull()
  })
})

describe('holdPeaks', () => {
  const all = (db: number) => new Float32Array(SPECTRUM_BANDS).fill(db)

  it('holds the top for two seconds, then lets it fall', () => {
    let p = holdPeaks(null, all(70), 0.1)
    for (let i = 0; i < 19; i++) p = holdPeaks(p, all(20), 0.1)
    expect(p.db[3]).toBe(70)
    for (let i = 0; i < 10; i++) p = holdPeaks(p, all(20), 0.1)
    expect(p.db[3]).toBeLessThan(50)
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
