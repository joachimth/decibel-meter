export interface AlarmConfig {
  threshold: number // dB
  holdMs: number // how long the level must stay over the threshold
}

export interface AlarmEvent {
  start: number // timestamp ms when the level first went over
  end: number // timestamp ms when it was last over
  maxDb: number
}

/** Dips shorter than this do not end an exceedance, so speech or music counts as one. */
export const ALARM_GRACE_MS = 1000

/**
 * Tracks when the level has been at or over a threshold for long enough to
 * count as an exceedance. Feed it every reading with its timestamp.
 */
export class AlarmTracker {
  private candidate: AlarmEvent | null = null
  private triggered = false
  private lastT: number | null = null
  private finished: AlarmEvent[] = []

  constructor(private config: AlarmConfig) {}

  /** Returns true while the alarm is sounding. */
  process(db: number, t: number): boolean {
    // A gap in the readings (page hidden, mic lost) is not evidence of noise
    if (this.lastT !== null && t - this.lastT > ALARM_GRACE_MS) this.close()
    this.lastT = t

    if (db >= this.config.threshold) {
      if (!this.candidate) {
        this.candidate = { start: t, end: t, maxDb: db }
      } else {
        this.candidate.end = t
        this.candidate.maxDb = Math.max(this.candidate.maxDb, db)
      }
      if (t - this.candidate.start >= this.config.holdMs) this.triggered = true
    } else if (this.candidate && t - this.candidate.end > ALARM_GRACE_MS) {
      this.close()
    }
    return this.triggered
  }

  /** End the current exceedance, for example when the measurement stops. */
  interrupt(): void {
    this.close()
    this.lastT = null
  }

  /** Change the limits. Past exceedances are kept; the current one starts over. */
  configure(config: AlarmConfig): void {
    if (config.threshold === this.config.threshold && config.holdMs === this.config.holdMs) return
    this.close()
    this.config = config
  }

  get events(): AlarmEvent[] {
    return this.triggered && this.candidate
      ? [...this.finished, { ...this.candidate }]
      : [...this.finished]
  }

  get count(): number {
    return this.finished.length + (this.triggered ? 1 : 0)
  }

  reset(): void {
    this.candidate = null
    this.triggered = false
    this.lastT = null
    this.finished = []
  }

  private close(): void {
    if (this.triggered && this.candidate) this.finished.push(this.candidate)
    this.candidate = null
    this.triggered = false
  }
}
