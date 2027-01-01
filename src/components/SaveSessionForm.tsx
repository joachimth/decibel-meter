import { useState } from 'react'
import { t } from '../lib/i18n'

interface SaveSessionFormProps {
  defaultName: string
  onSave: (name: string, note: string) => Promise<void>
}

const INPUT =
  'w-full px-3 py-2.5 rounded-lg bg-meter-surface border border-meter-border text-slate-200 text-base focus:border-meter-glow/40 outline-none'

export function SaveSessionForm({ defaultName, onSave }: SaveSessionFormProps) {
  const [name, setName] = useState('')
  const [note, setNote] = useState('')
  const [state, setState] = useState<'idle' | 'saving' | 'failed'>('idle')

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (state === 'saving') return
    setState('saving')
    try {
      await onSave(name.trim() || defaultName, note.trim())
      setName('')
      setNote('')
      setState('idle')
    } catch {
      setState('failed')
    }
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-2 p-3 rounded-xl bg-meter-surface/50 border border-meter-border">
      <label className="text-xs text-slate-400 font-mono uppercase tracking-wider" htmlFor="session-name">
        {t('Save measurement')}
      </label>
      <input
        id="session-name"
        className={INPUT}
        value={name}
        onChange={(e) => setName(e.target.value)}
        placeholder={defaultName}
        maxLength={80}
      />
      <input
        className={INPUT}
        value={note}
        onChange={(e) => setNote(e.target.value)}
        placeholder={t('Note (optional)')}
        aria-label={t('Note')}
        maxLength={300}
      />
      <button
        type="submit"
        disabled={state === 'saving'}
        className="min-h-[44px] rounded-lg bg-meter-glow/20 text-meter-glow border border-meter-glow/40 text-sm font-mono font-bold disabled:opacity-50"
      >
        {state === 'saving' ? t('Saving…') : t('Save')}
      </button>
      {state === 'failed' && (
        <p role="alert" className="text-sm text-red-400">
          {t('Could not save. The browser may be out of space or in private mode. Export the measurement instead.')}
        </p>
      )}
    </form>
  )
}
