/**
 * Time-domain A and C weighting (IEC 61672-1), run on every sample.
 *
 * The analogue curves are products of first-order sections, so the digital
 * filters are too. The bilinear transform is exact enough for the low poles.
 * The double pole at 12.2 kHz sits close to Nyquist, where that transform is
 * several dB off, so its section is matched to the analogue gain at DC and
 * Nyquist instead.
 */
const F1 = 20.598997
const F2 = 107.65265
const F3 = 737.86223
const F4 = 12194.217
const Z_CUTOFF = 5 // removes the DC offset some microphones have

/** y[n] = b0 x[n] + b1 x[n-1] - a1 y[n-1] */
export interface Section {
  b0: number
  b1: number
  a1: number
}

function highpass(f: number, sampleRate: number): Section {
  const k = Math.tan((Math.PI * f) / sampleRate)
  const b0 = 1 / (1 + k)
  return { b0, b1: -b0, a1: (k - 1) / (k + 1) }
}

function matchedLowpass(f: number, sampleRate: number): Section {
  const p = Math.exp((-2 * Math.PI * f) / sampleRate)
  const nyquistGain = 1 / Math.hypot(1, sampleRate / 2 / f)
  const b0 = (1 - p + nyquistGain * (1 + p)) / 2
  return { b0, b1: 1 - p - b0, a1: -p }
}

function gainAt(sections: Section[], f: number, sampleRate: number): number {
  const w = (2 * Math.PI * f) / sampleRate
  const c = Math.cos(w)
  const s = Math.sin(w)
  return sections.reduce(
    (g, { b0, b1, a1 }) => (g * Math.hypot(b0 + b1 * c, b1 * s)) / Math.hypot(1 + a1 * c, a1 * s),
    1,
  )
}

/** Filters one stream to A, C and Z at once. A is C followed by two more sections. */
export class WeightingFilter {
  private readonly c: Section[]
  private readonly a: Section[]
  private readonly z: Section
  private readonly gainC: number
  private readonly gainA: number
  private readonly x1 = new Float64Array(7)
  private readonly y1 = new Float64Array(7)
  outA = 0
  outC = 0
  outZ = 0

  constructor(sampleRate: number) {
    const lp = matchedLowpass(F4, sampleRate)
    const hp = highpass(F1, sampleRate)
    this.c = [hp, hp, lp, lp]
    this.a = [highpass(F2, sampleRate), highpass(F3, sampleRate)]
    this.z = highpass(Z_CUTOFF, sampleRate)
    this.gainC = 1 / gainAt(this.c, 1000, sampleRate)
    this.gainA = 1 / gainAt([...this.c, ...this.a], 1000, sampleRate)
  }

  private run(s: Section, i: number, x: number): number {
    const y = s.b0 * x + s.b1 * this.x1[i] - s.a1 * this.y1[i]
    this.x1[i] = x
    this.y1[i] = y
    return y
  }

  process(x: number): void {
    let v = x
    for (let i = 0; i < 4; i++) v = this.run(this.c[i], i, v)
    this.outC = v * this.gainC
    v = this.run(this.a[0], 4, v)
    v = this.run(this.a[1], 5, v)
    this.outA = v * this.gainA
    this.outZ = this.run(this.z, 6, x)
  }

  /** Denormal numbers after a loud sound would make silence slow to process. */
  flush(): void {
    for (let i = 0; i < 7; i++) if (Math.abs(this.y1[i]) < 1e-18) this.y1[i] = 0
  }
}
