import { useState, useCallback, useMemo } from 'react'
import { useAudioMeter } from './hooks/useAudioMeter'
import { useLocalStorage } from './hooks/useLocalStorage'
import type { Tab } from './types'
import { Gauge } from './components/Gauge'
import { Spectrum } from './components/Spectrum'
import { HistoryGraph } from './components/HistoryGraph'
import { StatsBar } from './components/StatsBar'
import { Dosimeter } from './components/Dosimeter'
import { SettingsPanel } from './components/SettingsPanel'
import { ReferenceLevels } from './components/ReferenceLevels'
import { Icon } from './components/Icon'
import { TabBar } from './components/TabBar'
import { StartScreen } from './components/StartScreen'
import {
  samplesToCsv,
  sessionToJson,
  downloadFile,
  formatTimestampForFile,
} from './lib/export'
import { DEFAULT_SETTINGS, sanitizeSettings } from './lib/settings'

function formatElapsed(ms: number): string {
  const totalSec = Math.floor(ms / 1000)
  const m = Math.floor(totalSec / 60)
  const s = totalSec % 60
  return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`
}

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
    start,
    stop,
    reset,
  } = meter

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

  if (!isStarted) {
    return (
      <div className="h-[100dvh] overflow-y-auto no-scrollbar bg-meter-bg">
        <StartScreen onStart={handleStart} error={error} />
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
          <span className="text-sm font-mono text-slate-300">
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
                minDisplay={settings.minDisplay}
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

        {tab === 'history' && (
          <div className="flex flex-col fade-in h-full min-h-[200px]">
            <div className="text-xs text-slate-400 font-mono uppercase tracking-wider mb-2">
              Level History · {formatElapsed(elapsedMs)}
            </div>
            <div className="flex-1 min-h-0 rounded-xl bg-meter-surface/30 border border-meter-border p-2">
              <HistoryGraph
                history={history}
                isListening={isListening}
                minDisplay={settings.minDisplay}
                maxDisplay={settings.maxDisplay}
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

      {/* Bottom tabs */}
      <TabBar active={tab} onChange={setTab} isListening={isListening} />
    </div>
  )
}
