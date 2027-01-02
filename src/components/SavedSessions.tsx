import { useEffect, useRef, useState } from 'react'
import type { HistorySample } from '../types'
import { deliverFile, formatElapsed, formatTimestampForFile, samplesToCsv, sessionToJson } from '../lib/export'
import { deleteSession, loadSamples, updateSession, type SessionSummary } from '../lib/sessions'
import { fmt, isDanish, locale, t } from '../lib/i18n'
import { shareReport } from '../lib/report'
import { createBackup, restoreBackup } from '../lib/backup'
import { BAND_LABELS } from '../lib/spectrum'
import { BandGraph } from './BandGraph'
import { ComparisonGraph } from './ComparisonGraph'
import { LevelAnalysis } from './LevelAnalysis'

const COLORS = ['#00e5ff', '#f59e0b']
const BUTTON =
  'min-h-[44px] px-3 rounded-lg bg-meter-surface border border-meter-border text-sm font-mono text-slate-300'
const INPUT =
  'w-full min-h-[44px] px-3 rounded-lg bg-meter-surface border border-meter-border text-slate-200 text-base focus:border-meter-glow/40 outline-none'

interface SavedSessionsProps {
  sessions: SessionSummary[]
  onChanged: () => Promise<void>
}

export function SavedSessions({ sessions, onChanged }: SavedSessionsProps) {
  const [openId, setOpenId] = useState<string | null>(null)
  const [picked, setPicked] = useState<string[] | null>(null) // null when not comparing

  if (sessions.length === 0) return <Backup sessions={sessions} onChanged={onChanged} />

  const pair = (picked ?? [])
    .map((id) => sessions.find((s) => s.id === id))
    .filter((s): s is SessionSummary => s !== undefined)

  const tap = (id: string) => {
    if (picked === null) {
      setOpenId(openId === id ? null : id)
    } else if (picked.includes(id)) {
      setPicked(picked.filter((p) => p !== id))
    } else {
      setPicked([...picked, id].slice(-2))
    }
  }

  return (
    <section className="flex flex-col gap-2">
      <div className="flex min-h-[44px] items-center justify-between">
        <h2 className="text-xs text-slate-400 font-mono uppercase tracking-wider">{t('Saved measurements')}</h2>
        {(sessions.length > 1 || picked !== null) && (
          <button
            className={BUTTON}
            onClick={() => {
              setOpenId(null)
              setPicked(picked === null ? [] : null)
            }}
          >
            {picked === null ? t('Compare') : t('Done')}
          </button>
        )}
      </div>

      {picked !== null && pair.length < 2 && (
        <p className="text-sm text-slate-400">{t('Choose two measurements to compare.')}</p>
      )}
      {pair.length === 2 && <Comparison key={pair.map((s) => s.id).join()} a={pair[0]} b={pair[1]} />}

      {sessions.map((s) => {
        const pick = picked?.indexOf(s.id) ?? -1
        return (
          <div key={s.id} className="rounded-xl bg-meter-surface/50 border border-meter-border">
            <button
              className="flex w-full min-h-[56px] items-center gap-3 px-3 py-2 text-left"
              onClick={() => tap(s.id)}
              aria-expanded={picked === null ? openId === s.id : undefined}
              aria-pressed={picked !== null ? pick >= 0 : undefined}
            >
              {picked !== null && (
                <span
                  className="w-4 h-4 flex-shrink-0 rounded-full border-2 border-slate-500"
                  style={pick >= 0 ? { backgroundColor: COLORS[pick], borderColor: COLORS[pick] } : undefined}
                />
              )}
              <span className="flex-1 min-w-0">
                <span className="block truncate text-base text-slate-200">{s.draft ? t('Recovered measurement') : s.name}</span>
                <span className="block truncate text-xs text-slate-400">
                  {new Date(s.startTs).toLocaleDateString(locale())} · {formatElapsed(s.elapsedMs)}
                  {s.note && ` · ${s.note}`}
                </span>
              </span>
              <span className="text-right font-mono tabular text-slate-200">
                {fmt(s.avg)}
                <span className="block text-[11px] text-slate-400">{t('avg')} dB({s.settings.weighting})</span>
              </span>
            </button>
            {openId === s.id && <Details key={s.id} session={s} onChanged={onChanged} />}
          </div>
        )
      })}
      <Backup sessions={sessions} onChanged={onChanged} />
    </section>
  )
}

/** Move the measurements to another phone, or keep them safe. */
function Backup({ sessions, onChanged }: SavedSessionsProps) {
  const fileRef = useRef<HTMLInputElement>(null)
  const [message, setMessage] = useState<string | null>(null)

  const save = async () => {
    try {
      const text = await createBackup(sessions)
      await deliverFile(text, `decibel_backup_${formatTimestampForFile(Date.now())}.json`, 'application/json')
      setMessage(null)
    } catch {
      setMessage(t('Could not make the backup.'))
    }
  }
  const restore = async (file: File) => {
    try {
      const added = await restoreBackup(await file.text(), sessions)
      await onChanged()
      setMessage(added === 0 ? t('All of them are here already.') : t('Added {n} measurements.', { n: added }))
    } catch {
      setMessage(t('That file is not a backup from this app.'))
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-2 mt-2">
      {sessions.length > 0 && (
        <button className={BUTTON} onClick={() => void save()}>
          {t('Back up all')}
        </button>
      )}
      <button className={BUTTON} onClick={() => fileRef.current?.click()}>
        {t('Restore backup')}
      </button>
      <input
        ref={fileRef}
        type="file"
        accept=".json,application/json"
        className="hidden"
        aria-label={t('Restore backup')}
        onChange={(e) => {
          const file = e.target.files?.[0]
          e.target.value = ''
          if (file) void restore(file)
        }}
      />
      {message && <p role="status" className="w-full text-sm text-slate-300">{message}</p>}
    </div>
  )
}

function useSamples(id: string): { samples: HistorySample[] | null; failed: boolean } {
  const [samples, setSamples] = useState<HistorySample[] | null>(null)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    let stale = false
    loadSamples(id).then(
      (s) => !stale && setSamples(s),
      () => !stale && setFailed(true),
    )
    return () => {
      stale = true
    }
  }, [id])
  return { samples, failed }
}

function Details({ session, onChanged }: { session: SessionSummary; onChanged: () => Promise<void> }) {
  const { samples, failed } = useSamples(session.id)
  const [name, setName] = useState(session.draft ? '' : session.name)
  const [note, setNote] = useState(session.note)
  const [confirming, setConfirming] = useState(false)
  const [error, setError] = useState(false)
  const edited = name.trim() !== (session.draft ? '' : session.name) || note.trim() !== session.note

  const run = async (work: Promise<void>) => {
    setError(false)
    try {
      await work
      await onChanged()
    } catch {
      setError(true)
    }
  }

  const exportAs = (type: 'csv' | 'json') => {
    if (!samples) return
    const file = `decibel_${formatTimestampForFile(session.startTs)}.${type}`
    if (type === 'csv') void deliverFile(samplesToCsv(samples, session.settings, isDanish()), file, 'text/csv')
    else void deliverFile(sessionToJson({ ...session, samples }), file, 'application/json')
  }

  const { minDisplay, maxDisplay, weighting } = session.settings

  return (
    <div className="flex flex-col gap-3 px-3 pb-3">
      {samples ? (
        <LevelAnalysis
          samples={samples}
          avg={session.avg}
          isListening={false}
          minDisplay={minDisplay}
          maxDisplay={maxDisplay}
          alarmEvents={session.alarmEvents}
          markers={session.markers ?? []}
          onMarkers={(markers) => void run(updateSession(session.id, { markers }))}
          graphClass="h-52"
        />
      ) : (
        <div className="h-52" />
      )}
      {session.spectrum && (
        <div>
          <h3 className="text-sm font-medium text-slate-300">{t('Average spectrum')}</h3>
          <BandGraph series={[{ levels: session.spectrum, color: COLORS[0] }]} />
        </div>
      )}
      <p className="text-sm text-slate-300 tabular">
        {t('Min')} {fmt(session.min)} · {t('avg')} {fmt(session.avg)} · {t('max {db}', { db: fmt(session.max) })} dB({weighting})
        {session.stats && ` · L10 ${fmt(session.stats.l10)} · L90 ${fmt(session.stats.l90)} · LCpeak ${fmt(session.peak)}`}
        {session.alarmEvents.length > 0 &&
          ` · ${t('alarm limit exceeded {n}×', { n: session.alarmEvents.length })}`}
      </p>
      <input className={INPUT} aria-label={t('Name')} value={name} maxLength={80} onChange={(e) => setName(e.target.value)} />
      <input
        className={INPUT}
        aria-label={t('Note')}
        placeholder={t('Note (optional)')}
        value={note}
        maxLength={300}
        onChange={(e) => setNote(e.target.value)}
      />
      {edited && (
        <button
          className={BUTTON}
          disabled={!name.trim()}
          onClick={() => void run(updateSession(session.id, { name: name.trim(), note: note.trim() }))}
        >
          {t('Save changes')}
        </button>
      )}
      {confirming ? (
        <div className="flex flex-wrap items-center gap-2">
          <span className="flex-1 text-sm text-slate-300">{t('Delete this measurement?')}</span>
          <button className={BUTTON} onClick={() => setConfirming(false)}>
            {t('Cancel')}
          </button>
          <button
            className="min-h-[44px] px-3 rounded-lg bg-red-500/20 border border-red-500/40 text-sm font-mono text-red-400"
            onClick={() => void run(deleteSession(session.id))}
          >
            {t('Delete')}
          </button>
        </div>
      ) : (
        <div className="flex flex-wrap gap-2">
          <button className={BUTTON} disabled={!samples} onClick={() => samples && void shareReport({ ...session, samples })}>
            {t('Report')}
          </button>
          <button className={BUTTON} disabled={!samples} onClick={() => exportAs('csv')}>
            CSV
          </button>
          <button className={BUTTON} disabled={!samples} onClick={() => exportAs('json')}>
            JSON
          </button>
          <button className={`${BUTTON} ml-auto`} onClick={() => setConfirming(true)}>
            {t('Delete…')}
          </button>
        </div>
      )}
      {(error || failed) && (
        <p role="alert" className="text-sm text-red-400">
          {failed ? t('Could not load this measurement.') : t('Could not store the change. Try again.')}
        </p>
      )}
    </div>
  )
}

function Comparison({ a, b }: { a: SessionSummary; b: SessionSummary }) {
  const sa = useSamples(a.id)
  const sb = useSamples(b.id)
  const pair = [a, b]
  const rows = [
    { label: t('Average'), values: [a.avg, b.avg] },
    { label: t('Min'), values: [a.min, b.min] },
    { label: t('Max'), values: [a.max, b.max] },
  ]
  const different =
    a.settings.weighting !== b.settings.weighting ||
    a.settings.calibrationOffset !== b.settings.calibrationOffset ||
    a.settings.responseTime !== b.settings.responseTime

  return (
    <div className="flex flex-col gap-3 p-3 rounded-xl bg-meter-surface/50 border border-meter-border">
      {sa.samples && sb.samples && (
        <ComparisonGraph
          series={[sa.samples, sb.samples].map((samples, i) => ({ samples, color: COLORS[i] }))}
          minDisplay={Math.min(a.settings.minDisplay, b.settings.minDisplay)}
          maxDisplay={Math.max(a.settings.maxDisplay, b.settings.maxDisplay)}
        />
      )}
      {(sa.failed || sb.failed) && (
        <p role="alert" className="text-sm text-red-400">
          {t('Could not load the graph.')}
        </p>
      )}
      <table className="w-full table-fixed text-sm text-slate-300 tabular">
        <thead>
          <tr>
            <th className="w-20" />
            {pair.map((s, i) => (
              <th key={s.id} className="truncate px-1 text-right font-medium" style={{ color: COLORS[i] }}>
                {s.name}
              </th>
            ))}
            <th className="w-20 text-right font-medium">{t('Change')}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(({ label, values: [x, y] }) => (
            <tr key={label}>
              <td className="py-1 text-slate-400">{label}</td>
              <td className="px-1 text-right">{fmt(x)}</td>
              <td className="px-1 text-right">{fmt(y)}</td>
              <td className="text-right">
                {Number.isFinite(y - x) ? `${y > x ? '+' : ''}${fmt(y - x)} dB` : '--'}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {a.spectrum && b.spectrum && (
        <div>
          <h3 className="text-sm font-medium text-slate-300">{t('Average spectrum')}</h3>
          <BandGraph series={[a.spectrum, b.spectrum].map((levels, i) => ({ levels, color: COLORS[i] }))} />
          <BiggestChange a={a.spectrum} b={b.spectrum} />
        </div>
      )}
      {different && (
        <p className="text-sm text-amber-400">
          {t('These were measured with different weighting, response time or calibration, so the numbers are not directly comparable.')}
        </p>
      )}
    </div>
  )
}

/** Says in words where the two measurements differ most. Only among bands loud enough to matter. */
function BiggestChange({ a, b }: { a: number[]; b: number[] }) {
  const loudest = Math.max(...a, ...b)
  let band = -1
  let change = 0
  a.forEach((x, i) => {
    const diff = b[i] - x
    if (Math.max(x, b[i]) > loudest - 30 && Number.isFinite(diff) && Math.abs(diff) > Math.abs(change)) {
      band = i
      change = diff
    }
  })
  if (band < 0 || Math.abs(change) < 1) return null
  return (
    <p className="mt-1 text-sm text-slate-300">
      {t(change < 0 ? 'Biggest change: {db} dB lower around {hz} Hz' : 'Biggest change: {db} dB higher around {hz} Hz', {
        db: fmt(Math.abs(change)),
        hz: BAND_LABELS[band],
      })}
    </p>
  )
}
