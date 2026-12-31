import 'fake-indexeddb/auto'
import { IDBFactory } from 'fake-indexeddb'
import { beforeEach, describe, it, expect } from 'vitest'
import {
  deleteSession,
  listSessions,
  loadSamples,
  saveSession,
  updateSession,
  type SavedSession,
} from '../lib/sessions'

function session(id: string, startTs: number): SavedSession {
  return {
    id,
    name: `Session ${id}`,
    note: '',
    startTs,
    endTs: startTs + 500,
    samples: [
      { t: startTs, db: 50 },
      { t: startTs + 250, db: 60 },
    ],
    min: 50,
    max: 60,
    avg: 57.4,
    peak: 61,
    elapsedMs: 500,
    alarmEvents: [],
    settings: {
      weighting: 'A',
      responseTime: 'fast',
      calibrationOffset: 0,
      minDisplay: 20,
      maxDisplay: 120,
      dynamicRange: 80,
      alarmEnabled: false,
      alarmThreshold: 85,
      alarmHoldSec: 3,
    },
  }
}

describe('saved sessions', () => {
  beforeEach(() => {
    globalThis.indexedDB = new IDBFactory()
  })

  it('lists newest first, without samples', async () => {
    await saveSession(session('a', 1000))
    await saveSession(session('b', 2000))
    const list = await listSessions()
    expect(list.map((s) => s.id)).toEqual(['b', 'a'])
    expect(list[0]).not.toHaveProperty('samples')
  })

  it('loads the samples of one session', async () => {
    await saveSession(session('a', 1000))
    expect(await loadSamples('a')).toEqual(session('a', 1000).samples)
    expect(await loadSamples('missing')).toEqual([])
  })

  it('renames without touching the measurement', async () => {
    await saveSession(session('a', 1000))
    await updateSession('a', { name: 'Kitchen', note: 'Fan on' })
    const [s] = await listSessions()
    expect(s).toMatchObject({ name: 'Kitchen', note: 'Fan on', avg: 57.4 })
    expect(await loadSamples('a')).toHaveLength(2)
  })

  it('deletes the summary and the samples', async () => {
    await saveSession(session('a', 1000))
    await deleteSession('a')
    expect(await listSessions()).toEqual([])
    expect(await loadSamples('a')).toEqual([])
  })
})
