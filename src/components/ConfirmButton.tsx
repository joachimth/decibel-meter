import { useEffect, useState, type ReactNode } from 'react'
import { t } from '../lib/i18n'

interface ConfirmButtonProps {
  onConfirm: () => void
  /** False when there is nothing to lose, and one tap is enough */
  ask: boolean
  label?: string
  className: string
  children: ReactNode
}

/** Asks once more on the button itself before something is lost. */
export function ConfirmButton({ onConfirm, ask, label, className, children }: ConfirmButtonProps) {
  const [asking, setAsking] = useState(false)

  useEffect(() => {
    if (!asking) return
    const timer = setTimeout(() => setAsking(false), 4000)
    return () => clearTimeout(timer)
  }, [asking])

  return (
    <button
      aria-label={asking ? undefined : label}
      className={`${className} ${asking ? '!border-red-500/60 !text-red-400' : ''}`}
      onClick={() => {
        if (ask && !asking) return setAsking(true)
        setAsking(false)
        onConfirm()
      }}
    >
      {asking ? <span className="text-xs font-bold whitespace-nowrap">{t('Delete?')}</span> : children}
    </button>
  )
}
