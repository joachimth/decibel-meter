import { describe, it, expect } from 'vitest'
import { aWeightDb, cWeightDb, zWeightDb, getWeightingFunc } from '../lib/db'
import type { Weighting } from '../types'

describe('aWeightDb', () => {
  it('is approximately 0 dB at 1000 Hz (reference)', () => {
    expect(aWeightDb(1000)).toBeCloseTo(0, 1)
  })

  it('is approximately -19 dB at 100 Hz', () => {
    // Standard A-weighting at 100 Hz is about -19.1 dB
    expect(aWeightDb(100)).toBeCloseTo(-19.1, 0)
  })

  it('is approximately -2.5 dB at 10000 Hz', () => {
    expect(aWeightDb(10000)).toBeCloseTo(-2.5, 0)
  })

  it('is positive around 2-3 kHz (ear sensitivity peak)', () => {
    expect(aWeightDb(2500)).toBeGreaterThan(0)
  })

  it('heavily attenuates very low frequencies', () => {
    expect(aWeightDb(20)).toBeLessThan(-30)
    expect(aWeightDb(10)).toBeLessThan(-70)
  })

  it('attenuates very high frequencies', () => {
    expect(aWeightDb(20000)).toBeLessThan(-9)
  })

  it('returns -1000 for zero frequency', () => {
    expect(aWeightDb(0)).toBe(-1000)
  })
})

describe('cWeightDb', () => {
  it('is approximately 0 dB at 1000 Hz', () => {
    expect(cWeightDb(1000)).toBeCloseTo(0, 1)
  })

  it('is flatter than A-weighting at low frequencies', () => {
    // C-weighting at 100 Hz is about -0.2 dB (vs -19 for A)
    expect(cWeightDb(100)).toBeGreaterThan(-1)
  })

  it('attenuates very low frequencies less than A-weighting', () => {
    expect(cWeightDb(20)).toBeGreaterThan(aWeightDb(20))
  })
})

describe('zWeightDb', () => {
  it('returns 0 for all frequencies', () => {
    expect(zWeightDb(20)).toBe(0)
    expect(zWeightDb(1000)).toBe(0)
    expect(zWeightDb(20000)).toBe(0)
  })
})

describe('getWeightingFunc', () => {
  it('returns the correct function for each weighting type', () => {
    expect(getWeightingFunc('A')(1000)).toBeCloseTo(0, 1)
    expect(getWeightingFunc('C')(1000)).toBeCloseTo(0, 1)
    expect(getWeightingFunc('Z')(1000)).toBe(0)
  })

  it('A-weighting function attenuates low frequencies', () => {
    const fn = getWeightingFunc('A' as Weighting)
    expect(fn(100)).toBeLessThan(fn(1000))
  })
})
