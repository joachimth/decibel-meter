/**
 * Reverberation time from an impulse (a hand clap or a popping balloon).
 *
 * Follows the method of ISO 3382-2: octave-band filtering, backward
 * integration of the squared impulse response (Schroeder), and a straight-line
 * fit over 30 dB (T30) or 20 dB (T20) of the decay, extrapolated to 60 dB.
 */

export const REVERB_BANDS = [125, 250, 500, 1000, 2000, 4000] as const

export type ReverbMethod = 'T30' | 'T20'

export interface DecayPoint {
  t: number // seconds after the impulse
  db: number // level relative to the start of the decay
}

export interface ReverbBand {
  freq: number
  rt60: number | null // seconds, null when the decay could not be measured
  method: ReverbMethod | null
  decay: DecayPoint[] // Schroeder curve
}

export interface ReverbResult {
  bands: ReverbBand[]
  clipped: boolean // the microphone was overloaded
}

/** A captured impulse. Samples before `onset` are background noise. */
export interface ImpulseRecording {
  samples: Float32Array
  onset: number
  sampleRate: number
}

const FIT_START_DB = -5
const FITS: { method: ReverbMethod; endDb: number }[] = [
  { method: 'T30', endDb: -35 },
  { method: 'T20', endDb: -25 },
]
const NOISE_MARGIN_DB = 10 // the fit must end this far above the noise
// Below this the decay is not a straight line (echo, talking, rattle). Narrow
// low bands fluctuate more by nature.
const minR2 = (freq: number) => (freq < 500 ? 0.96 : 0.98)
const CLIP_LEVEL = 0.99
const CLIP_SAMPLES = 8
const DECAY_STEP_S = 0.01
const BUTTERWORTH4_Q = [0.5412, 1.3066]

/** Second-order high-pass or low-pass (RBJ cookbook), applied in place. */
function biquad(x: Float32Array, type: 'highpass' | 'lowpass', freq: number, q: number, sampleRate: number) {
  const w = (2 * Math.PI * freq) / sampleRate
  const cos = Math.cos(w)
  const alpha = Math.sin(w) / (2 * q)
  const a0 = 1 + alpha
  const sign = type === 'highpass' ? 1 : -1
  const b0 = (1 + sign * cos) / 2 / a0
  const b1 = (-sign * (1 + sign * cos)) / a0
  const a1 = (-2 * cos) / a0
  const a2 = (1 - alpha) / a0
  let z1 = 0
  let z2 = 0
  for (let i = 0; i < x.length; i++) {
    const input = x[i]
    const y = b0 * input + z1
    z1 = b1 * input - a1 * y + z2
    z2 = b0 * input - a2 * y
    x[i] = y
  }
}

export function octaveFilter(samples: Float32Array, freq: number, sampleRate: number): Float32Array {
  const out = Float32Array.from(samples)
  for (const q of BUTTERWORTH4_Q) {
    biquad(out, 'highpass', freq / Math.SQRT2, q, sampleRate)
    biquad(out, 'lowpass', freq * Math.SQRT2, q, sampleRate)
  }
  return out
}

/** Least-squares line through (x, y). */
function fitLine(x: number[], y: number[]) {
  const n = x.length
  const mx = x.reduce((a, b) => a + b, 0) / n
  const my = y.reduce((a, b) => a + b, 0) / n
  let sxx = 0
  let sxy = 0
  let syy = 0
  for (let i = 0; i < n; i++) {
    sxx += (x[i] - mx) ** 2
    sxy += (x[i] - mx) * (y[i] - my)
    syy += (y[i] - my) ** 2
  }
  const slope = sxy / sxx
  return { slope, intercept: my - slope * mx, r2: syy > 0 ? (sxy * sxy) / (sxx * syy) : 0 }
}

function meanPower(x: Float32Array, from: number, to: number): number {
  let sum = 0
  for (let i = from; i < to; i++) sum += x[i] * x[i]
  return to > from ? sum / (to - from) : 0
}

function analyseBand(rec: ImpulseRecording, freq: number): ReverbBand {
  const { samples, onset, sampleRate } = rec
  const none: ReverbBand = { freq, rt60: null, method: null, decay: [] }
  if (freq * Math.SQRT2 > sampleRate * 0.45) return none

  const x = octaveFilter(samples, freq, sampleRate)
  const n = x.length
  // Leave out the filter's own start-up. The background may also have risen
  // since the impulse, so use the louder of before and after.
  const settle = Math.min(onset >> 1, Math.round(sampleRate * 0.1))
  const guard = Math.round(sampleRate * 0.02)
  const noise = Math.max(
    meanPower(x, settle, onset - guard),
    meanPower(x, n - Math.round((n - onset) * 0.1), n),
    1e-14,
  )

  // Smoothed envelope, to find where the decay disappears into the noise
  const hop = Math.round(sampleRate * (freq < 500 ? 0.02 : 0.01))
  const env: number[] = []
  for (let i = onset; i + hop <= n; i += hop) env.push(10 * Math.log10(meanPower(x, i, i + hop) + 1e-20))
  const noiseDb = 10 * Math.log10(noise)
  const top = env.indexOf(Math.max(...env))
  let last = top
  while (last < env.length && env[last] > noiseDb + NOISE_MARGIN_DB) last++
  if (last - top < 3) return none
  const envT = env.slice(top, last).map((_, i) => ((top + i + 0.5) * hop) / sampleRate)
  const envFit = fitLine(envT, env.slice(top, last))
  if (envFit.slope >= 0) return none
  const crossing = (noiseDb - envFit.intercept) / envFit.slope
  const end = Math.min(n, Math.max(onset + last * hop, onset + Math.round(crossing * sampleRate)))

  // Backward integration with the noise subtracted. The part of the decay that
  // is hidden by noise is added as the tail of an exponential decay.
  const endPower = Math.pow(10, (envFit.intercept + (envFit.slope * (end - onset)) / sampleRate) / 10)
  let energy = (endPower * sampleRate * 10) / (Math.LN10 * -envFit.slope)
  const step = Math.max(1, Math.round(sampleRate * 0.001))
  const t: number[] = []
  const e: number[] = []
  for (let i = end - 1; i >= onset; i--) {
    energy += x[i] * x[i] - noise
    if ((i - onset) % step === 0) {
      t.push((i - onset) / sampleRate)
      e.push(energy)
    }
  }
  t.reverse()
  e.reverse()
  const total = e[0]
  if (!(total > 0)) return none
  const db = e.map((v) => (v > 0 ? 10 * Math.log10(v / total) : -Infinity))
  const every = Math.round(DECAY_STEP_S * 1000)
  const decay = t
    .map((time, i) => ({ t: time, db: db[i] }))
    .filter((p, i) => i % every === 0 && p.db > -Infinity)

  for (const { method, endDb } of FITS) {
    const from = db.findIndex((v) => v <= FIT_START_DB)
    const to = db.findIndex((v) => v <= endDb)
    if (from < 0 || to - from < 5) continue
    const fit = fitLine(t.slice(from, to), db.slice(from, to))
    if (fit.slope >= 0) continue
    // Power of the reverberation itself where the fit ends
    const decayPower = (total * Math.pow(10, endDb / 10) * Math.LN10 * -fit.slope) / 10 / sampleRate
    if (10 * Math.log10(decayPower / noise) < NOISE_MARGIN_DB) continue
    if (fit.r2 < minR2(freq)) continue
    return { freq, rt60: -60 / fit.slope, method, decay }
  }
  return { ...none, decay }
}

export function analyseImpulse(rec: ImpulseRecording): ReverbResult {
  let over = 0
  for (const v of rec.samples) if (Math.abs(v) >= CLIP_LEVEL) over++
  return {
    bands: REVERB_BANDS.map((f) => analyseBand(rec, f)),
    clipped: over >= CLIP_SAMPLES,
  }
}

const mean = (v: number[]) => v.reduce((a, b) => a + b, 0) / v.length

export interface ReverbAverage {
  freq: number
  rt60: number | null
  count: number // number of impulses behind the value
}

/** Average each band over several impulses. */
export function averageBands(results: ReverbResult[]): ReverbAverage[] {
  return REVERB_BANDS.map((freq, i) => {
    const values = results.map((r) => r.bands[i].rt60).filter((v): v is number => v !== null)
    return { freq, rt60: values.length > 0 ? mean(values) : null, count: values.length }
  })
}

/** The usual single number: the mean of the 500 Hz and 1 kHz bands. */
export function midReverbTime(bands: { freq: number; rt60: number | null }[]): number | null {
  const values = bands.filter((b) => b.freq === 500 || b.freq === 1000).map((b) => b.rt60)
  return values.length === 2 && values[0] !== null && values[1] !== null ? (values[0] + values[1]) / 2 : null
}

export function describeReverb(rt60: number): string {
  if (rt60 < 0.3) return 'Very dry, like a recording studio'
  if (rt60 < 0.6) return 'Well damped, speech is easy to follow'
  if (rt60 < 1) return 'Lively, a bit hard for conversation'
  if (rt60 < 2) return 'Echoey, speech gets blurred'
  return 'Very long, like a church or large hall'
}

export type CapturePhase = 'settling' | 'ready' | 'recording' | 'done'

const SKIP_S = 0.4 // the tap on the button
const NOISE_S = 1
const PRE_S = 0.6 // background noise kept before the impulse
const BLOCK_S = 0.005
const TRIGGER_DB = 25
const TRIGGER_FLOOR = 1e-7 // -70 dBFS, so a silent input does not trigger on nothing
const END_MARGIN_DB = 3
const END_WINDOW_S = 0.4
const MIN_RECORD_S = 1
const MAX_RECORD_S = 12

/**
 * Watches the microphone for an impulse and records its decay.
 * Feed it consecutive chunks of samples with push().
 */
export class ImpulseCapture {
  phase: CapturePhase = 'settling'
  private chunks: Float32Array[] = []
  private firstSample = 0 // stream position of chunks[0]
  private position = 0
  private onset = 0
  private blockSum = 0
  private blockCount = 0
  private blocks: number[] = [] // recent block powers, above 500 Hz
  private noise = 0
  private hp = { x1: 0, y1: 0 }
  private readonly hpCoeff: number
  private readonly blockSize: number

  constructor(private readonly sampleRate: number) {
    this.blockSize = Math.round(sampleRate * BLOCK_S)
    this.hpCoeff = Math.exp((-2 * Math.PI * 500) / sampleRate)
  }

  push(chunk: Float32Array): void {
    if (this.phase === 'done') return
    this.chunks.push(chunk)
    for (const v of chunk) {
      // Rumble must not hide the clap, so detection ignores low frequencies
      const y = this.hpCoeff * (this.hp.y1 + v - this.hp.x1)
      this.hp.x1 = v
      this.hp.y1 = y
      this.blockSum += y * y
      this.position++
      if (++this.blockCount === this.blockSize) {
        this.onBlock(this.blockSum / this.blockSize)
        this.blockSum = this.blockCount = 0
        if (this.isDone()) return // the rest of the chunk is not needed
      }
    }
    // While waiting, keep only what is needed before the impulse
    if (this.phase !== 'recording') {
      const keep = PRE_S * this.sampleRate
      while (this.chunks.length > 1 && this.position - this.firstSample - this.chunks[0].length > keep) {
        this.firstSample += this.chunks.shift()!.length
      }
    }
  }

  private isDone() {
    return this.phase === 'done'
  }

  private onBlock(power: number) {
    const seconds = this.position / this.sampleRate
    if (seconds < SKIP_S) return
    this.blocks.push(power)

    if (this.phase === 'recording') {
      const recorded = (this.position - this.onset) / this.sampleRate
      const recent = mean(this.blocks.slice(-Math.round(END_WINDOW_S / BLOCK_S)))
      const quiet = recent <= Math.max(this.noise * Math.pow(10, END_MARGIN_DB / 10), 1e-12)
      if (recorded >= MAX_RECORD_S || (recorded >= MIN_RECORD_S && quiet)) this.phase = 'done'
      return
    }

    const noiseBlocks = Math.round(NOISE_S / BLOCK_S)
    if (this.phase === 'ready' && power > Math.max(this.noise * Math.pow(10, TRIGGER_DB / 10), TRIGGER_FLOOR)) {
      this.phase = 'recording'
      this.onset = this.position - 2 * this.blockSize // the impulse may start late in the previous block
      this.blocks = []
      return
    }
    if (this.blocks.length > noiseBlocks) this.blocks.shift()
    if (this.blocks.length === noiseBlocks) {
      // The median ignores a single cough or click
      this.noise = [...this.blocks].sort((a, b) => a - b)[noiseBlocks >> 1]
      this.phase = 'ready'
    }
  }

  recording(): ImpulseRecording {
    const samples = new Float32Array(this.position - this.firstSample)
    let offset = 0
    for (const c of this.chunks) {
      samples.set(c.subarray(0, samples.length - offset), offset)
      offset += c.length
    }
    return { samples, onset: this.onset - this.firstSample, sampleRate: this.sampleRate }
  }
}
