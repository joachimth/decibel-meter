import { useRef, useState, useCallback, useEffect } from 'react'
import type { MeterSettings, MeterStats, HistorySample } from '../types'
import {
  weightingCorrectionFromFft,
  bufferRmsToDb,
  bufferPeakToDb,
  TimeWeighting,
} from '../lib/db'
import { computeBands } from '../lib/spectrum'
import { AlarmTracker, type AlarmConfig, type AlarmEvent } from '../lib/alarm'
import { computeDose, DOSE_STANDARDS } from '../lib/reference'

const DBFS_REFERENCE = 115 // dB SPL at full-scale. Phone mics clip around 110-125 dB SPL; 115 is a realistic default. User calibrates with offset.
const HISTORY_INTERVAL_MS = 250 // sample history every 250ms
export const MAX_HISTORY_SAMPLES = 14400 // ~1 hour at 250ms interval
const LEVEL_FFT_SIZE = 2048 // short block, so the level follows the sound
const SPECTRUM_FFT_SIZE = 8192 // long block, to separate low frequencies
const MAX_FRAME_GAP_S = 1 // longer gaps (locked screen, background) were not measured
const NO_SIGNAL_AFTER_S = 3 // some microphones send pure silence between sounds
const UI_INTERVAL_MS = 50 // measure every frame, but redraw the page 20 times a second
const WARM_UP_MS = 200 // analyser buffers start out partly empty, which would give a false minimum

const EMPTY_STATS: MeterStats = {
  current: -Infinity,
  min: -Infinity,
  max: -Infinity,
  avg: -Infinity,
  peak: -Infinity,
  laeq: -Infinity,
  doses: DOSE_STANDARDS.map(() => 0),
}

const alarmConfig = (s: MeterSettings): AlarmConfig => ({
  threshold: s.alarmEnabled ? s.alarmThreshold : Infinity,
  holdMs: s.alarmHoldSec * 1000,
})

/** Running totals of a measurement. Kept across stop/start until reset. */
interface Totals {
  seconds: number
  energy: number // selected weighting
  energyA: number
  min: number
  max: number
  peak: number
  doses: number[]
}

const newTotals = (): Totals => ({
  seconds: 0,
  energy: 0,
  energyA: 0,
  min: Infinity,
  max: -Infinity,
  peak: -Infinity,
  doses: DOSE_STANDARDS.map(() => 0),
})

const leq = (energy: number, seconds: number) =>
  energy > 0 && seconds > 0 ? 10 * Math.log10(energy / seconds) : -Infinity

interface AudioGraph {
  stream: MediaStream
  ctx: AudioContext
  source: AudioNode
  level: AnalyserNode
  spectrum: AnalyserNode
  startedAt: number
}

function closeGraph(stream: MediaStream | null, ctx: AudioContext | null) {
  stream?.getTracks().forEach((t) => {
    t.onended = null
    t.stop()
  })
  if (ctx) {
    ctx.onstatechange = null
    ctx.close().catch(() => {})
  }
}

function describeError(err: unknown): string {
  const name = err instanceof Error ? err.name : ''
  if (name === 'NotAllowedError') return 'Microphone access was denied. Allow it in your browser settings and try again.'
  if (name === 'NotFoundError') return 'No microphone was found.'
  if (!navigator.mediaDevices) return 'This browser does not give access to the microphone. HTTPS is required.'
  return err instanceof Error && err.message ? err.message : 'Failed to access microphone'
}

export function useAudioMeter(settings: MeterSettings) {
  const [isStarted, setIsStarted] = useState(false) // a measurement exists, running or stopped
  const [isListening, setIsListening] = useState(false)
  const [hasSignal, setHasSignal] = useState(true)
  const [currentDb, setCurrentDb] = useState(-Infinity)
  const [stats, setStats] = useState<MeterStats>(EMPTY_STATS)
  const [history, setHistory] = useState<HistorySample[]>([])
  const [error, setError] = useState<string | null>(null)
  const [elapsedMs, setElapsedMs] = useState(0)
  const [alarmActive, setAlarmActive] = useState(false)
  const [alarmEvents, setAlarmEvents] = useState<AlarmEvent[]>([])

  const graphRef = useRef<AudioGraph | null>(null)
  const startIdRef = useRef(0) // bumped by stop, so a pending start can tell it was cancelled
  const startingRef = useRef(false)
  const rafRef = useRef<number>(0)
  const levelTimeRef = useRef(new Float32Array(LEVEL_FFT_SIZE))
  const levelFreqRef = useRef(new Float32Array(LEVEL_FFT_SIZE / 2))
  const spectrumFreqRef = useRef(new Float32Array(SPECTRUM_FFT_SIZE / 2))
  const displayWeightingRef = useRef(new TimeWeighting(settings.responseTime))
  const doseWeightingRef = useRef(new TimeWeighting('slow')) // OSHA and NIOSH use slow response
  const totalsRef = useRef<Totals>(newTotals())
  const lastFrameRef = useRef(0)
  const lastSignalRef = useRef(0)
  const lastUiRef = useRef(0)
  const lastHistorySampleRef = useRef(0)
  const settingsRef = useRef(settings)
  const alarmRef = useRef(new AlarmTracker(alarmConfig(settings)))

  useEffect(() => {
    settingsRef.current = settings
    alarmRef.current.configure(alarmConfig(settings))
  }, [settings])

  useEffect(() => {
    displayWeightingRef.current.setResponseTime(settings.responseTime)
  }, [settings.responseTime])

  const processFrame = useCallback(() => {
    const graph = graphRef.current
    if (!graph) return
    rafRef.current = requestAnimationFrame(processFrame)

    const { ctx, level } = graph
    const { weighting, calibrationOffset } = settingsRef.current
    const now = performance.now()
    const dt = (now - lastFrameRef.current) / 1000
    if (dt <= 0) return
    lastFrameRef.current = now
    if (now - graph.startedAt < WARM_UP_MS) return

    const timeBuf = levelTimeRef.current
    const freqBuf = levelFreqRef.current
    const fullScale = DBFS_REFERENCE + calibrationOffset
    level.getFloatTimeDomainData(timeBuf)
    const baseDb = bufferRmsToDb(timeBuf, fullScale)
    const silent = baseDb === -Infinity
    // An interrupted context keeps returning its last buffer, so ignore it
    const interrupted = ctx.state !== 'running'

    if (interrupted || (silent && now - lastSignalRef.current > NO_SIGNAL_AFTER_S * 1000)) {
      // Signal lost: nothing is measured, and we start afresh when it returns
      displayWeightingRef.current.reset()
      doseWeightingRef.current.reset()
      graph.startedAt = now
      setCurrentDb(-Infinity)
      setAlarmActive(alarmRef.current.process(-Infinity, Date.now()))
      setHasSignal(false)
      return
    }
    if (!silent) {
      lastSignalRef.current = now
      setHasSignal(true)
    }

    // The level comes from the time-domain RMS; frequency weighting is a
    // relative correction from the FFT of the same block
    level.getFloatFrequencyData(freqBuf)
    const correction = (w: MeterSettings['weighting']) =>
      weightingCorrectionFromFft(freqBuf, ctx.sampleRate, level.fftSize, w)
    const instantA = baseDb + correction('A')
    const instantDb = weighting === 'A' ? instantA : baseDb + correction(weighting)

    const weightedDb = displayWeightingRef.current.process(instantDb, dt)
    const doseDb = doseWeightingRef.current.process(instantA, dt)

    const totals = totalsRef.current
    if (dt <= MAX_FRAME_GAP_S) {
      totals.seconds += dt
      totals.energy += Math.pow(10, instantDb / 10) * dt
      totals.energyA += Math.pow(10, instantA / 10) * dt
      DOSE_STANDARDS.forEach((s, i) => {
        totals.doses[i] += computeDose(doseDb, dt / 3600, s)
      })
    }
    if (!silent && weightedDb > -Infinity) {
      totals.min = Math.min(totals.min, weightedDb)
      totals.max = Math.max(totals.max, weightedDb)
    }
    totals.peak = Math.max(totals.peak, bufferPeakToDb(timeBuf, fullScale))

    if (now - lastUiRef.current >= UI_INTERVAL_MS) {
      lastUiRef.current = now
      setCurrentDb(weightedDb)
      setElapsedMs(totals.seconds * 1000)
      setStats({
        current: weightedDb,
        min: totals.min === Infinity ? -Infinity : totals.min,
        max: totals.max,
        avg: leq(totals.energy, totals.seconds),
        peak: totals.peak,
        laeq: leq(totals.energyA, totals.seconds),
        doses: [...totals.doses],
      })
    }

    const wallNow = Date.now()
    setAlarmActive(alarmRef.current.process(weightedDb, wallNow))
    if (weightedDb > -Infinity && wallNow - lastHistorySampleRef.current >= HISTORY_INTERVAL_MS) {
      lastHistorySampleRef.current = wallNow
      const sample: HistorySample = { t: wallNow, db: weightedDb }
      setHistory((prev) => [...prev, sample].slice(-MAX_HISTORY_SAMPLES))
      if (alarmRef.current.count > 0) setAlarmEvents(alarmRef.current.events)
    }
  }, [])

  /** Release the microphone. The measurement stays available. */
  const stop = useCallback(() => {
    startIdRef.current++
    startingRef.current = false
    cancelAnimationFrame(rafRef.current)
    if (graphRef.current) closeGraph(graphRef.current.stream, graphRef.current.ctx)
    graphRef.current = null
    alarmRef.current.interrupt()
    setAlarmActive(false)
    setAlarmEvents(alarmRef.current.events)
    setIsListening(false)
    setCurrentDb(-Infinity)
  }, [])

  /** Start measuring, or continue the current measurement. Use reset for a new one. */
  const start = useCallback(async () => {
    if (graphRef.current || startingRef.current) return
    startingRef.current = true
    const startId = ++startIdRef.current
    setError(null)

    let stream: MediaStream | null = null
    let ctx: AudioContext | null = null
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: false,
          noiseSuppression: false,
          autoGainControl: false,
        },
      })
      if (startId !== startIdRef.current) return closeGraph(stream, ctx)

      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
      const audioCtx = new AudioCtx()
      ctx = audioCtx

      // Resume context (needed for iOS)
      if (audioCtx.state === 'suspended') await audioCtx.resume()
      if (startId !== startIdRef.current) return closeGraph(stream, ctx)

      const source = audioCtx.createMediaStreamSource(stream)
      const level = audioCtx.createAnalyser()
      level.fftSize = LEVEL_FFT_SIZE
      level.smoothingTimeConstant = 0
      source.connect(level)
      const spectrum = audioCtx.createAnalyser()
      spectrum.fftSize = SPECTRUM_FFT_SIZE
      spectrum.smoothingTimeConstant = 0.5
      source.connect(spectrum)

      stream.getTracks().forEach((t) => {
        t.onended = () => {
          stop()
          setError('The microphone was disconnected. Press START to continue the measurement.')
        }
      })
      // iOS can leave the context suspended after a call or a locked screen
      audioCtx.onstatechange = () => {
        if (audioCtx.state === 'suspended' && !document.hidden) audioCtx.resume().catch(() => {})
      }

      graphRef.current = { stream, ctx: audioCtx, source, level, spectrum, startedAt: performance.now() }
      startingRef.current = false
      displayWeightingRef.current.reset()
      doseWeightingRef.current.reset()
      lastFrameRef.current = lastSignalRef.current = performance.now()
      setHasSignal(true)
      setIsStarted(true)
      setIsListening(true)
      rafRef.current = requestAnimationFrame(processFrame)
    } catch (err) {
      closeGraph(stream, ctx)
      if (startId !== startIdRef.current) return
      startingRef.current = false
      setError(describeError(err))
    }
  }, [processFrame, stop])

  const reset = useCallback(() => {
    totalsRef.current = newTotals()
    lastHistorySampleRef.current = 0
    displayWeightingRef.current.reset()
    doseWeightingRef.current.reset()
    alarmRef.current.reset()
    setAlarmActive(false)
    setAlarmEvents([])
    setHistory([])
    setStats(EMPTY_STATS)
    setElapsedMs(0)
  }, [])

  /** Current level of each spectrum band, or null when nothing is measured. */
  const getSpectrumBands = useCallback(() => {
    const graph = graphRef.current
    if (!graph || graph.ctx.state !== 'running') return null
    const { weighting, calibrationOffset } = settingsRef.current
    graph.spectrum.getFloatFrequencyData(spectrumFreqRef.current)
    return computeBands(
      spectrumFreqRef.current,
      graph.ctx.sampleRate,
      weighting,
      DBFS_REFERENCE + calibrationOffset,
    )
  }, [])

  /** The live microphone signal, or null when stopped. */
  const getSource = useCallback(() => graphRef.current?.source ?? null, [])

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
    getSource,
    getSpectrumBands,
  }
}
