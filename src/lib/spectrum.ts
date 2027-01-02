import type { Weighting } from '../types'
import { getWeightingFunc } from './db'
import { PowerSpectrum } from './fft'

/** Third-octave bands as in IEC 61260, 20 Hz to 20 kHz. */
export const BAND_LABELS = [
  20, 25, 31.5, 40, 50, 63, 80, 100, 125, 160, 200, 250, 315, 400, 500, 630, 800, 1000, 1250, 1600, 2000, 2500, 3150,
  4000, 5000, 6300, 8000, 10000, 12500, 16000, 20000,
]
export const SPECTRUM_BANDS = BAND_LABELS.length

/** Lower edge of a band. Edge `SPECTRUM_BANDS` is the top of the display. */
export function bandEdge(i: number): number {
  return 1000 * Math.pow(10, (i - 17) / 10 - 0.05)
}

const LONG_FFT = 16384 // separates the low bands
const SHORT_FFT = 4096 // follows quick sounds in the high bands
const SPLIT_BAND = 15 // 630 Hz and up use the short block

export interface Tone {
  freq: number
  db: number
}

export class SpectrumAnalyser {
  private ring = new Float32Array(LONG_FFT)
  private pos = 0
  private long = new PowerSpectrum(LONG_FFT)
  private short = new PowerSpectrum(SHORT_FFT)
  private stale = true

  private heard = 0
  private weights = new Map<string, Float64Array>()

  constructor(private readonly sampleRate: number) {}

  /** False until the buffer holds enough sound for a true result. */
  get ready(): boolean {
    return this.heard >= LONG_FFT
  }

  /** Weighting of every bin as a power factor. Worked out once. */
  private binWeights(weighting: Weighting, size: number): Float64Array {
    const key = `${weighting}${size}`
    let factors = this.weights.get(key)
    if (!factors) {
      const weightDb = getWeightingFunc(weighting)
      factors = Float64Array.from({ length: size / 2 }, (_, b) =>
        b === 0 ? 0 : Math.pow(10, weightDb((b * this.sampleRate) / size) / 10),
      )
      this.weights.set(key, factors)
    }
    return factors
  }

  push(samples: Float32Array): void {
    for (let i = 0; i < samples.length; i++) {
      this.ring[this.pos] = samples[i]
      this.pos = (this.pos + 1) % LONG_FFT
    }
    this.heard += samples.length
    this.stale = true
  }

  private update(): void {
    if (!this.stale) return
    this.long.compute(this.ring, this.pos)
    this.short.compute(this.ring, this.pos)
    this.stale = false
  }

  /**
   * Weighted level of each band in dB. Each bin is spread evenly over its
   * width, so no energy is counted twice and the bands add up to the overall
   * level. Bands above Nyquist are -Infinity.
   */
  bands(weighting: Weighting, offsetDb: number): Float32Array {
    this.update()
    const out = new Float32Array(SPECTRUM_BANDS)
    for (let i = 0; i < SPECTRUM_BANDS; i++) {
      const { bins, size } = i < SPLIT_BAND ? this.long : this.short
      const width = this.sampleRate / size
      const weight = this.binWeights(weighting, size)
      const lo = bandEdge(i) / width
      const hi = bandEdge(i + 1) / width
      let power = 0
      for (let b = Math.max(1, Math.round(lo)); b <= Math.min(bins.length - 1, Math.round(hi)); b++) {
        const share = Math.min(hi, b + 0.5) - Math.max(lo, b - 0.5)
        if (share > 0) power += share * bins[b] * weight[b]
      }
      out[i] = power > 0 ? 10 * Math.log10(power) + offsetDb : -Infinity
    }
    return out
  }

  /** The strongest single frequency, or null when the sound has no clear tone. */
  tone(weighting: Weighting, offsetDb: number): Tone | null {
    this.update()
    const { bins, size } = this.long
    const width = this.sampleRate / size
    const weight = this.binWeights(weighting, size)
    const weighted = (b: number) => bins[b] * weight[b]
    const last = Math.min(bins.length - 3, Math.floor(20000 / width))
    let best = 0
    let bestPower = 0
    for (let b = Math.ceil(20 / width); b <= last; b++) {
      const p = weighted(b)
      if (p > bestPower) {
        best = b
        bestPower = p
      }
    }
    if (best < 3) return null

    // A tone stands well above the sound right around it
    const reach = Math.max(8, Math.round(best * 0.1))
    let around = 0
    let count = 0
    for (let b = Math.max(1, best - reach); b <= Math.min(last, best + reach); b++) {
      if (Math.abs(b - best) <= 3) continue
      around += bins[b]
      count++
    }
    if (count === 0 || bins[best] < TONE_RATIO * (around / count)) return null

    const [l, m, r] = [best - 1, best, best + 1].map((b) => Math.log(bins[b] + 1e-30))
    const shift = l - 2 * m + r === 0 ? 0 : (0.5 * (l - r)) / (l - 2 * m + r)
    let power = 0
    for (let b = best - 2; b <= best + 2; b++) power += weighted(b)
    return { freq: (best + shift) * width, db: 10 * Math.log10(power) + offsetDb }
  }
}

/** Average level of each band over a whole measurement, in all weightings. */
export class AverageSpectrum {
  private sums: Record<Weighting, Float64Array> = AverageSpectrum.empty()
  private count = 0
  private waiting = 0

  private static empty() {
    return {
      A: new Float64Array(SPECTRUM_BANDS),
      C: new Float64Array(SPECTRUM_BANDS),
      Z: new Float64Array(SPECTRUM_BANDS),
    }
  }

  /** Call after every chunk of sound. Blocks overlap by half, so all sound counts about equally. */
  add(analyser: SpectrumAnalyser, newSamples: number): void {
    this.waiting += newSamples
    if (!analyser.ready || this.waiting < LONG_FFT / 2) return
    this.waiting = 0
    this.count++
    for (const w of ['A', 'C', 'Z'] as const) {
      analyser.bands(w, 0).forEach((db, i) => {
        this.sums[w][i] += Math.pow(10, db / 10)
      })
    }
  }

  reset(): void {
    this.sums = AverageSpectrum.empty()
    this.count = this.waiting = 0
  }

  /** Level per band in dB, or null before there is a result. */
  levels(weighting: Weighting, offsetDb: number): number[] | null {
    if (this.count === 0) return null
    return Array.from(this.sums[weighting], (p) => (p > 0 ? 10 * Math.log10(p / this.count) + offsetDb : -Infinity))
  }
}

const TONE_RATIO = 30 // about 15 dB

/**
 * Bottom of the scale. It never moves, so a loud sound cannot push quiet bands
 * out of view. Bands in a quiet room sit around 0 dB.
 */
export const SPECTRUM_FLOOR = -20
const SCALE_STEP = 10
const SCALE_HOLD_MS = 3000
const RELEASE_DB_PER_S = 30
const PEAK_HOLD_S = 2

/**
 * Meter ballistics: bars rise at once and fall at a steady rate. A gap in the
 * microphone signal then looks like a short dip, not a frozen or empty graph.
 */
export function releaseBands(
  shown: Float32Array | null,
  bands: Float32Array | null,
  dt: number,
): Float32Array {
  const out = new Float32Array(SPECTRUM_BANDS)
  for (let i = 0; i < SPECTRUM_BANDS; i++) {
    out[i] = Math.max(bands?.[i] ?? -Infinity, (shown?.[i] ?? -Infinity) - RELEASE_DB_PER_S * dt)
  }
  return out
}

export interface BandPeaks {
  db: Float32Array
  age: Float32Array // seconds
}

/** Marks that stay at the highest level of each band for a moment, then fall. */
export function holdPeaks(prev: BandPeaks | null, shown: Float32Array, dt: number): BandPeaks {
  const db = new Float32Array(SPECTRUM_BANDS)
  const age = new Float32Array(SPECTRUM_BANDS)
  for (let i = 0; i < SPECTRUM_BANDS; i++) {
    const held = prev?.db[i] ?? -Infinity
    age[i] = (prev?.age[i] ?? 0) + dt
    db[i] = age[i] > PEAK_HOLD_S ? held - RELEASE_DB_PER_S * dt : held
    if (shown[i] >= db[i]) {
      db[i] = shown[i]
      age[i] = 0
    }
  }
  return { db, age }
}

export interface SpectrumScale {
  top: number
  /** Last time the current top was needed */
  neededAt: number
}

/**
 * Pick the top of the dB scale so the loudest band always fits. It goes up at
 * once, and comes down a step at a time when it has not been needed for a while.
 */
export function nextScale(
  prev: SpectrumScale | null,
  bands: Float32Array | null,
  dynamicRange: number,
  now: number,
): SpectrumScale {
  const base = SPECTRUM_FLOOR + dynamicRange
  const loudest = bands ? Math.max(...bands) : -Infinity
  const wanted = Math.max(base, Math.ceil(loudest / SCALE_STEP) * SCALE_STEP)
  if (!prev || wanted >= prev.top) return { top: wanted, neededAt: now }
  if (prev.top <= base) return { top: base, neededAt: now } // range setting changed
  if (now - prev.neededAt < SCALE_HOLD_MS) return prev
  return { top: Math.max(wanted, prev.top - SCALE_STEP), neededAt: now }
}
