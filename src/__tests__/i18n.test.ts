import { afterEach, describe, expect, it } from 'vitest'
import { PERIOD_LABELS } from '../lib/analysis'
import { da } from '../lib/da'
import { fmt, setLanguage, t } from '../lib/i18n'
import { REFERENCE_LEVELS } from '../lib/reference'
import { describeReverb } from '../lib/reverb'

const sources = import.meta.glob('../**/*.{ts,tsx}', { query: '?raw', import: 'default', eager: true }) as Record<string, string>

afterEach(() => setLanguage('en'))

describe('Danish', () => {
  // Every text passed straight to t(), plus those looked up through a variable
  const used = new Set<string>()
  for (const [file, code] of Object.entries(sources)) {
    if (file.includes('.test.')) continue
    for (const m of code.matchAll(/(?<![\w.])t\(\s*(?:'((?:[^'\\]|\\.)*)'|"([^"]*)")/g)) used.add(m[1] ?? m[2])
  }
  for (const l of REFERENCE_LEVELS) used.add(l.label).add(l.examples)
  for (const rt60 of [0.2, 0.5, 0.8, 1.5, 3]) used.add(describeReverb(rt60))
  for (const label of Object.values(PERIOD_LABELS)) used.add(label)
  for (const word of ['Biggest change: {db} dB lower around {hz} Hz', 'Biggest change: {db} dB higher around {hz} Hz', 'Meter', 'Spectrum', 'Dose', 'Reverb', 'History', 'Settings', 'fast', 'slow', 'impulse']) used.add(word)
  for (const text of ['Quiet please', 'Listening to the background noise', 'Clap now', 'One hard clap, then stay quiet', 'Stay quiet', 'Recording how the sound dies out']) used.add(text)

  it('has a translation for every text', () => {
    expect(used.size).toBeGreaterThan(150)
    expect([...used].filter((text) => !(text in da))).toEqual([])
  })

  it('has no translations left over', () => {
    expect(Object.keys(da).filter((text) => !used.has(text))).toEqual([])
  })

  it('keeps the placeholders', () => {
    const names = (s: string) => [...s.matchAll(/\{\w+\}/g)].map((m) => m[0]).sort()
    for (const [en, text] of Object.entries(da)) expect(names(text)).toEqual(names(en))
  })

  it('translates and writes decimal commas', () => {
    setLanguage('da')
    expect(t('Exceeded {n}×', { n: 3 })).toBe('Overskredet 3×')
    expect(fmt(62.34)).toBe('62,3')
    expect(fmt(-Infinity)).toBe('--')
    setLanguage('en')
    expect(fmt(62.34)).toBe('62.3')
  })
})
