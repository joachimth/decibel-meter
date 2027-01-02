import type { HistorySample, SessionRecord } from '../types'
import type { AlarmEvent } from './alarm'
import type { Marker } from './analysis'

export interface SavedSession extends SessionRecord {
  note: string
  elapsedMs: number // measured time; the samples cover at most the last hour
  alarmEvents: AlarmEvent[]
  markers?: Marker[]
  /** Average level of each third-octave band, in the weighting of the settings */
  spectrum?: number[]
  /** Stored by the app itself during a measurement, in case the phone closes it */
  draft?: boolean
}

/** Everything but the samples, so the list loads fast with many long sessions. */
export type SessionSummary = Omit<SavedSession, 'samples'>

const DB_NAME = 'dbmeter'
const SUMMARIES = 'summaries'
const SAMPLES = 'samples'

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1)
    req.onupgradeneeded = () => {
      req.result.createObjectStore(SUMMARIES, { keyPath: 'id' })
      req.result.createObjectStore(SAMPLES)
    }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}

/** Run one transaction and resolve with its result once it is committed. */
async function transact<T>(
  mode: IDBTransactionMode,
  work: (tx: IDBTransaction, done: (value: T) => void) => void,
): Promise<T> {
  const db = await openDb()
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction([SUMMARIES, SAMPLES], mode)
      let result: T
      tx.oncomplete = () => resolve(result)
      tx.onerror = () => reject(tx.error)
      tx.onabort = () => reject(tx.error)
      work(tx, (value) => {
        result = value
      })
    })
  } finally {
    db.close()
  }
}

export function saveSession(session: SavedSession): Promise<void> {
  const { samples, ...summary } = session
  return transact<void>('readwrite', (tx) => {
    tx.objectStore(SUMMARIES).put(summary)
    tx.objectStore(SAMPLES).put(samples, session.id)
  })
}

/** Saved sessions, newest first. */
export async function listSessions(): Promise<SessionSummary[]> {
  const all = await transact<SessionSummary[]>('readonly', (tx, done) => {
    const req = tx.objectStore(SUMMARIES).getAll()
    req.onsuccess = () => done(req.result as SessionSummary[])
  })
  return all.sort((a, b) => b.startTs - a.startTs)
}

export function loadSamples(id: string): Promise<HistorySample[]> {
  return transact<HistorySample[]>('readonly', (tx, done) => {
    const req = tx.objectStore(SAMPLES).get(id)
    req.onsuccess = () => done((req.result as HistorySample[] | undefined) ?? [])
  })
}

export function updateSession(id: string, changes: { name?: string; note?: string; markers?: Marker[] }): Promise<void> {
  return transact<void>('readwrite', (tx) => {
    const store = tx.objectStore(SUMMARIES)
    const req = store.get(id)
    req.onsuccess = () => {
      if (req.result) store.put({ ...(req.result as SessionSummary), ...changes, ...(changes.name ? { draft: false } : {}) })
    }
  })
}

export function deleteSession(id: string): Promise<void> {
  return transact<void>('readwrite', (tx) => {
    tx.objectStore(SUMMARIES).delete(id)
    tx.objectStore(SAMPLES).delete(id)
  })
}
