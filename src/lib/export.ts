import { t } from './i18n'
import type { SessionRecord, HistorySample, MeterSettings } from '../types'

/**
 * Convert session samples to CSV format. Danish spreadsheets expect semicolons
 * and decimal commas, and would otherwise read 62.3 as a date or as text.
 */
export function samplesToCsv(samples: HistorySample[], settings: MeterSettings, danish = false): string {
  const sep = danish ? ';' : ','
  const num = (v: number) => (danish ? String(v).replace('.', ',') : String(v))
  const header = [
    'timestamp_iso',
    'timestamp_ms',
    'level_db',
    'max_db',
    'weighting',
    'response_time',
    'calibration_offset_db',
  ]
  const rows = samples.map((s) => [
    new Date(s.t).toISOString(),
    s.t,
    num(Number(s.db.toFixed(1))),
    s.max === undefined ? '' : num(Number(s.max.toFixed(1))),
    settings.weighting,
    settings.responseTime,
    num(settings.calibrationOffset),
  ])
  return [header, ...rows].map((r) => r.join(sep)).join('\n')
}

/**
 * Convert session to JSON export format.
 */
export function sessionToJson(record: SessionRecord): string {
  return JSON.stringify(
    {
      ...record,
      exportedAt: new Date().toISOString(),
      appVersion: __APP_VERSION__,
    },
    null,
    2,
  )
}

/**
 * Hand a file to the user. Phones get the share sheet, because an app on the
 * home screen has no downloads; computers get a normal download.
 */
export async function deliverFile(content: string | Blob, filename: string, mimeType: string): Promise<void> {
  const file = new File([content], filename, { type: mimeType })
  const isPhone = window.matchMedia?.('(pointer: coarse)').matches
  if (isPhone && navigator.canShare?.({ files: [file] })) {
    try {
      return await navigator.share({ files: [file] })
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') return // the user closed the share sheet
    }
  }
  const url = URL.createObjectURL(file)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

/**
 * Format timestamp for filename.
 */
export function formatTimestampForFile(ts: number): string {
  const d = new Date(ts)
  const pad = (n: number) => n.toString().padStart(2, '0')
  return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}_${pad(d.getHours())}${pad(
    d.getMinutes(),
  )}${pad(d.getSeconds())}`
}

/** Measured time as mm:ss, or h:mm:ss from one hour. */
export function formatElapsed(ms: number): string {
  const totalSec = Math.floor(ms / 1000)
  const pad = (n: number) => n.toString().padStart(2, '0')
  const h = Math.floor(totalSec / 3600)
  const rest = `${pad(Math.floor((totalSec % 3600) / 60))}:${pad(totalSec % 60)}`
  return h > 0 ? `${h}:${rest}` : rest
}

/** Length of a sound, such as 4 s or 12 min. */
export function formatLength(ms: number): string {
  const s = Math.max(1, Math.round(ms / 1000))
  return s < 120 ? t('{s} s', { s }) : t('{m} min', { m: Math.round(s / 60) })
}
