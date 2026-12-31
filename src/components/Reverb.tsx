import { useEffect, useState } from 'react'
import type { useReverb } from '../hooks/useReverb'
import { averageBands, describeReverb, midReverbTime } from '../lib/reverb'
import { DecayGraph } from './DecayGraph'

const STATUS: Record<string, { title: string; text: string }> = {
  settling: { title: 'Quiet please', text: 'Listening to the background noise' },
  ready: { title: 'Clap now', text: 'One hard clap, then stay quiet' },
  recording: { title: 'Stay quiet', text: 'Recording how the sound dies out' },
}

const bandLabel = (freq: number) => (freq >= 1000 ? `${freq / 1000} kHz` : `${freq} Hz`)
const seconds = (v: number | null) => (v === null ? '--' : `${v.toFixed(2)} s`)

export function Reverb({ reverb }: { reverb: ReturnType<typeof useReverb> }) {
  const { phase, results, failed, error, arm, cancel, undo, clear } = reverb
  const [selected, setSelected] = useState(1000)

  // Do not keep waiting for a clap behind another tab
  useEffect(() => cancel, [cancel])

  const status = STATUS[phase]
  const bands = averageBands(results)
  const mid = midReverbTime(bands)
  const latest = results[results.length - 1]
  const latestBand = latest?.bands.find((b) => b.freq === selected)
  const clipped = failed?.clipped || latest?.clipped

  return (
    <div className="flex flex-col gap-3 w-full max-w-md mx-auto pb-4 short:max-w-2xl">
      <div
        aria-live="polite"
        className={`flex flex-col items-center justify-center text-center px-4 py-6 short:py-3 min-h-[148px] short:min-h-0 rounded-xl border ${
          phase === 'ready' ? 'bg-meter-glow/10 border-meter-glow/50' : 'bg-meter-surface border-meter-border'
        }`}
      >
        {status ? (
          <>
            <div className={`text-3xl font-bold ${phase === 'ready' ? 'text-meter-glow' : 'text-slate-200'}`}>
              {status.title}
            </div>
            <div className="text-sm text-slate-400 mt-2">{status.text}</div>
          </>
        ) : results.length > 0 ? (
          <>
            <div className="text-[11px] text-slate-400 font-mono">Reverberation time (RT60)</div>
            <div className="text-5xl font-bold font-mono tabular text-slate-100 my-1">{seconds(mid)}</div>
            <div className="text-sm text-slate-400">
              {mid === null ? 'Too much background noise at 500 Hz or 1 kHz. Clap harder.' : describeReverb(mid)}
            </div>
            <div className="text-[11px] text-slate-500 mt-1">
              {results.length === 1 ? '1 clap' : `Average of ${results.length} claps`}
            </div>
          </>
        ) : (
          <>
            <div className="text-lg font-bold text-slate-200">How long does sound linger here?</div>
            <div className="text-sm text-slate-400 mt-2">
              Put the phone down, stand at least 2 m away if you can, and clap once or pop a balloon.
            </div>
          </>
        )}
      </div>

      {error && (
        <div role="alert" className="p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-sm text-red-400">
          {error}
        </div>
      )}
      {!status && failed && (
        <div role="alert" className="p-3 rounded-lg bg-amber-500/10 border border-amber-500/30 text-sm text-amber-400">
          That clap could not be measured. It must be a single loud sound in a quiet room. Clap harder or use a balloon.
        </div>
      )}
      {!status && clipped && (
        <div role="alert" className="p-3 rounded-lg bg-amber-500/10 border border-amber-500/30 text-sm text-amber-400">
          The sound was too loud for the microphone. Move further away from the phone.
        </div>
      )}

      <div className="flex gap-2">
        <button
          onClick={status ? cancel : () => void arm()}
          className={`flex-1 min-h-[48px] px-4 rounded-lg text-sm font-bold border transition-colors ${
            status
              ? 'bg-meter-surface text-slate-300 border-meter-border'
              : 'bg-meter-glow/20 text-meter-glow border-meter-glow/40'
          }`}
        >
          {status ? 'Cancel' : results.length > 0 ? 'Measure again' : 'Measure reverberation'}
        </button>
        {!status && results.length > 0 && (
          <>
            <button
              onClick={undo}
              className="min-h-[48px] px-3 rounded-lg text-sm bg-meter-surface text-slate-300 border border-meter-border"
            >
              Remove last
            </button>
            <button
              onClick={clear}
              className="min-h-[48px] px-3 rounded-lg text-sm bg-meter-surface text-slate-300 border border-meter-border"
            >
              Clear
            </button>
          </>
        )}
      </div>

      {results.length > 0 && (
        <div className="grid gap-3 short:grid-cols-2">
          <div className="grid grid-cols-3 gap-2 content-start" role="group" aria-label="Reverberation time by frequency">
            {bands.map((b) => (
              <button
                key={b.freq}
                onClick={() => setSelected(b.freq)}
                aria-pressed={selected === b.freq}
                className={`flex flex-col items-center py-2 rounded-lg bg-meter-surface border ${
                  selected === b.freq ? 'border-meter-glow/60' : 'border-meter-border'
                }`}
              >
                <span className="text-[11px] font-mono text-slate-400">{bandLabel(b.freq)}</span>
                <span
                  className={`text-lg font-bold font-mono tabular ${b.rt60 === null ? 'text-slate-500' : 'text-slate-200'}`}
                >
                  {seconds(b.rt60)}
                </span>
              </button>
            ))}
          </div>
          <div className="p-3 rounded-lg bg-meter-surface border border-meter-border">
            {latestBand && latestBand.rt60 !== null ? (
              <>
                <DecayGraph key={selected} band={latestBand} />
                <div className="text-[11px] text-slate-500 mt-1">
                  {bandLabel(selected)}, {seconds(latestBand.rt60)} ({latestBand.method})
                </div>
              </>
            ) : (
              <div className="text-sm text-slate-400">
                The latest clap was not loud enough above the background at {bandLabel(selected)}.
              </div>
            )}
          </div>
        </div>
      )}

      <div className="text-[11px] text-slate-500 leading-relaxed">
        RT60 is the time it takes sound to drop by 60 dB. The main figure is the average of 500 Hz and 1 kHz. Measure 3
        to 5 times from different places in the room. Claps hold little bass, so the lowest bands often need a balloon.
      </div>
    </div>
  )
}
