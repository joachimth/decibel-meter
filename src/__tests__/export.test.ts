import { DEFAULT_SETTINGS } from '../lib/settings'
import { describe, it, expect } from 'vitest'
import { samplesToCsv, sessionToJson, formatElapsed, formatTimestampForFile } from '../lib/export'
import type { HistorySample, SessionRecord, MeterSettings } from '../types'

const settings: MeterSettings = DEFAULT_SETTINGS

describe('samplesToCsv', () => {
  it('generates CSV with header and data rows', () => {
    const samples: HistorySample[] = [
      { t: 1700000000000, db: 45.2 },
      { t: 1700000000250, db: 47.8 },
    ]
    const csv = samplesToCsv(samples, settings)
    const lines = csv.split('\n')
    expect(lines[0]).toContain('timestamp_iso')
    expect(lines[0]).toContain('level_db')
    expect(lines[0]).toContain('weighting')
    expect(lines).toHaveLength(3)
    expect(lines[1]).toContain('45.2')
    expect(lines[1]).toContain('A')
  })
})

describe('samplesToCsv in Danish', () => {
  it('uses semicolons and decimal commas, as Danish spreadsheets expect', () => {
    const csv = samplesToCsv([{ t: 1700000000000, db: 45.2, max: 51.04 }], { ...settings, calibrationOffset: 1.5 }, true)
    expect(csv.split('\n')[1]).toBe('2023-11-14T22:13:20.000Z;1700000000000;45,2;51;A;fast;1,5')
  })
})

describe('sessionToJson', () => {
  it('produces valid JSON with metadata', () => {
    const record: SessionRecord = {
      id: 'test-1',
      name: 'Test Session',
      startTs: 1700000000000,
      endTs: 1700000001000,
      samples: [{ t: 1700000000000, db: 50 }],
      min: 40,
      max: 60,
      avg: 50,
      peak: 65,
      settings,
    }
    const json = sessionToJson(record)
    const parsed = JSON.parse(json)
    expect(parsed.id).toBe('test-1')
    expect(parsed.appVersion).toMatch(/^\d+\./)
    expect(parsed.exportedAt).toBeDefined()
    expect(parsed.samples).toHaveLength(1)
  })
})

describe('formatTimestampForFile', () => {
  it('formats timestamp as YYYYMMDD_HHMMSS', () => {
    const ts = new Date(2026, 0, 15, 14, 30, 45).getTime()
    const formatted = formatTimestampForFile(ts)
    expect(formatted).toBe('20260115_143045')
  })
})

describe('formatElapsed', () => {
  it('adds hours only when needed', () => {
    expect(formatElapsed(65_000)).toBe('01:05')
    expect(formatElapsed(3_725_000)).toBe('1:02:05')
  })
})
