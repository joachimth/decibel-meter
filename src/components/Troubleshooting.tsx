import { useEffect, useState } from 'react'
import type { Health, MicInfo } from '../hooks/useAudioMeter'
import { fmt, t } from '../lib/i18n'

interface TroubleshootingProps {
  getHealth: () => Health
  mic: MicInfo | null
}

/** Facts to send along when something does not work on a phone. Technical names stay in English. */
function describe(h: Health, mic: MicInfo | null): [string, string][] {
  const seconds = (h.now - h.startedAt) / 1000
  const received = h.samples / h.sampleRate
  const graphSeconds = (h.graphLastAt - h.graphStartedAt) / 1000
  return [
    ['Version', `${__APP_VERSION__} (${__BUILD_DATE__})`],
    ['Microphone', mic ? `${mic.label || '?'}${mic.processed ? ' (processed)' : ''}` : '-'],
    ['Audio state', h.state],
    ['Sample rate', h.sampleRate ? `${h.sampleRate} Hz` : '-'],
    ['Sound received', h.sampleRate && h.state !== 'stopped' ? `${fmt(Math.min(100, (received / seconds) * 100), 1)}%` : '-'],
    ['Longest gap', `${Math.round(h.longestGapMs)} ms`],
    ['Interruptions', String(h.interruptions)],
    ['Spectrum speed', graphSeconds > 0.5 ? `${Math.round(h.graphFrames / graphSeconds)} fps` : '-'],
    ['Spectrum without sound', h.graphFrames ? `${fmt((h.graphEmpty / h.graphFrames) * 100, 1)}%` : '-'],
    ['Home screen app', window.matchMedia?.('(display-mode: standalone)').matches ? 'yes' : 'no'],
    ['Screen', `${window.innerWidth}×${window.innerHeight} @${window.devicePixelRatio}`],
    ['Browser', navigator.userAgent],
  ]
}

export function Troubleshooting({ getHealth, mic }: TroubleshootingProps) {
  const [open, setOpen] = useState(false)
  const [health, setHealth] = useState(getHealth)
  const [copied, setCopied] = useState<boolean | null>(null)

  useEffect(() => {
    if (!open) return
    setHealth(getHealth())
    const timer = setInterval(() => setHealth(getHealth()), 1000)
    return () => clearInterval(timer)
  }, [getHealth, open])

  const rows = describe(health, mic)
  const copy = () => {
    const text = rows.map(([k, v]) => `${k}: ${v}`).join('\n')
    Promise.resolve(navigator.clipboard?.writeText(text) ?? Promise.reject()).then(
      () => setCopied(true),
      () => setCopied(false),
    )
  }

  return (
    <details className="text-[13px] text-slate-400" onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary className="min-h-[44px] py-3 cursor-pointer text-sm font-medium text-slate-300">{t('Troubleshooting')}</summary>
      <p className="mb-2">
        {t('Does the graph freeze or look wrong? Open Spectrum for 10 seconds while measuring, come back here, and copy this.')}
      </p>
      <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 font-mono text-[11px] select-text">
        {rows.map(([k, v]) => (
          <div key={k} className="contents">
            <dt>{k}</dt>
            <dd className="break-words min-w-0 text-slate-200">{v}</dd>
          </div>
        ))}
      </dl>
      <button onClick={copy} className="mt-3 min-h-[44px] px-4 rounded-lg bg-meter-surface border border-meter-border text-sm text-slate-300">
        {t('Copy')}
      </button>
      {copied !== null && (
        <span role="status" className="ml-3 text-sm">
          {copied ? t('Copied.') : t('Could not copy. Take a screenshot instead.')}
        </span>
      )}
    </details>
  )
}
