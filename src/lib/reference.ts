export interface ReferenceLevel {
  db: number
  label: string
  examples: string
  color: string
}

/** One colour scale for the whole app, so a colour always means the same level. */
export function levelColor(db: number): string {
  if (db < 60) return '#22c55e'
  if (db < 80) return '#eab308'
  if (db < 100) return '#f97316'
  return '#ef4444'
}

export const REFERENCE_LEVELS: ReferenceLevel[] = [
  { db: 0, label: 'Threshold of hearing', examples: 'Barely audible', color: '#22c55e' },
  { db: 10, label: 'Breathing', examples: 'Near-silent room', color: '#22c55e' },
  { db: 20, label: 'Whisper', examples: 'Whispering at 1m', color: '#22c55e' },
  { db: 30, label: 'Very quiet', examples: 'Quiet bedroom, library', color: '#22c55e' },
  { db: 40, label: 'Quiet', examples: 'Quiet office, bird calls', color: '#84cc16' },
  { db: 50, label: 'Moderate quiet', examples: 'Quiet suburb, light rain', color: '#84cc16' },
  { db: 60, label: 'Normal conversation', examples: 'Talking at 1m, dishwasher', color: '#eab308' },
  { db: 70, label: 'Loud', examples: 'Vacuum cleaner, busy office', color: '#eab308' },
  { db: 80, label: 'Very loud', examples: 'City traffic, alarm clock', color: '#f97316' },
  { db: 85, label: 'Hearing damage threshold', examples: '8 hours a day is the limit', color: '#f97316' },
  { db: 90, label: 'Very loud', examples: 'Lawn mower, motorcycle', color: '#f97316' },
  { db: 100, label: 'Extremely loud', examples: 'Jackhammer, subway train', color: '#ef4444' },
  { db: 110, label: 'Dangerous', examples: 'Rock concert, car horn', color: '#ef4444' },
  { db: 120, label: 'Pain threshold', examples: 'Thunderclap, jet takeoff at 100m', color: '#ef4444' },
  { db: 130, label: 'Pain', examples: 'Air raid siren', color: '#dc2626' },
  { db: 140, label: 'Instant hearing damage', examples: 'Gunshot, rocket launch', color: '#dc2626' },
]

/** How a noise limit turns level and time into a dose. */
export interface DoseStandard {
  id: 'EU' | 'NIOSH' | 'OSHA'
  threshold: number // dB(A), quieter sound does not count
  exchangeRate: number // dB that halves the allowed time
  criterion: number // dB(A) that gives 100% in maxExposure hours
  maxExposure: number // hours
}

/**
 * EU directive 2003/10/EC. 100% is the upper action value of 85 dB(A) over 8
 * hours, which is also the limit in Denmark. All sound counts, by equal energy.
 */
export const EU_STANDARD: DoseStandard = {
  id: 'EU',
  threshold: 0,
  exchangeRate: 10 * Math.log10(2),
  criterion: 85,
  maxExposure: 8,
}
export const EU_LOWER_ACTION = 80 // dB(A) over 8 hours: hearing protection must be offered
export const EU_PEAK_LOWER = 135 // dB(C)
export const EU_PEAK_UPPER = 137 // dB(C)

export const NIOSH_STANDARD: DoseStandard = {
  id: 'NIOSH',
  threshold: 80,
  exchangeRate: 3,
  criterion: 85,
  maxExposure: 8,
}

export const OSHA_STANDARD: DoseStandard = {
  id: 'OSHA',
  threshold: 80,
  exchangeRate: 5,
  criterion: 90,
  maxExposure: 8,
}

export const DOSE_STANDARDS = [EU_STANDARD, NIOSH_STANDARD, OSHA_STANDARD]

/**
 * Compute noise dose percentage.
 * Only valid for a constant level: for real sound, add up the dose of short intervals.
 * Dose = 100 * (T_actual / T_allowed) where T_allowed = maxExposure / 2^((L - criterion) / exchangeRate)
 */
export function computeDose(
  levelDb: number,
  durationHours: number,
  standard: DoseStandard,
): number {
  if (levelDb < standard.threshold) return 0
  const tAllowed =
    standard.maxExposure /
    Math.pow(2, (levelDb - standard.criterion) / standard.exchangeRate)
  return (100 * durationHours) / tAllowed
}

/**
 * Compute the Time-Weighted Average (equivalent 8-hour level) from a dose in %.
 */
export function computeTWA(dose: number, standard: DoseStandard): number {
  if (dose <= 0) return -Infinity
  return standard.criterion + standard.exchangeRate * Math.log2(dose / 100)
}
