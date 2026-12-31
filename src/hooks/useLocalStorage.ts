import { useState, useEffect, useCallback } from 'react'

export function useLocalStorage<T>(
  key: string,
  initial: T,
  parse: (stored: unknown) => T = (stored) => stored as T,
): [T, (v: T | ((prev: T) => T)) => void] {
  const [value, setValue] = useState<T>(() => {
    try {
      const stored = localStorage.getItem(key)
      return stored ? parse(JSON.parse(stored)) : initial
    } catch {
      return initial
    }
  })

  useEffect(() => {
    try {
      localStorage.setItem(key, JSON.stringify(value))
    } catch {
      // storage full or unavailable
    }
  }, [key, value])

  const update = useCallback((v: T | ((prev: T) => T)) => {
    setValue((prev) => (typeof v === 'function' ? (v as (prev: T) => T)(prev) : v))
  }, [])

  return [value, update]
}
