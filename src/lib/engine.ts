import type { HistorySample, MeterStats, ResponseTime, Weighting } from '../types'
import { WeightingFilter } from './filters'
import { computeDose, DOSE_STANDARDS } from './reference'

/**
 * The measuring engine. Every microphone sample goes through the weighting
 * filters, so short sounds are never missed between two screen updates.
 *
 * A, C and Z, each with fast, slow and impulse response, are measured side by
 * side, and everything is stored relative to digital full scale. Weighting,
 * response time and calibration are applied when results are read, so changing
 * them never spoils a measurement in progress.
 */
const WEIGHTINGS: Weighting[] = ['A', 'C', 'Z']
const RESPONSES: ResponseTime[] = ['fast', 'slow', 'impulse']
const FAST = 0
const SLOW = 1
const IMPULSE = 2

const WARM_UP_S = 0.5 // microphones click and filters settle when they start
const NO_SIGNAL_AFTER_S = 3 // some microphones send pure silence between sounds
const CLIP_LEVEL = 0.985
const HIST_EVERY = 10 // steps, so a level is counted every 10 ms
const HIST_MIN = -150 // dB re full scale
const HIST_BINS = 1700 // 0.1 dB each
const LOG_INTERVAL_S = 0.25
const ROW = 3 + 9 // Leq per weighting, then max per weighting and response

const toDb = (power: number) => (power > 0 ? 10 * Math.log10(power) : -Infinity)

const histBin = (db: number) => Math.max(0, Math.min(HIST_BINS - 1, Math.floor((db - HIST_MIN) * 10)))

interface Totals {
  seconds: number
  energy: Float64Array // per weighting
  min: Float64Array // per weighting and response
  max: Float64Array
  peakC: number
  clippedAt: number | null
  fastHist: Float64Array[] // seconds per level, per weighting
  slowHist: Float64Array // A-weighted, slow: what noise doses are defined by
}

const newTotals = (): Totals => ({
  seconds: 0,
  energy: new Float64Array(3),
  min: new Float64Array(9).fill(Infinity),
  max: new Float64Array(9),
  peakC: 0,
  clippedAt: null,
  fastHist: WEIGHTINGS.map(() => new Float64Array(HIST_BINS)),
  slowHist: new Float64Array(HIST_BINS),
})

export class LevelEngine {
  private filter = new WeightingFilter(48000)
  private stepSize = 48
  private dt = 0.001
  private alphaFast = 0
  private alphaSlow = 0
  private alphaImpulse = 0
  private impulseDecay = 0

  // Current step
  private n = 0
  private sum = new Float64Array(3)
  private stepPeakC = 0
  private stepPeakRaw = 0

  // Running state
  private levels = new Float64Array(9) // power per weighting and response
  private impulseRise = new Float64Array(3)
  private warm = 0
  private warmEnergy = new Float64Array(3)
  private silentFor = 0
  private histCount = 0
  private totals = newTotals()

  // Level log, covering the whole measurement
  private logT: Float64Array
  private logRows: Float32Array
  private logCount = 0
  private logInterval = LOG_INTERVAL_S
  private rowTime = 0
  private rowEnergy = new Float64Array(3)
  private rowMax = new Float64Array(9)

  /** False after a few seconds of pure digital silence. */
  hasSignal = true

  constructor(
    sampleRate = 48000,
    private readonly logCapacity = 14400,
  ) {
    this.logT = new Float64Array(logCapacity)
    this.logRows = new Float32Array(logCapacity * ROW)
    this.connect(sampleRate)
  }

  /** Start or continue measuring from a new microphone stream. */
  connect(sampleRate: number): void {
    this.filter = new WeightingFilter(sampleRate)
    this.stepSize = Math.max(1, Math.round(sampleRate / 1000))
    this.dt = this.stepSize / sampleRate
    this.alphaFast = 1 - Math.exp(-this.dt / 0.125)
    this.alphaSlow = 1 - Math.exp(-this.dt / 1)
    this.alphaImpulse = 1 - Math.exp(-this.dt / 0.035)
    this.impulseDecay = Math.exp(-this.dt / 1.5)
    this.hasSignal = true
    this.interrupt()
  }

  /** The sound was cut off. Totals are kept; levels start afresh when it returns. */
  interrupt(): void {
    this.n = 0
    this.sum.fill(0)
    this.stepPeakC = this.stepPeakRaw = 0
    this.levels.fill(0)
    this.impulseRise.fill(0)
    this.warm = 0
    this.warmEnergy.fill(0)
    this.silentFor = 0
    this.clearRow()
  }

  reset(): void {
    this.totals = newTotals()
    this.logCount = 0
    this.logInterval = LOG_INTERVAL_S
    this.clearRow()
  }

  /**
   * @param samples - Consecutive microphone samples, full scale = 1
   * @param now - Time of the last sample, ms since epoch
   */
  push(samples: Float32Array, now: number): void {
    const f = this.filter
    for (let i = 0; i < samples.length; i++) {
      const x = samples[i]
      f.process(x)
      this.sum[0] += f.outA * f.outA
      this.sum[1] += f.outC * f.outC
      this.sum[2] += f.outZ * f.outZ
      const c = Math.abs(f.outC)
      if (c > this.stepPeakC) this.stepPeakC = c
      const raw = Math.abs(x)
      if (raw > this.stepPeakRaw) this.stepPeakRaw = raw
      if (++this.n === this.stepSize) this.step(now)
    }
    f.flush()
  }

  private step(now: number): void {
    const { dt, levels, totals } = this
    const silent = this.stepPeakRaw === 0
    const peakC = this.stepPeakC
    const clipped = this.stepPeakRaw >= CLIP_LEVEL
    const a = this.sum[0] / this.n
    const c = this.sum[1] / this.n
    const z = this.sum[2] / this.n
    this.n = 0
    this.sum.fill(0)
    this.stepPeakC = this.stepPeakRaw = 0

    this.silentFor = silent ? this.silentFor + dt : 0
    if (this.silentFor > NO_SIGNAL_AFTER_S) {
      if (this.hasSignal) this.interrupt()
      this.silentFor = NO_SIGNAL_AFTER_S + 1
      this.hasSignal = false
      return
    }
    const power = [a, c, z]

    if (this.warm < WARM_UP_S) {
      if (silent) return
      this.warm += dt
      if (this.warm > WARM_UP_S / 2) for (let w = 0; w < 3; w++) this.warmEnergy[w] += power[w] * dt
      if (this.warm < WARM_UP_S) return
      // Start from the level heard so far, or the slow response would begin at zero
      for (let w = 0; w < 3; w++) {
        const p = this.warmEnergy[w] / (WARM_UP_S / 2)
        levels.fill(p, w * 3, w * 3 + 3)
        this.impulseRise[w] = p
      }
      this.hasSignal = true
      return
    }

    for (let w = 0; w < 3; w++) {
      const p = power[w]
      const i = w * 3
      levels[i + FAST] += this.alphaFast * (p - levels[i + FAST])
      levels[i + SLOW] += this.alphaSlow * (p - levels[i + SLOW])
      this.impulseRise[w] += this.alphaImpulse * (p - this.impulseRise[w])
      levels[i + IMPULSE] = Math.max(this.impulseRise[w], levels[i + IMPULSE] * this.impulseDecay)
      totals.energy[w] += p * dt
      this.rowEnergy[w] += p * dt
    }
    for (let i = 0; i < 9; i++) {
      const v = levels[i]
      if (v > totals.max[i]) totals.max[i] = v
      if (v > this.rowMax[i]) this.rowMax[i] = v
      // A gap in the signal is not a quiet room
      if (!silent && v < totals.min[i]) totals.min[i] = v
    }
    totals.seconds += dt
    if (peakC > totals.peakC) totals.peakC = peakC
    if (clipped) totals.clippedAt = now

    if (++this.histCount >= HIST_EVERY) {
      this.histCount = 0
      const t = dt * HIST_EVERY
      for (let w = 0; w < 3; w++) totals.fastHist[w][histBin(toDb(levels[w * 3 + FAST]))] += t
      totals.slowHist[histBin(toDb(levels[SLOW]))] += t
    }

    this.rowTime += dt
    if (this.rowTime >= this.logInterval - dt / 2) this.writeRow(now)
  }

  private clearRow(): void {
    this.rowTime = 0
    this.rowEnergy.fill(0)
    this.rowMax.fill(0)
  }

  private writeRow(now: number): void {
    if (this.logCount === this.logCapacity) this.thinLog()
    const at = this.logCount * ROW
    this.logT[this.logCount] = now
    for (let w = 0; w < 3; w++) this.logRows[at + w] = toDb(this.rowEnergy[w] / this.rowTime)
    for (let i = 0; i < 9; i++) this.logRows[at + 3 + i] = toDb(this.rowMax[i])
    this.logCount++
    this.clearRow()
  }

  /** Log full: merge rows in pairs, so it always covers the whole measurement. */
  private thinLog(): void {
    const half = this.logCount >> 1
    for (let r = 0; r < half; r++) {
      const a = 2 * r * ROW
      const b = a + ROW
      const to = r * ROW
      this.logT[r] = this.logT[2 * r + 1]
      for (let i = 0; i < ROW; i++) {
        const x = this.logRows[a + i]
        const y = this.logRows[b + i]
        this.logRows[to + i] =
          i < 3 ? toDb((Math.pow(10, x / 10) + Math.pow(10, y / 10)) / 2) : Math.max(x, y)
      }
    }
    this.logCount = half
    this.logInterval *= 2
  }

  /** Current level in dB, -Infinity while nothing is measured. */
  level(weighting: Weighting, response: ResponseTime, offset: number): number {
    const db = toDb(this.levels[this.index(weighting, response)]) + offset
    return db > 0 ? db : -Infinity
  }

  private index(weighting: Weighting, response: ResponseTime): number {
    return WEIGHTINGS.indexOf(weighting) * 3 + RESPONSES.indexOf(response)
  }

  get seconds(): number {
    return this.totals.seconds
  }

  /** When the microphone was last driven past its limit, or null. */
  get clippedAt(): number | null {
    return this.totals.clippedAt
  }

  /** Sound energy since the start, for averaging over a period of your own. */
  energy(weighting: Weighting): { seconds: number; energy: number } {
    return { seconds: this.totals.seconds, energy: this.totals.energy[WEIGHTINGS.indexOf(weighting)] }
  }

  stats(weighting: Weighting, response: ResponseTime, offset: number): MeterStats {
    const { totals } = this
    const w = WEIGHTINGS.indexOf(weighting)
    const i = this.index(weighting, response)
    const leq = (k: number) => toDb(totals.seconds > 0 ? totals.energy[k] / totals.seconds : 0) + offset
    return {
      min: totals.min[i] === Infinity ? -Infinity : toDb(totals.min[i]) + offset,
      max: toDb(totals.max[i]) + offset,
      avg: leq(w),
      peak: 2 * toDb(totals.peakC) + offset,
      laeq: leq(0),
      l10: this.exceeded(totals.fastHist[w], 0.1, offset),
      l50: this.exceeded(totals.fastHist[w], 0.5, offset),
      l90: this.exceeded(totals.fastHist[w], 0.9, offset),
      lastMinute: this.recentLeq(w, 60) + offset,
      doses: this.doses(offset),
    }
  }

  /** The level exceeded for a given share of the time. */
  private exceeded(hist: Float64Array, share: number, offset: number): number {
    let total = 0
    for (let i = 0; i < HIST_BINS; i++) total += hist[i]
    if (total === 0) return -Infinity
    let above = 0
    for (let i = HIST_BINS - 1; i > 0; i--) {
      above += hist[i]
      if (above >= share * total) return HIST_MIN + (i + 0.5) / 10 + offset
    }
    return -Infinity
  }

  private recentLeq(w: number, seconds: number): number {
    const rows = Math.min(this.logCount, Math.max(1, Math.round(seconds / this.logInterval)))
    if (rows === 0) return -Infinity
    let sum = 0
    for (let r = this.logCount - rows; r < this.logCount; r++) sum += Math.pow(10, this.logRows[r * ROW + w] / 10)
    return toDb(sum / rows)
  }

  private doses(offset: number): number[] {
    const doses = DOSE_STANDARDS.map(() => 0)
    const { slowHist } = this.totals
    for (let i = 1; i < HIST_BINS; i++) {
      if (slowHist[i] === 0) continue
      const db = HIST_MIN + (i + 0.5) / 10 + offset
      DOSE_STANDARDS.forEach((s, k) => {
        doses[k] += computeDose(db, slowHist[i] / 3600, s)
      })
    }
    return doses
  }

  get logLength(): number {
    return this.logCount
  }

  /** The level log in the chosen weighting, oldest first. */
  history(weighting: Weighting, response: ResponseTime, offset: number): HistorySample[] {
    const w = WEIGHTINGS.indexOf(weighting)
    const m = 3 + this.index(weighting, response)
    return Array.from({ length: this.logCount }, (_, r) => ({
      t: this.logT[r],
      db: this.logRows[r * ROW + w] + offset,
      max: this.logRows[r * ROW + m] + offset,
    })).filter((s) => s.db > -Infinity)
  }
}
