import { useState, useCallback, useEffect, useRef } from 'react'
import { useAudioMeter } from './hooks/useAudioMeter'
import { useReverb } from './hooks/useReverb'
import { useLocalStorage } from './hooks/useLocalStorage'
import { useWakeLock } from './hooks/useWakeLock'
import type { ResponseTime, Tab, Weighting } from './types'
import { AlarmBanner } from './components/AlarmBanner'
import { SaveSessionForm } from './components/SaveSessionForm'
import { SavedSessions } from './components/SavedSessions'
import { Gauge } from './components/Gauge'
import { Spectrum } from './components/Spectrum'
import { BandGraph } from './components/BandGraph'
import { LevelAnalysis } from './components/LevelAnalysis'
import { StatsBar } from './components/StatsBar'
import { ConfirmButton } from './components/ConfirmButton'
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
  deliverFile,
  formatElapsed,
  formatTimestampForFile,
} from './lib/export'
import type { Marker } from './lib/analysis'
import { isDanish, locale, setLanguage, t } from './lib/i18n'
import { levelColor } from './lib/reference'
import { shareReport } from './lib/report'
import { deleteSession, listSessions, saveSession, updateSession, type SavedSession, type SessionSummary } from './lib/sessions'
import { DEFAULT_SETTINGS, sanitizeSettings } from './lib/settings'

const DRAFT_AFTER_MS = 60_000 // shorter measurements are quick to repeat
const DRAFT_EVERY_MS = 30_000

const QUICK = 'min-h-[44px] min-w-[44px] px-2.5 text-sm border -ml-px first:ml-0 first:rounded-l-lg last:rounded-r-lg'
const QUICK_ON = 'relative bg-meter-glow/20 text-meter-glow border-meter-glow/40'
const QUICK_OFF = 'bg-meter-surface text-slate-400 border-meter-border'

export default function App() {
  const [tab, setTab] = useState<Tab>('meter')
  const [settings, setSettings] = useLocalStorage('dbmeter-settings', DEFAULT_SETTINGS, sanitizeSettings)
  setLanguage(settings.language)

  const meter = useAudioMeter(settings)
  const {
    isStarted,
    isListening,
    hasSignal,
    clipping,
    currentDb,
    stats,
    history,
    error,
    elapsedMs,
    alarmActive,
    alarmEvents,
    start,
    stop,
    reset,
    mic,
    mics,
    listen,
    getSpectrum,
    getAverageSpectrum,
    getHealth,
    getEnergy,
  } = meter
  const reverb = useReverb({ isListening, start, listen })
  const wakeLock = useWakeLock(isListening)

  const [sessions, setSessions] = useState<SessionSummary[]>([])
  const [browsingSaved, setBrowsingSaved] = useState(false)
  const [savedUpTo, setSavedUpTo] = useState<number | null>(null) // last sample of the saved measurement

  const [markers, setMarkers] = useState<Marker[]>([])
  const savedId = useRef<string | null>(null)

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
  const unsaved = lastSampleT !== null && savedUpTo !== lastSampleT

  const sessionName = new Date(startTs).toLocaleString(locale(), { dateStyle: 'medium', timeStyle: 'short' })
  const sessionId = useRef<string>()
  const currentSession = (): SavedSession => ({
    id: (sessionId.current ??= crypto.randomUUID()),
    name: sessionName,
    note: '',
    startTs,
    endTs: lastSampleT ?? startTs,
    elapsedMs,
    samples: history,
    min: stats.min,
    max: stats.max,
    avg: stats.avg,
    peak: stats.peak,
    stats,
    alarmEvents,
    markers,
    spectrum: getAverageSpectrum() ?? undefined,
    settings,
  })

  // iOS can close the app at any time. Keep a copy, so a long measurement is not lost.
  const storeDraft = useRef(() => {})
  storeDraft.current = () => {
    if (elapsedMs < DRAFT_AFTER_MS || !unsaved) return
    void saveSession({ ...currentSession(), draft: true }).catch(() => {})
  }
  useEffect(() => {
    if (!isListening) return
    const store = () => storeDraft.current()
    const timer = setInterval(store, DRAFT_EVERY_MS)
    const onHide = () => document.hidden && store()
    document.addEventListener('visibilitychange', onHide)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', onHide)
      store()
    }
  }, [isListening])

  const handleSave = async (name: string, note: string) => {
    if (lastSampleT === null) return
    const session = { ...currentSession(), name, note }
    await saveSession(session)
    savedId.current = session.id
    sessionId.current = undefined // measuring on and saving again makes a second one
    setSavedUpTo(lastSampleT)
    // Ask the browser not to clear the saved measurements to free space
    void navigator.storage?.persist?.().catch(() => {})
    await refreshSessions()
  }

  const handleReset = () => {
    if (sessionId.current) void deleteSession(sessionId.current).catch(() => {})
    sessionId.current = undefined
    savedId.current = null
    setMarkers([])
    reset()
  }

  const handleMarkers = (next: Marker[]) => {
    setMarkers(next)
    // Notes are often written after saving
    if (!unsaved && savedId.current) {
      void updateSession(savedId.current, { markers: next }).then(refreshSessions, () => {})
    }
  }
  const addMarker = () => setMarkers([...markers, { t: Date.now(), text: '' }])

  const handleMic = (micId: string) => {
    setSettings({ ...settings, micId })
    if (isListening) {
      stop()
      restart.current = true
    }
  }
  // Start again once the new choice is in place
  const restart = useRef(false)
  useEffect(() => {
    if (!restart.current) return
    restart.current = false
    void start()
  }, [settings.micId, start])

  const fileName = (type: string) => `decibel_${formatTimestampForFile(startTs)}.${type}`
  const handleReport = () => void shareReport(currentSession())
  const handleExportCsv = () =>
    void deliverFile(samplesToCsv(history, settings, isDanish()), fileName('csv'), 'text/csv')
  const handleExportJson = () =>
    void deliverFile(sessionToJson(currentSession()), fileName('json'), 'application/json')

  if (!isStarted && !browsingSaved) {
    return (
      <div className="h-[100dvh] overflow-y-auto no-scrollbar bg-meter-bg">
        <StartScreen
          onStart={() => void start()}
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

  const averageSpectrum = tab === 'history' ? getAverageSpectrum() : null
  const markButton = isListening && (
    <button
      onClick={addMarker}
      className="flex w-full min-h-[44px] items-center justify-between px-3 rounded-lg bg-meter-surface border border-meter-border text-sm text-slate-300"
    >
      <span className="flex items-center gap-2">
        <Icon name="mark" className="w-4 h-4 text-amber-400" /> {t('Mark this moment')}
      </span>
      {markers.length > 0 && <span className="text-amber-400">{t('{n} marked', { n: markers.length })}</span>}
    </button>
  )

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
            style={{ backgroundColor: isListening ? levelColor(currentDb) : '#475569' }}
          />
          <span className={`text-sm font-mono text-slate-300 ${isListening ? '' : 'max-[419px]:sr-only'}`}>
            {!isListening ? t('STOPPED') : hasSignal ? t('MEASURING') : t('NO SOUND')}
          </span>
          <span className="text-xs font-mono tabular text-slate-400">{formatElapsed(elapsedMs)}</span>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2">
          <button
            onClick={isListening ? stop : () => void start()}
            className={`flex items-center gap-1.5 min-h-[44px] px-3 rounded-md whitespace-nowrap text-xs font-mono font-bold transition-colors ${
              isListening
                ? 'bg-red-500/20 text-red-400 border border-red-500/30'
                : 'bg-meter-glow/20 text-meter-glow border border-meter-glow/30'
            }`}
          >
            <Icon name={isListening ? 'stop' : 'play'} className="w-3.5 h-3.5" />
            {isListening ? t('STOP') : t('START')}
          </button>
          <ConfirmButton
            ask={unsaved && elapsedMs > 10_000}
            onConfirm={handleReset}
            label={t('Reset measurement')}
            className="flex items-center justify-center min-h-[44px] min-w-[44px] px-2 rounded-md bg-meter-surface border border-meter-border text-slate-400 transition-colors"
          >
            <Icon name="reset" className="w-4 h-4" />
          </ConfirmButton>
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

        {clipping && (
          <div role="alert" className="w-full max-w-md mx-auto mb-3 p-3 rounded-lg bg-amber-500/10 border border-amber-500/30 text-sm text-amber-400">
            {t('Too loud for the microphone. The real level is higher than shown.')}
          </div>
        )}

        {tab === 'meter' && (
          <div className="flex flex-col gap-3 w-full max-w-md mx-auto fade-in short:grid short:grid-cols-2 short:items-start short:gap-4 short:max-w-none">
            <div className="short:sticky short:top-0">
              <Gauge db={currentDb} max={stats.max} settings={settings} isListening={isListening} />
              <div className="flex flex-wrap justify-center gap-2">
                <div className="flex" role="group" aria-label={t('Frequency weighting')}>
                  {(['A', 'C', 'Z'] as Weighting[]).map((w) => (
                    <button
                      key={w}
                      onClick={() => setSettings({ ...settings, weighting: w })}
                      aria-pressed={settings.weighting === w}
                      className={`${QUICK} ${settings.weighting === w ? QUICK_ON : QUICK_OFF}`}
                    >
                      {w}
                    </button>
                  ))}
                </div>
                <div className="flex" role="group" aria-label={t('Response time')}>
                  {(['fast', 'slow', 'impulse'] as ResponseTime[]).map((rt) => (
                    <button
                      key={rt}
                      onClick={() => setSettings({ ...settings, responseTime: rt })}
                      aria-pressed={settings.responseTime === rt}
                      className={`${QUICK} capitalize ${settings.responseTime === rt ? QUICK_ON : QUICK_OFF}`}
                    >
                      {t(rt)}
                    </button>
                  ))}
                </div>
              </div>
            </div>
            <div className="flex flex-col gap-3 min-w-0">
              <StatsBar stats={stats} weighting={settings.weighting} responseTime={settings.responseTime} />
              {markButton}
              <button
                onClick={() => setTab('settings')}
                className="flex min-h-[44px] items-center justify-between px-3 rounded-lg bg-meter-surface border border-meter-border text-sm text-slate-400"
              >
                <span>
                  {settings.alarmEnabled ? t('Noise alarm at {db} dB', { db: settings.alarmThreshold }) : t('Noise alarm is off')}
                </span>
                <span className={alarmEvents.length > 0 ? 'text-red-400 font-bold' : ''}>
                  {alarmEvents.length > 0 ? t('Exceeded {n}×', { n: alarmEvents.length }) : settings.alarmEnabled ? t('Not exceeded') : t('Set up')}
                </span>
              </button>
              {isListening && wakeLock === 'unavailable' && (
                <p className="text-sm text-amber-400">
                  {t("The screen can't be kept on here. Measuring pauses if the phone locks, so turn off auto-lock for long measurements.")}
                </p>
              )}
              <ReferenceLevels currentDb={Math.round(currentDb)} isListening={isListening} />
            </div>
          </div>
        )}

        {tab === 'spectrum' && (
          <div className="flex flex-col fade-in h-full min-h-[240px] w-full max-w-3xl mx-auto">
            <div className="flex-1 min-h-0">
              <Spectrum
                getSpectrum={getSpectrum}
                dynamicRange={settings.dynamicRange}
                hasSignal={hasSignal}
                isListening={isListening}
              />
            </div>
            <div className="text-[11px] text-slate-400 mt-1 text-center short:hidden">
              {t('Third-octave bands in Hz, {w}-weighted', { w: settings.weighting })}
            </div>
          </div>
        )}

        {tab === 'dosimeter' && (
          <div className="fade-in">
            <Dosimeter
              stats={stats}
              elapsedMs={elapsedMs}
              standardId={settings.doseStandard}
              onStandard={(doseStandard) => setSettings({ ...settings, doseStandard })}
            />
          </div>
        )}

        {tab === 'reverb' && (
          <div className="fade-in">
            <Reverb reverb={reverb} />
          </div>
        )}

        {tab === 'history' && (
          <div className="flex flex-col fade-in w-full max-w-2xl mx-auto">
            <LevelAnalysis
              samples={history}
              avg={stats.avg}
              isListening={isListening}
              minDisplay={settings.minDisplay}
              maxDisplay={settings.maxDisplay}
              alarmEvents={alarmEvents}
              markers={markers}
              onMarkers={handleMarkers}
              graphClass="h-[45dvh] min-h-[200px] rounded-xl bg-meter-surface/30 border border-meter-border p-2"
            />
            {markButton && <div className="mt-3">{markButton}</div>}
            {averageSpectrum && (
              <section className="mt-4">
                <h3 className="text-sm font-medium text-slate-300">
                  {t('Average spectrum')}, dB({settings.weighting})
                </h3>
                <BandGraph series={[{ levels: averageSpectrum, color: '#00e5ff' }]} />
              </section>
            )}
            {history.length > 1 && (
              <div className="flex justify-center gap-2 mt-3">
                {[
                  { label: t('Report'), onClick: handleReport },
                  { label: 'CSV', onClick: handleExportCsv },
                  { label: 'JSON', onClick: handleExportJson },
                ].map((b) => (
                  <button
                    key={b.label}
                    onClick={b.onClick}
                    className="flex items-center gap-1.5 min-h-[44px] px-4 rounded-lg bg-meter-surface border border-meter-border text-sm text-slate-300 hover:text-meter-glow transition-colors"
                  >
                    <Icon name="download" className="w-4 h-4" /> {b.label}
                  </button>
                ))}
              </div>
            )}
            <div className="flex flex-col gap-5 mt-4 pb-4">
              {history.length > 0 &&
                (isListening ? (
                  <p className="text-sm text-slate-400 text-center">{t('Stop the measurement to save it.')}</p>
                ) : !unsaved ? (
                  <p role="status" className="text-sm text-green-400 text-center">{t('Measurement saved.')}</p>
                ) : (
                  <SaveSessionForm defaultName={sessionName} onSave={handleSave} />
                ))}
              <SavedSessions sessions={sessions.filter((s) => s.id !== sessionId.current)} onChanged={refreshSessions} />
            </div>
          </div>
        )}

        {tab === 'settings' && (
          <div className="fade-in">
            <SettingsPanel
              settings={settings}
              onChange={setSettings}
              onReset={() => setSettings({ ...DEFAULT_SETTINGS, language: settings.language })}
              isListening={isListening}
              mic={mic}
              mics={mics}
              onMic={handleMic}
              start={start}
              getEnergy={getEnergy}
              getHealth={getHealth}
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
