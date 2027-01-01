import { useCallback, useEffect, useRef, useState } from 'react'
import { analyseImpulse, ImpulseCapture, type CapturePhase, type ReverbResult } from '../lib/reverb'
import type { SampleListener } from './useAudioMeter'

export type ReverbPhase = 'idle' | CapturePhase

interface UseReverbOptions {
  isListening: boolean
  start: () => Promise<boolean>
  listen: (listener: SampleListener) => () => void
}

export function useReverb({ isListening, start, listen }: UseReverbOptions) {
  const [phase, setPhase] = useState<ReverbPhase>('idle')
  const [results, setResults] = useState<ReverbResult[]>([])
  const [failed, setFailed] = useState<ReverbResult | null>(null) // last impulse, when nothing could be measured
  const detachRef = useRef<(() => void) | null>(null)

  const cancel = useCallback(() => {
    detachRef.current?.()
    detachRef.current = null
    setPhase('idle')
  }, [])

  /** Wait for an impulse. Starts the microphone if needed. */
  const arm = useCallback(() => {
    cancel()
    setFailed(null)
    setPhase('settling')
    let capture: ImpulseCapture | null = null
    detachRef.current = listen((samples, sampleRate) => {
      capture ??= new ImpulseCapture(sampleRate)
      capture.push(samples)
      if (capture.phase !== 'done') return setPhase(capture.phase)
      cancel()
      const result = analyseImpulse(capture.recording())
      if (result.bands.some((b) => b.rt60 !== null)) setResults((prev) => [...prev, result])
      else setFailed(result)
    })
    if (!isListening) void start().then((ok) => !ok && cancel()) // start() reports why
  }, [cancel, isListening, listen, start])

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

  return { phase, results, failed, arm, cancel, undo, clear }
}
