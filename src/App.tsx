import { useState, useCallback, useEffect, useMemo } from 'react'
import { MAX_HISTORY_SAMPLES, useAudioMeter } from './hooks/useAudioMeter'
import { useReverb } from './hooks/useReverb'
import { useLocalStorage } from './hooks/useLocalStorage'
import { useWakeLock } from './hooks/useWakeLock'
import type { Tab } from './types'
import { AlarmBanner } from './components/AlarmBanner'
import { SaveSessionForm } from './components/SaveSessionForm'
import { SavedSessions } from './components/SavedSessions'
import { Gauge } from './components/Gauge'
import { Spectrum } from './components/Spectrum'
import { HistoryGraph } from './components/HistoryGraph'
import { StatsBar } from './components/StatsBar'
import { Dosimeter } from './components/Dosimeter'
import { Reverb } from './components/Reverb'
import { SettingsPanel } from './components/SettingsPanel'
import { ReferenceLevels } from './components/ReferenceLevels'
import { Icon } from './components/Icon'
import { TabBar } from './components/TabBar'
import { StartScreen } from './components/StartScreen'
import {
  samplesToCsv,
  sessionToJson,
  downloadFile,
  formatElapsed,
  formatTimestampForFile,
} from './lib/export'
import { listSessions, saveSession, type SessionSummary } from './lib/sessions'
import { DEFAULT_SETTINGS, sanitizeSettings } from './lib/settings'

export default function App() {
  const [tab, setTab] = useState<Tab>('meter')
  const [settings, setSettings] = useLocalStorage('dbmeter-settings', DEFAULT_SETTINGS, sanitizeSettings)

  const meter = useAudioMeter(settings)
  const {
    isStarted,
    isListening,
    hasSignal,
    currentDb,
    stats,
    spectrumBands,
    history,
    error,
    elapsedMs,
    alarmActive,
    alarmEvents,
    start,
    stop,
    reset,
    getSource,
  } = meter
  const reverb = useReverb({ isListening, start, getSource })
  const wakeLock = useWakeLock(isListening)

  const [sessions, setSessions] = useState<SessionSummary[]>([])
  const [browsingSaved, setBrowsingSaved] = useState(false)
  const [savedUpTo, setSavedUpTo] = useState<number | null>(null) // last sample of the saved measurement

  const refreshSessions = useCallback(async () => {
    try {
      setSessions(await listSessions())
    } catch {
      // No storage, for example in private mode. Saving reports its own error.
    }
  }, [])

  useEffect(() => {
    void refreshSessions()
  }, [refreshSessions])

  const lastSampleT = history[history.length - 1]?.t ?? null
  const startTs = history[0]?.t ?? 0

  const handleSave = useCallback(
    async (name: string, note: string) => {
      if (lastSampleT === null) return
      await saveSession({
        id: crypto.randomUUID(),
        name,
        note,
        startTs,
        endTs: lastSampleT,
        elapsedMs,
        samples: history,
        min: stats.min,
        max: stats.max,
        avg: stats.avg,
        peak: stats.peak,
        alarmEvents,
        settings,
      })
      setSavedUpTo(lastSampleT)
      // Ask the browser not to clear the saved measurements to free space
      void navigator.storage?.persist?.().catch(() => {})
      await refreshSessions()
    },
    [alarmEvents, elapsedMs, history, lastSampleT, refreshSessions, settings, startTs, stats],
  )

  const handleStart = useCallback(() => {
    void start()
  }, [start])

  const handleStop = useCallback(() => {
    stop()
  }, [stop])

  const handleReset = useCallback(() => {
    reset()
  }, [reset])

  const handleExportCsv = useCallback(() => {
    if (history.length === 0) return
    const csv = samplesToCsv(history, settings)
    downloadFile(csv, `decibel_${formatTimestampForFile(Date.now())}.csv`, 'text/csv')
  }, [history, settings])

  const handleExportJson = useCallback(() => {
    if (history.length === 0) return
    const record = {
      id: crypto.randomUUID(),
      name: `Session ${new Date().toLocaleString()}`,
      startTs: history[0]?.t ?? Date.now(),
      endTs: history[history.length - 1]?.t ?? Date.now(),
      samples: history,
      min: stats.min,
      max: stats.max,
      avg: stats.avg,
      peak: stats.peak,
      settings,
    }
    const json = sessionToJson(record)
    downloadFile(json, `decibel_${formatTimestampForFile(Date.now())}.json`, 'application/json')
  }, [history, stats, settings])

  const headerColor = useMemo(() => {
    const db = currentDb === -Infinity ? settings.minDisplay : currentDb
    if (db < 60) return '#22c55e'
    if (db < 80) return '#eab308'
    if (db < 100) return '#f97316'
    return '#ef4444'
  }, [currentDb, settings.minDisplay])

  if (!isStarted && !browsingSaved) {
    return (
      <div className="h-[100dvh] overflow-y-auto no-scrollbar bg-meter-bg">
        <StartScreen
          onStart={handleStart}
          error={error}
          onShowSaved={
            sessions.length > 0
              ? () => {
                  setTab('history')
                  setBrowsingSaved(true)
                }
              : undefined
          }
        />
      </div>
    )
  }

  return (
    <div className="h-[100dvh] overflow-hidden bg-meter-bg flex flex-col">
      {/* Top bar */}
      <header
        className="flex flex-shrink-0 items-center justify-between gap-2 px-4 pb-1.5 border-b border-meter-border"
        style={{ paddingTop: 'max(0.375rem, env(safe-area-inset-top))' }}
      >
        <div className="flex items-center gap-2 whitespace-nowrap">
          <div
            className={`w-2.5 h-2.5 rounded-full ${isListening ? 'rec-pulse' : ''}`}
            style={{ backgroundColor: isListening ? headerColor : '#475569' }}
          />
          <span className={`text-sm font-mono text-slate-300 ${isListening ? '' : 'max-[419px]:sr-only'}`}>
            {!isListening ? 'STOPPED' : hasSignal ? 'REC' : 'NO MIC'}
          </span>
          <span className="text-xs font-mono tabular text-slate-500">{formatElapsed(elapsedMs)}</span>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2">
          {/* Portrait phones export from the History tab: there is no room here */}
          {history.length > 0 && (
            <>
              <button
                onClick={handleExportCsv}
                className="hidden sm:block short:block min-h-[44px] min-w-[44px] px-2 rounded-md bg-meter-surface border border-meter-border text-[11px] font-mono text-slate-400 hover:text-meter-glow hover:border-meter-glow/30 transition-colors"
              >
                CSV
              </button>
              <button
                onClick={handleExportJson}
                className="hidden sm:block short:block min-h-[44px] min-w-[44px] px-2 rounded-md bg-meter-surface border border-meter-border text-[11px] font-mono text-slate-400 hover:text-meter-glow hover:border-meter-glow/30 transition-colors"
              >
                JSON
              </button>
            </>
          )}
          <button
            onClick={isListening ? handleStop : handleStart}
            className={`flex items-center gap-1.5 min-h-[44px] px-3 rounded-md whitespace-nowrap text-xs font-mono font-bold transition-colors ${
              isListening
                ? 'bg-red-500/20 text-red-400 border border-red-500/30'
                : 'bg-meter-glow/20 text-meter-glow border border-meter-glow/30'
            }`}
          >
            <Icon name={isListening ? 'stop' : 'play'} className="w-3.5 h-3.5" />
            {isListening ? 'STOP' : 'START'}
          </button>
          <button
            onClick={handleReset}
            aria-label="Reset measurement"
            className="flex items-center justify-center min-h-[44px] min-w-[44px] rounded-md bg-meter-surface border border-meter-border text-slate-400 hover:text-amber-400 hover:border-amber-400/30 transition-colors"
          >
            <Icon name="reset" className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Content */}
      {/* Keyed by tab so each tab opens scrolled to the top */}
      <main key={tab} className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-4 py-3 no-scrollbar">
        {error && (
          <div role="alert" className="w-full max-w-md mx-auto mb-3 p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-sm text-red-400">
            {error}
          </div>
        )}

        {tab === 'meter' && (
          <div className="flex flex-col gap-3 w-full max-w-md mx-auto fade-in short:grid short:grid-cols-2 short:items-start short:gap-4 short:max-w-none">
            <div className="short:sticky short:top-0">
              <Gauge db={currentDb} max={stats.max} settings={settings} isListening={isListening} />
            </div>
            <div className="flex flex-col gap-3 min-w-0">
              <StatsBar stats={stats} isListening={isListening} />
              <button
                onClick={() => setTab('settings')}
                className="flex min-h-[44px] items-center justify-between px-3 rounded-lg bg-meter-surface border border-meter-border text-sm text-slate-400"
              >
                <span>
                  {settings.alarmEnabled ? `Noise alarm at ${settings.alarmThreshold} dB` : 'Noise alarm is off'}
                </span>
                <span className={alarmEvents.length > 0 ? 'text-red-400 font-bold' : ''}>
                  {alarmEvents.length > 0 ? `Exceeded ${alarmEvents.length}×` : settings.alarmEnabled ? 'Not exceeded' : 'Set up'}
                </span>
              </button>
              {isListening && wakeLock === 'unavailable' && (
                <p className="text-sm text-amber-400">
                  The screen can't be kept on here. Measuring pauses if the phone locks, so turn off auto-lock for long measurements.
                </p>
              )}
              <ReferenceLevels currentDb={currentDb} isListening={isListening} />
            </div>
          </div>
        )}

        {tab === 'spectrum' && (
          <div className="flex flex-col fade-in h-full min-h-[200px]">
            <div className="text-xs text-slate-400 font-mono uppercase tracking-wider mb-2">
              Frequency Spectrum · {settings.weighting}-weighted
            </div>
            <div className="flex-1 min-h-0 rounded-xl bg-meter-surface/30 border border-meter-border p-2">
              <Spectrum
                bands={spectrumBands}
                dynamicRange={settings.dynamicRange}
                hasSignal={hasSignal}
                isListening={isListening}
              />
            </div>
            <div className="text-[10px] text-slate-500 mt-2 text-center font-mono short:hidden">
              Logarithmic frequency scale · 48 bands · {settings.dynamicRange}dB dynamic range
            </div>
          </div>
        )}

        {tab === 'dosimeter' && (
          <div className="fade-in">
            <Dosimeter stats={stats} elapsedMs={elapsedMs} isListening={isListening} />
          </div>
        )}

        {tab === 'reverb' && (
          <div className="fade-in">
            <Reverb reverb={reverb} />
          </div>
        )}

        {tab === 'history' && (
          <div className="flex flex-col fade-in w-full max-w-2xl mx-auto">
            <div className="text-xs text-slate-400 font-mono uppercase tracking-wider mb-2">
              Level History · {formatElapsed(elapsedMs)}
            </div>
            <div className="h-[45dvh] min-h-[200px] rounded-xl bg-meter-surface/30 border border-meter-border p-2">
              <HistoryGraph
                history={history}
                isListening={isListening}
                minDisplay={settings.minDisplay}
                maxDisplay={settings.maxDisplay}
                alarmEvents={alarmEvents}
              />
            </div>
            <div className="flex items-center justify-center gap-4 mt-2 text-[10px] font-mono text-slate-500">
              <span className="flex items-center gap-1">
                <span className="w-2 h-0.5 bg-red-500" /> Max
              </span>
              <span className="flex items-center gap-1">
                <span className="w-2 h-0.5 bg-cyan-400" /> Avg/Level
              </span>
              <span className="flex items-center gap-1">
                <span className="w-2 h-0.5 bg-green-500" /> Min
              </span>
              {alarmEvents.length > 0 && (
                <span className="flex items-center gap-1">
                  <span className="w-2 h-2 bg-red-500/40" /> Alarm
                </span>
              )}
            </div>
            {history.length > 0 && (
              <div className="flex justify-center gap-3 mt-3 short:hidden">
                <button
                  onClick={handleExportCsv}
                  className="flex items-center gap-1.5 min-h-[44px] px-4 rounded-lg bg-meter-surface border border-meter-border text-xs font-mono text-slate-400 hover:text-meter-glow hover:border-meter-glow/30 transition-colors"
                >
                  <Icon name="download" className="w-4 h-4" /> Export CSV
                </button>
                <button
                  onClick={handleExportJson}
                  className="flex items-center gap-1.5 min-h-[44px] px-4 rounded-lg bg-meter-surface border border-meter-border text-xs font-mono text-slate-400 hover:text-meter-glow hover:border-meter-glow/30 transition-colors"
                >
                  <Icon name="download" className="w-4 h-4" /> Export JSON
                </button>
              </div>
            )}
            {history.length >= MAX_HISTORY_SAMPLES && (
              <p className="mt-3 text-sm text-slate-400">
                The graph keeps the last hour. Min, max and average cover the whole measurement.
              </p>
            )}
            <div className="flex flex-col gap-5 mt-4 pb-4">
              {history.length > 0 &&
                (isListening ? (
                  <p className="text-sm text-slate-400 text-center">Stop the measurement to save it.</p>
                ) : savedUpTo === lastSampleT ? (
                  <p role="status" className="text-sm text-green-400 text-center">Measurement saved.</p>
                ) : (
                  <SaveSessionForm defaultName={new Date(startTs).toLocaleString()} onSave={handleSave} />
                ))}
              <SavedSessions sessions={sessions} onChanged={refreshSessions} />
            </div>
          </div>
        )}

        {tab === 'settings' && (
          <div className="fade-in">
            <SettingsPanel
              settings={settings}
              onChange={setSettings}
              onReset={() => setSettings(DEFAULT_SETTINGS)}
              hasMicPermission={isStarted}
            />
          </div>
        )}
      </main>

      {/* Sits over the content, so the layout does not jump when the alarm comes and goes */}
      <div className="relative z-10">
        <AlarmBanner active={alarmActive} threshold={settings.alarmThreshold} />
      </div>

      {/* Bottom tabs */}
      <TabBar active={tab} onChange={setTab} isListening={isListening} />
    </div>
  )
}
