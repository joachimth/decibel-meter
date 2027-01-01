import type { Weighting } from '../types'

/**
 * Frequency weighting functions for SPL measurement.
 * A-weighting approximates human hearing response (IEC 61672-1).
 * C-weighting is flatter, used for high SPL.
 * Z-weighting is unweighted (flat).
 *
 * These exact curves weight the spectrum. Levels use the matching time-domain
 * filters in filters.ts.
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
