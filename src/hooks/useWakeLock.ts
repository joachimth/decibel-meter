import { useEffect, useState } from 'react'

export type WakeLockStatus = 'off' | 'on' | 'unavailable'

/**
 * Keep the screen awake while `active` is true. The browser drops the lock
 * whenever the page is hidden, so it is requested again when the page returns.
 */
export function useWakeLock(active: boolean): WakeLockStatus {
  const [status, setStatus] = useState<WakeLockStatus>('off')

  useEffect(() => {
    if (!active) {
      setStatus('off')
      return
    }
    if (!('wakeLock' in navigator)) {
      setStatus('unavailable')
      return
    }

    let disposed = false
    let pending = false
    let sentinel: WakeLockSentinel | null = null

    const acquire = async () => {
      if (disposed || pending || document.visibilityState !== 'visible') return
      if (sentinel && !sentinel.released) return
      pending = true
      try {
        const lock = await navigator.wakeLock.request('screen')
        if (disposed) {
          void lock.release().catch(() => {})
          return
        }
        sentinel = lock
        setStatus('on')
        lock.addEventListener('release', () => {
          if (!disposed && sentinel === lock) setStatus('off')
        })
      } catch {
        // Refused, for example in low power mode
        if (!disposed) setStatus('unavailable')
      } finally {
        pending = false
      }
    }

    const onVisibility = () => void acquire()
    void acquire()
    document.addEventListener('visibilitychange', onVisibility)

    return () => {
      disposed = true
      document.removeEventListener('visibilitychange', onVisibility)
      void sentinel?.release().catch(() => {})
    }
  }, [active])

  return status
}
