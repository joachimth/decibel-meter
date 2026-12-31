import { useCallback, useEffect, useRef, useState } from 'react'
import { analyseImpulse, ImpulseCapture, type CapturePhase, type ReverbResult } from '../lib/reverb'

/** Passes the microphone samples on without gaps, which an AnalyserNode cannot do. */
const RECORDER_WORKLET = `
registerProcessor('sample-recorder', class extends AudioWorkletProcessor {
  constructor() {
    super()
    this.buf = new Float32Array(2048)
    this.n = 0
  }
  process(inputs) {
    const input = inputs[0][0]
    if (input) {
      this.buf.set(input, this.n)
      this.n += input.length
      if (this.n >= this.buf.length) {
        this.port.postMessage(this.buf)
        this.buf = new Float32Array(2048)
        this.n = 0
      }
    }
    return true
  }
})`

const workletLoads = new WeakMap<BaseAudioContext, Promise<void>>()

function loadRecorder(ctx: BaseAudioContext): Promise<void> {
  let load = workletLoads.get(ctx)
  if (!load) {
    const url = URL.createObjectURL(new Blob([RECORDER_WORKLET], { type: 'text/javascript' }))
    load = ctx.audioWorklet.addModule(url).finally(() => URL.revokeObjectURL(url))
    workletLoads.set(ctx, load)
  }
  return load
}

export type ReverbPhase = 'idle' | CapturePhase

interface UseReverbOptions {
  isListening: boolean
  start: () => Promise<void>
  getSource: () => AudioNode | null
}

export function useReverb({ isListening, start, getSource }: UseReverbOptions) {
  const [phase, setPhase] = useState<ReverbPhase>('idle')
  const [results, setResults] = useState<ReverbResult[]>([])
  const [failed, setFailed] = useState<ReverbResult | null>(null) // last impulse, when nothing could be measured
  const [error, setError] = useState<string | null>(null)
  const detachRef = useRef<(() => void) | null>(null)
  const armIdRef = useRef(0)

  const cancel = useCallback(() => {
    armIdRef.current++
    detachRef.current?.()
    detachRef.current = null
    setPhase('idle')
  }, [])

  /** Wait for an impulse. Starts the microphone if needed. */
  const arm = useCallback(async () => {
    cancel()
    const armId = armIdRef.current
    setError(null)
    setFailed(null)
    setPhase('settling')
    try {
      if (!getSource()) await start()
      const source = getSource()
      if (armId !== armIdRef.current) return
      if (!source) return setPhase('idle') // start() has reported why
      const ctx = source.context
      await loadRecorder(ctx)
      if (armId !== armIdRef.current) return

      const node = new AudioWorkletNode(ctx, 'sample-recorder', { channelCount: 1, channelCountMode: 'explicit' })
      const capture = new ImpulseCapture(ctx.sampleRate)
      detachRef.current = () => {
        node.port.onmessage = null
        try {
          source.disconnect(node)
        } catch {
          // The microphone was already released
        }
        node.disconnect()
      }
      node.port.onmessage = (e: MessageEvent<Float32Array>) => {
        capture.push(e.data)
        if (capture.phase !== 'done') return setPhase(capture.phase)
        cancel()
        const result = analyseImpulse(capture.recording())
        if (result.bands.some((b) => b.rt60 !== null)) setResults((prev) => [...prev, result])
        else setFailed(result)
      }
      source.connect(node)
      node.connect(ctx.destination) // its output is silent; Safari only runs connected nodes
    } catch {
      if (armId !== armIdRef.current) return
      cancel()
      setError('This browser could not record the sound. Try updating it.')
    }
  }, [cancel, getSource, start])

  // STOP releases the microphone
  const wasListening = useRef(false)
  useEffect(() => {
    if (wasListening.current && !isListening) cancel()
    wasListening.current = isListening
  }, [isListening, cancel])

  useEffect(() => cancel, [cancel])

  const undo = useCallback(() => setResults((prev) => prev.slice(0, -1)), [])
  const clear = useCallback(() => {
    setResults([])
    setFailed(null)
  }, [])

  return { phase, results, failed, error, arm, cancel, undo, clear }
}
