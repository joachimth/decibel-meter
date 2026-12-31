import type { Weighting } from '../types'
import { getWeightingFunc } from './db'

export const SPECTRUM_BANDS = 48
export const SPECTRUM_MIN_FREQ = 20
export const SPECTRUM_MAX_FREQ = 20000

/**
 * AnalyserNode applies a Blackman window (mean square 0.3046) and reports
 * one-sided magnitudes. This turns summed bin power into signal mean square.
 */
const BIN_POWER_TO_MEAN_SQUARE = 2 / 0.3046

/** Lower edge of a band. Edge `SPECTRUM_BANDS` is the top of the display. */
export function bandEdge(i: number): number {
  return SPECTRUM_MIN_FREQ * Math.pow(SPECTRUM_MAX_FREQ / SPECTRUM_MIN_FREQ, i / SPECTRUM_BANDS)
}

/**
 * Sum FFT power into logarithmic bands and return the level of each band in dB SPL.
 *
 * Each bin's power is spread evenly over the bin's width, so bands narrower
 * than a bin get their share and no energy is counted twice. The bands
 * therefore add up to the overall level. Bands above Nyquist are -Infinity.
 *
 * @param floatFreqData - Output of AnalyserNode.getFloatFrequencyData() (dBFS)
 * @param sampleRate - Actual AudioContext sample rate
 * @param offsetDb - dB SPL at RMS 1.0, including calibration
 */
export function computeBands(
  floatFreqData: Float32Array,
  sampleRate: number,
  weighting: Weighting,
  offsetDb: number,
): Float32Array {
  const binWidth = sampleRate / 2 / floatFreqData.length
  const weightDb = getWeightingFunc(weighting)
  const out = new Float32Array(SPECTRUM_BANDS)

  for (let i = 0; i < SPECTRUM_BANDS; i++) {
    const lo = bandEdge(i) / binWidth
    const hi = bandEdge(i + 1) / binWidth
    const first = Math.round(lo)
    const last = Math.min(floatFreqData.length - 1, Math.round(hi))
    let power = 0
    for (let b = first; b <= last; b++) {
      const share = Math.min(hi, b + 0.5) - Math.max(lo, b - 0.5)
      const db = floatFreqData[b]
      if (share <= 0 || !Number.isFinite(db)) continue
      power += share * Math.pow(10, db / 10)
    }
    const center = Math.sqrt(bandEdge(i) * bandEdge(i + 1))
    out[i] =
      power > 0
        ? 10 * Math.log10(power * BIN_POWER_TO_MEAN_SQUARE) + offsetDb + weightDb(center)
        : -Infinity
  }
  return out
}
