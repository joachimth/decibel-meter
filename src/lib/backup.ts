import { loadSamples, saveSession, type SavedSession, type SessionSummary } from './sessions'
import { sanitizeSettings } from './settings'

const FORMAT = 'dbmeter-backup'
const NEGATIVE_INFINITY = '-Infinity' // JSON has no such number, and it means "no value" here

export function toBackup(sessions: SavedSession[]): string {
  return JSON.stringify({ format: FORMAT, version: 1, createdAt: new Date().toISOString(), sessions }, (_, v) =>
    v === -Infinity ? NEGATIVE_INFINITY : v,
  )
}

const isNumber = (v: unknown): v is number => typeof v === 'number' && !Number.isNaN(v)

function isSession(v: unknown): v is SavedSession {
  const s = v as SavedSession
  return (
    typeof s === 'object' &&
    s !== null &&
    typeof s.id === 'string' &&
    typeof s.name === 'string' &&
    typeof s.note === 'string' &&
    [s.startTs, s.endTs, s.elapsedMs, s.min, s.max, s.avg, s.peak].every(isNumber) &&
    Array.isArray(s.samples) &&
    s.samples.every((p) => isNumber(p?.t) && isNumber(p?.db) && (p.max === undefined || isNumber(p.max))) &&
    Array.isArray(s.alarmEvents) &&
    s.alarmEvents.every((e) => isNumber(e?.start) && isNumber(e?.end)) &&
    (s.markers === undefined ||
      (Array.isArray(s.markers) && s.markers.every((m) => isNumber(m?.t) && typeof m?.text === 'string'))) &&
    (s.spectrum === undefined || (Array.isArray(s.spectrum) && s.spectrum.every(isNumber))) &&
    (s.stats === undefined || [s.stats?.l10, s.stats?.l50, s.stats?.l90, s.stats?.laeq].every(isNumber))
  )
}

/** Throws when the text is not a backup from this app. */
export function parseBackup(text: string): SavedSession[] {
  const data = JSON.parse(text, (_, v) => (v === NEGATIVE_INFINITY ? -Infinity : v)) as {
    format?: unknown
    sessions?: unknown
  } | null
  if (data?.format !== FORMAT || !Array.isArray(data.sessions) || !data.sessions.every(isSession)) {
    throw new Error('Not a backup')
  }
  return data.sessions.map((s) => ({ ...s, settings: sanitizeSettings(s.settings) }))
}

export async function createBackup(sessions: SessionSummary[]): Promise<string> {
  const full: SavedSession[] = []
  for (const s of sessions) full.push({ ...s, samples: await loadSamples(s.id) })
  return toBackup(full)
}

/** Adds the measurements that are not here already. Returns how many. */
export async function restoreBackup(text: string, existing: SessionSummary[]): Promise<number> {
  const known = new Set(existing.map((s) => s.id))
  const missing = parseBackup(text).filter((s) => !known.has(s.id))
  for (const s of missing) await saveSession(s)
  return missing.length
}
