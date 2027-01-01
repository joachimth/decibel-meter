import type { Language } from '../types'
import { da } from './da'

let current: 'da' | 'en' = 'en'

function resolve(language: Language): 'da' | 'en' {
  if (language !== 'auto') return language
  const preferred = typeof navigator === 'undefined' ? [] : (navigator.languages ?? [navigator.language])
  return preferred[0]?.toLowerCase().startsWith('da') ? 'da' : 'en'
}

/** Called by App before it renders, so everything below it uses the right language. */
export function setLanguage(language: Language): void {
  current = resolve(language)
  if (typeof document !== 'undefined') document.documentElement.lang = current
}

export const isDanish = () => current === 'da'

/** Locale for dates and numbers. English keeps the user's own regional formats. */
export const locale = () => (current === 'da' ? 'da-DK' : undefined)

/** Translate an English text. {name} is replaced by the value with that name. */
export function t(text: string, values: Record<string, string | number> = {}): string {
  const translated = current === 'da' ? (da[text] ?? text) : text
  return translated.replace(/\{(\w+)\}/g, (_, key: string) => String(values[key] ?? ''))
}

/** A number with a fixed number of decimals, or -- when there is no value. */
export function fmt(value: number, decimals = 1): string {
  if (!Number.isFinite(value)) return '--'
  const text = value.toFixed(decimals)
  return current === 'da' ? text.replace('.', ',') : text
}
