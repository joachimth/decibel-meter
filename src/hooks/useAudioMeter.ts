import { useRef, useState, useCallback, useEffect } from 'react'
import type { MeterSettings, MeterStats, HistorySample } from '../types'
import { LevelEngine } from '../lib/engine'
import { AverageSpectrum, SpectrumAnalyser } from '../lib/spectrum'
import { AlarmTracker, type AlarmConfig, type AlarmEvent } from '../lib/alarm'
import { DOSE_STANDARDS } from '../lib/reference'
import { t } from '../lib/i18n'

/** dB SPL at RMS 1.0. Phone mics clip around 110-125 dB SPL; 115 is a realistic default. */
export const DBFS_REFERENCE = 115
const LEVEL_INTERVAL_MS = 50 // needle and number
const STATS_INTERVAL_MS = 250
const SIGNAL_LOST_MS = 1500 // no samples at all: interrupted by a call, or the page was asleep
const SPECTRUM_LOST_MS = 300
const CLIP_SHOWN_MS = 3000

/**
 * Passes every microphone sample on to the page. An AnalyserNode only shows the
 * latest block when asked, so sound between two screen updates would be lost.
 */
const RECORDER_WORKLET = `
registerProcessor('sample-recorder', class extends AudioWorkletProcessor {
  constructor() {
    super()
    this.buf = new Float32Array(1024)
    this.n = 0
  }
  process(inputs) {
    const input = inputs[0][0]
    if (input) {
      this.buf.set(input, this.n)
      this.n += input.length
      if (this.n >= this.buf.length) {
        this.port.postMessage(this.buf, [this.buf.buffer])
        this.buf = new Float32Array(1024)
        this.n = 0
      }
    }
    return true
  }
})`

const EMPTY_STATS: MeterStats = {
  min: -Infinity,
  max: -Infinity,
  avg: -Infinity,
  peak: -Infinity,
  laeq: -Infinity,
  l10: -Infinity,
  l50: -Infinity,
  l90: -Infinity,
  lastMinute: -Infinity,
  doses: DOSE_STANDARDS.map(() => 0),
}

const alarmConfig = (s: MeterSettings): AlarmConfig => ({
  threshold: s.alarmEnabled ? s.alarmThreshold : Infinity,
  holdMs: s.alarmHoldSec * 1000,
})

export interface MicInfo {
  label: string
  /** The device reports that it still changes the sound, for example the volume */
  processed: boolean
}

interface AudioGraph {
  stream: MediaStream
  ctx: AudioContext
}

function closeGraph(stream: MediaStream | null, ctx: AudioContext | null) {
  stream?.getTracks().forEach((track) => {
    track.onended = null
    track.stop()
  })
  if (ctx) {
    ctx.onstatechange = null
    ctx.close().catch(() => {})
  }
}

function describeError(err: unknown): string {
  const name = err instanceof Error ? err.name : ''
  if (name === 'NotAllowedError') return t('Microphone access was denied. Allow it in your browser settings and try again.')
  if (name === 'NotFoundError') return t('No microphone was found.')
  if (!navigator.mediaDevices) return t('This browser does not give access to the microphone. HTTPS is required.')
  return t('The microphone could not be started. Close other apps that use it, or update the browser.')
}

/** How well the microphone and the graph keep up. Shown under troubleshooting. */
const newHealth = () => ({
  startedAt: 0,
  sampleRate: 0,
  samples: 0,
  chunks: 0,
  longestGapMs: 0,
  interruptions: 0,
  graphFrames: 0,
  graphEmpty: 0,
  graphStartedAt: 0,
  graphLastAt: 0,
})
export type Health = ReturnType<typeof newHealth> & { now: number; state: string }

export type SampleListener = (samples: Float32Array, sampleRate: number) => void

export function useAudioMeter(settings: MeterSettings) {
  const [isStarted, setIsStarted] = useState(false) // a measurement exists, running or stopped
  const [isListening, setIsListening] = useState(false)
  const [hasSignal, setHasSignal] = useState(true)
  const [clipping, setClipping] = useState(false)
  const [currentDb, setCurrentDb] = useState(-Infinity)
  const [stats, setStats] = useState<MeterStats>(EMPTY_STATS)
  const [history, setHistory] = useState<HistorySample[]>([])
  const [error, setError] = useState<string | null>(null)
  const [elapsedMs, setElapsedMs] = useState(0)
  const [alarmActive, setAlarmActive] = useState(false)
  const [alarmEvents, setAlarmEvents] = useState<AlarmEvent[]>([])
  const [mic, setMic] = useState<MicInfo | null>(null)
  const [mics, setMics] = useState<{ id: string; label: string }[]>([])

  const graphRef = useRef<AudioGraph | null>(null)
  const startIdRef = useRef(0) // bumped by stop, so a pending start can tell it was cancelled
  const startingRef = useRef(false)
  const [engine] = useState(() => new LevelEngine())
  const spectrumRef = useRef<SpectrumAnalyser | null>(null)
  const [average] = useState(() => new AverageSpectrum())
  const healthRef = useRef(newHealth())
  const listenersRef = useRef(new Set<SampleListener>())
  const lastChunkRef = useRef(0)
  const lostRef = useRef(false)
  const lastLevelRef = useRef(0)
  const lastStatsRef = useRef(0)
  const lastHistoryRef = useRef(0)
  const settingsRef = useRef(settings)
  const alarmRef = useRef(new AlarmTracker(alarmConfig(settings)))

  const publishStats = useCallback(() => {
    const { weighting, responseTime, calibrationOffset } = settingsRef.current
    setStats(
      engine.seconds > 0
        ? engine.stats(weighting, responseTime, DBFS_REFERENCE + calibrationOffset)
        : EMPTY_STATS,
    )
    setElapsedMs(engine.seconds * 1000)
  }, [engine])

  const publishHistory = useCallback(() => {
    const { weighting, responseTime, calibrationOffset } = settingsRef.current
    lastHistoryRef.current = performance.now()
    setHistory(engine.history(weighting, responseTime, DBFS_REFERENCE + calibrationOffset))
    setAlarmEvents((prev) => (prev.length || alarmRef.current.count ? alarmRef.current.events : prev))
  }, [engine])

  useEffect(() => {
    settingsRef.current = settings
    alarmRef.current.configure(alarmConfig(settings))
  }, [settings])

  // The whole measurement is shown in the new weighting, response and calibration
  const { weighting, responseTime, calibrationOffset } = settings
  useEffect(() => {
    publishStats()
    publishHistory()
  }, [weighting, responseTime, calibrationOffset, publishStats, publishHistory])

  const onSamples = useCallback(
    (samples: Float32Array, sampleRate: number) => {
      const now = performance.now()
      const wallNow = Date.now()
      const health = healthRef.current
      if (health.chunks > 0) health.longestGapMs = Math.max(health.longestGapMs, now - lastChunkRef.current)
      health.chunks++
      health.samples += samples.length
      lastChunkRef.current = now
      engine.push(samples, wallNow)
      if (spectrumRef.current) {
        spectrumRef.current.push(samples)
        if (engine.hasSignal) average.add(spectrumRef.current, samples.length)
      }
      listenersRef.current.forEach((listener) => listener(samples, sampleRate))

      const s = settingsRef.current
      const db = engine.level(s.weighting, s.responseTime, DBFS_REFERENCE + s.calibrationOffset)
      setAlarmActive(alarmRef.current.process(db, wallNow))
      if (now - lastLevelRef.current >= LEVEL_INTERVAL_MS) {
        lastLevelRef.current = now
        setCurrentDb(db)
        setHasSignal(engine.hasSignal)
        setClipping(engine.clippedAt !== null && wallNow - engine.clippedAt < CLIP_SHOWN_MS)
      }
      if (now - lastStatsRef.current >= STATS_INTERVAL_MS) {
        lastStatsRef.current = now
        publishStats()
      }
      // A long log takes longer to draw and moves less on the screen
      if (now - lastHistoryRef.current >= (engine.logLength > 2000 ? 2000 : 500)) publishHistory()
    },
    [average, engine, publishStats, publishHistory],
  )

  /** Release the microphone. The measurement stays available. */
  const stop = useCallback(() => {
    startIdRef.current++
    startingRef.current = false
    if (!graphRef.current) return
    closeGraph(graphRef.current.stream, graphRef.current.ctx)
    graphRef.current = null
    engine.interrupt()
    spectrumRef.current = null
    alarmRef.current.interrupt()
    setAlarmActive(false)
    setClipping(false)
    setIsListening(false)
    setCurrentDb(-Infinity)
    publishStats()
    publishHistory()
  }, [engine, publishStats, publishHistory])

  /** Start measuring, or continue the current measurement. Use reset for a new one. Resolves to false if it failed. */
  const start = useCallback(async (): Promise<boolean> => {
    if (graphRef.current || startingRef.current) return true
    startingRef.current = true
    const startId = ++startIdRef.current
    setError(null)

    let stream: MediaStream | null = null
    let ctx: AudioContext | null = null
    try {
      const { micId } = settingsRef.current
      stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: false,
          noiseSuppression: false,
          autoGainControl: false,
          ...(micId ? { deviceId: { ideal: micId } } : {}),
        },
      })
      if (startId !== startIdRef.current) {
        closeGraph(stream, ctx)
        return false
      }

      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
      const audioCtx = new AudioCtx()
      ctx = audioCtx

      // Resume context (needed for iOS)
      if (audioCtx.state === 'suspended') await audioCtx.resume()
      const url = URL.createObjectURL(new Blob([RECORDER_WORKLET], { type: 'text/javascript' }))
      await audioCtx.audioWorklet.addModule(url).finally(() => URL.revokeObjectURL(url))
      if (startId !== startIdRef.current) {
        closeGraph(stream, ctx)
        return false
      }

      const { sampleRate } = audioCtx
      const source = audioCtx.createMediaStreamSource(stream)
      const recorder = new AudioWorkletNode(audioCtx, 'sample-recorder', {
        channelCount: 1,
        channelCountMode: 'explicit',
      })
      recorder.port.onmessage = (e: MessageEvent<Float32Array>) => {
        if (graphRef.current?.ctx === audioCtx) onSamples(e.data, sampleRate)
      }
      source.connect(recorder)
      recorder.connect(audioCtx.destination) // its output is silent; Safari only runs connected nodes

      const track = stream.getAudioTracks()[0]
      track.onended = () => {
        stop()
        setError(t('The microphone was disconnected. Press START to continue the measurement.'))
      }
      const applied = track.getSettings?.() ?? {}
      setMic({
        label: track.label,
        processed: Boolean(applied.autoGainControl || applied.noiseSuppression || applied.echoCancellation),
      })
      // Names are only available once access is granted
      void navigator.mediaDevices
        .enumerateDevices?.()
        .then((all) =>
          setMics(
            all
              .filter((d) => d.kind === 'audioinput' && d.deviceId && d.label)
              .map((d) => ({ id: d.deviceId, label: d.label })),
          ),
        )
        .catch(() => {})
      // iOS can leave the context suspended after a call or a locked screen
      audioCtx.onstatechange = () => {
        if (audioCtx.state !== 'running' && !document.hidden) audioCtx.resume().catch(() => {})
      }

      engine.connect(sampleRate)
      spectrumRef.current = new SpectrumAnalyser(sampleRate)
      lastChunkRef.current = performance.now()
      healthRef.current = { ...newHealth(), startedAt: performance.now(), sampleRate }
      graphRef.current = { stream, ctx: audioCtx }
      startingRef.current = false
      setHasSignal(true)
      setIsStarted(true)
      setIsListening(true)
      return true
    } catch (err) {
      closeGraph(stream, ctx)
      if (startId === startIdRef.current) {
        startingRef.current = false
        setError(describeError(err))
      }
      return false
    }
  }, [engine, onSamples, stop])

  // Measuring stops silently when the system takes the microphone. Notice, and try to get it back.
  useEffect(() => {
    if (!isListening) return
    const timer = setInterval(() => {
      if (performance.now() - lastChunkRef.current < SIGNAL_LOST_MS) {
        lostRef.current = false
        return
      }
      if (!lostRef.current) healthRef.current.interruptions++
      lostRef.current = true
      engine.interrupt()
      setCurrentDb(-Infinity)
      setHasSignal(false)
      setAlarmActive(alarmRef.current.process(-Infinity, Date.now()))
      const ctx = graphRef.current?.ctx
      if (!document.hidden && ctx && ctx.state !== 'running') ctx.resume().catch(() => {})
    }, 500)
    return () => clearInterval(timer)
  }, [engine, isListening])

  const reset = useCallback(() => {
    engine.reset()
    average.reset()
    alarmRef.current.reset()
    setAlarmActive(false)
    setAlarmEvents([])
    setHistory([])
    setStats(EMPTY_STATS)
    setElapsedMs(0)
  }, [average, engine])

  /** What the spectrum view needs right now, or null when no sound comes in. */
  const getSpectrum = useCallback(() => {
    const analyser = spectrumRef.current
    const now = performance.now()
    const empty = !analyser || now - lastChunkRef.current > SPECTRUM_LOST_MS
    const health = healthRef.current
    // A new visit to the graph starts a new count, or time on other tabs would look like a slow graph
    if (now - health.graphLastAt > 1000) Object.assign(health, { graphFrames: 0, graphEmpty: 0, graphStartedAt: now })
    health.graphLastAt = now
    health.graphFrames++
    if (empty) health.graphEmpty++
    if (empty) return null
    const s = settingsRef.current
    const offset = DBFS_REFERENCE + s.calibrationOffset
    return { bands: analyser.bands(s.weighting, offset), tone: () => analyser.tone(s.weighting, offset) }
  }, [])

  /** Average level per band of the whole measurement, or null before there is one. */
  const getAverageSpectrum = useCallback(() => {
    const s = settingsRef.current
    return average.levels(s.weighting, DBFS_REFERENCE + s.calibrationOffset)
  }, [average])

  const getHealth = useCallback(
    (): Health => ({ ...healthRef.current, now: performance.now(), state: graphRef.current?.ctx.state ?? 'stopped' }),
    [],
  )

  /** Uncalibrated sound energy since the start in the selected weighting. */
  const getEnergy = useCallback(() => engine.energy(settingsRef.current.weighting), [engine])

  /** Receive every microphone sample. Returns a function that stops it. */
  const listen = useCallback((listener: SampleListener) => {
    listenersRef.current.add(listener)
    return () => void listenersRef.current.delete(listener)
  }, [])

  useEffect(() => {
    const onVisible = () => {
      const ctx = graphRef.current?.ctx
      if (!document.hidden && ctx && ctx.state !== 'running') ctx.resume().catch(() => {})
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      document.removeEventListener('visibilitychange', onVisible)
      stop()
    }
  }, [stop])

  return {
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
    mic,
    mics,
    start,
    stop,
    reset,
    listen,
    getSpectrum,
    getAverageSpectrum,
    getHealth,
    getEnergy,
  }
}
