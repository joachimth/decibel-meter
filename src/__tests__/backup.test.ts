import 'fake-indexeddb/auto'
import { describe, expect, it } from 'vitest'
import { createBackup, parseBackup, restoreBackup } from '../lib/backup'
import { deleteSession, listSessions, loadSamples, saveSession, type SavedSession } from '../lib/sessions'
import { DEFAULT_SETTINGS } from '../lib/settings'

const session = (id: string): SavedSession => ({
  id, name: id, note: 'n', startTs: 1, endTs: 2, elapsedMs: 1, samples: [{ t: 1, db: 50, max: 51 }],
  min: 50, max: 51, avg: 50, peak: -Infinity, alarmEvents: [], markers: [{ t: 1, text: 'dog' }],
  spectrum: [-Infinity, 40], settings: DEFAULT_SETTINGS,
})

describe('backup', () => {
  it('brings back what is missing and leaves the rest alone', async () => {
    await saveSession(session('a'))
    await saveSession(session('b'))
    const text = await createBackup(await listSessions())
    await deleteSession('a')
    expect(await restoreBackup(text, await listSessions())).toBe(1)
    expect(await restoreBackup(text, await listSessions())).toBe(0)
    const a = (await listSessions()).find((s) => s.id === 'a')!
    expect({ ...a, samples: await loadSamples('a') }).toEqual(session('a'))
  })

  it('refuses other files', () => {
    for (const text of ['', 'x', 'null', '{}', '{"format":"dbmeter-backup","sessions":[{"id":1}]}']) {
      expect(() => parseBackup(text)).toThrow()
    }
  })
})
