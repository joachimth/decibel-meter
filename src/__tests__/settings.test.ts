import { describe, it, expect } from 'vitest'
import { DEFAULT_SETTINGS, sanitizeSettings } from '../lib/settings'

describe('sanitizeSettings', () => {
  it('keeps valid settings', () => {
    const s = { ...DEFAULT_SETTINGS, weighting: 'C' as const, calibrationOffset: 4.5, maxDisplay: 100 }
    expect(sanitizeSettings(s)).toEqual(s)
  })

  it('fills in missing fields', () => {
    expect(sanitizeSettings({ weighting: 'Z' })).toEqual({ ...DEFAULT_SETTINGS, weighting: 'Z' })
    expect(sanitizeSettings(null)).toEqual(DEFAULT_SETTINGS)
  })

  it('repairs an inverted or huge gauge range', () => {
    const inverted = sanitizeSettings({ ...DEFAULT_SETTINGS, minDisplay: 80, maxDisplay: 60 })
    expect([inverted.minDisplay, inverted.maxDisplay]).toEqual([20, 120])
    expect(sanitizeSettings({ ...DEFAULT_SETTINGS, maxDisplay: 12090 }).maxDisplay).toBe(160)
  })

  it('adds alarm settings missing from an older version and limits bad ones', () => {
    expect(sanitizeSettings({ weighting: 'C' })).toMatchObject({ alarmEnabled: false, alarmThreshold: 85, alarmHoldSec: 3 })
    expect(sanitizeSettings({ alarmThreshold: 999, alarmHoldSec: 0 })).toMatchObject({ alarmThreshold: 130, alarmHoldSec: 1 })
  })
})
