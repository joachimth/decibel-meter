import type { Weighting, ResponseTime } from '../types'

/**
 * Frequency weighting functions for SPL measurement.
 * A-weighting approximates human hearing response (IEC 61672-1).
 * C-weighting is flatter, used for high SPL.
 * Z-weighting is unweighted (flat).
 *
 * Implementation: pure frequency-domain correction applied to FFT bins.
 * This is more accurate than biquad cascades and avoids coefficient tuning.
 */

/**
 * A-weighting relative response in dB at a given frequency.
 * Based on the IEC 61672-1 transfer function:
 *   Ra(f) = (12194.22^2 * f^4) / ((f^2 + 20.598997^2) * sqrt((f^2 + 107.65265^2)*(f^2 + 737.86223^2)) * (f^2 + 12194.22^2))
 *   A(f) = 20*log10(Ra(f)) + 2.00 dB (normalization)
 */
export function aWeightDb(freq: number): number {
  if (freq <= 0) return -1000
  const f2 = freq * freq
  const num = 12194.22 * 12194.22 * f2 * f2
  const den =
    (f2 + 20.598997 * 20.598997) *
    Math.sqrt((f2 + 107.65265 * 107.65265) * (f2 + 737.86223 * 737.86223)) *
    (f2 + 12194.22 * 12194.22)
  const ra = num / den
  if (ra <= 0) return -1000
  return 20 * Math.log10(ra) + 2.0
}

/**
 * C-weighting relative response in dB at a given frequency.
 *   Rc(f) = (12194.22^2 * f^2) / ((f^2 + 20.598997^2) * (f^2 + 12194.22^2))
 *   C(f) = 20*log10(Rc(f)) + 0.06 dB (normalization)
 */
export function cWeightDb(freq: number): number {
  if (freq <= 0) return -1000
  const f2 = freq * freq
  const num = 12194.22 * 12194.22 * f2
  const den = (f2 + 20.598997 * 20.598997) * (f2 + 12194.22 * 12194.22)
  const rc = num / den
  if (rc <= 0) return -1000
  return 20 * Math.log10(rc) + 0.0619
}

/**
 * Z-weighting (flat, 0 dB at all frequencies).
 */
export function zWeightDb(_freq: number): number {
  return 0
}

/**
 * Get the weighting correction function for a given weighting type.
 */
export function getWeightingFunc(weighting: Weighting): (freq: number) => number {
  switch (weighting) {
    case 'A':
      return aWeightDb
    case 'C':
      return cWeightDb
    case 'Z':
    default:
      return zWeightDb
  }
}

/**
 * Compute SPL (Sound Pressure Level) in dB from RMS amplitude.
 * @param rms - RMS amplitude (0..1 range for full-scale audio)
 * @param dbFullScale - reference dB for full-scale (typically 94 dB SPL for 1 Pa)
 * @returns dB SPL value
 */
export function rmsToDb(rms: number, dbFullScale = 94): number {
  if (rms <= 0) return -Infinity
  return dbFullScale + 20 * Math.log10(rms)
}

/**
 * Compute dB from a time-domain buffer (Z-weighted / unweighted).
 */
export function bufferRmsToDb(buf: Float32Array, dbFullScale = 94): number {
  let sum = 0
  for (let i = 0; i < buf.length; i++) {
    sum += buf[i] * buf[i]
  }
  const rms = Math.sqrt(sum / buf.length)
  return rmsToDb(rms, dbFullScale)
}

/**
 * Compute the frequency-weighting correction in dB from FFT data.
 *
 * The SPL base level is computed from the time-domain RMS (correct and stable).
 * The weighting is applied as a *relative* correction: we compare the total
 * weighted spectral energy to the total unweighted spectral energy, and the
 * difference (in dB) is added to the time-domain SPL.
 *
 * This avoids the FFT normalization problem that made the old approach
 * produce negative values: FFT bin magnitudes are much smaller than
 * time-domain RMS, so computing SPL directly from them gave wrong levels.
 *
 * @param floatFreqData - Output of AnalyserNode.getFloatFrequencyData() (dBFS)
 * @param sampleRate - AudioContext sample rate
 * @param fftSize - AnalyserNode FFT size
 * @param weighting - Weighting type
 * @returns Correction in dB to add to the unweighted SPL (can be negative)
 */
export function weightingCorrectionFromFft(
  floatFreqData: Float32Array,
  sampleRate: number,
  fftSize: number,
  weighting: Weighting,
): number {
  if (weighting === 'Z') return 0

  const weightFunc = getWeightingFunc(weighting)
  const binCount = floatFreqData.length
  const freqPerBin = sampleRate / fftSize

  let unweightedPower = 0
  let weightedPower = 0

  for (let i = 0; i < binCount; i++) {
    const dbFs = floatFreqData[i]
    if (dbFs === -Infinity || isNaN(dbFs)) continue

    const freq = i * freqPerBin
    const mag = Math.pow(10, dbFs / 20)
    const power = mag * mag
    unweightedPower += power

    const weightDb = weightFunc(freq)
    const weightLin = Math.pow(10, weightDb / 20)
    weightedPower += power * weightLin * weightLin
  }

  if (unweightedPower <= 0 || weightedPower <= 0) return 0
  return 10 * Math.log10(weightedPower / unweightedPower)
}

/**
 * Response time constants.
 * Slow: 1s time constant
 * Fast: 0.125s time constant
 * Impulse: 35ms rise, 1.5s decay
 */
const TIME_CONSTANTS: Record<ResponseTime, { attack: number; release: number }> = {
  slow: { attack: 1.0, release: 1.0 },
  fast: { attack: 0.125, release: 0.125 },
  impulse: { attack: 0.035, release: 1.5 },
}

/**
 * Exponential time-weighting for dB level (IEC 61672-1).
 * Works in the linear (energy) domain for proper averaging.
 */
export class TimeWeighting {
  private levelLin = 0
  private hasData = false
  private attackTau = 0
  private releaseTau = 0

  constructor(responseTime: ResponseTime) {
    this.setResponseTime(responseTime)
  }

  /** Change the time constants without losing the current level. */
  setResponseTime(responseTime: ResponseTime) {
    const tc = TIME_CONSTANTS[responseTime]
    this.attackTau = tc.attack
    this.releaseTau = tc.release
  }

  reset() {
    this.levelLin = 0
    this.hasData = false
  }

  /**
   * @param instantDb - Level of the current block
   * @param dt - Seconds since the previous call
   */
  process(instantDb: number, dt: number): number {
    // Digital silence is zero energy: the level decays instead of freezing
    const linInst = Number.isFinite(instantDb) ? Math.pow(10, instantDb / 10) : 0

    if (!this.hasData) {
      if (linInst === 0) return -Infinity
      this.levelLin = linInst
      this.hasData = true
      return instantDb
    }

    const tau = linInst > this.levelLin ? this.attackTau : this.releaseTau
    this.levelLin += (1 - Math.exp(-dt / tau)) * (linInst - this.levelLin)
    // Below 0 dB SPL there is nothing meaningful to show
    return this.levelLin < 1 ? -Infinity : 10 * Math.log10(this.levelLin)
  }
}

/**
 * Highest instantaneous level in a time-domain buffer (true sample peak).
 */
export function bufferPeakToDb(buf: Float32Array, dbFullScale = 94): number {
  let peak = 0
  for (let i = 0; i < buf.length; i++) {
    const v = Math.abs(buf[i])
    if (v > peak) peak = v
  }
  return rmsToDb(peak, dbFullScale)
}
