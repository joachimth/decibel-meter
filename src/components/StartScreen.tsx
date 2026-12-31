import { Icon, type IconName } from './Icon'

interface StartScreenProps {
  onStart: () => void
  error: string | null
  onShowSaved?: () => void // set when there are saved measurements
}

export function StartScreen({ onStart, error, onShowSaved }: StartScreenProps) {
  return (
    <div
      className="flex flex-col items-center justify-center min-h-full gap-[clamp(0.875rem,3.5dvh,2rem)] px-6 fade-in short:grid short:grid-cols-2 short:content-center short:justify-items-center short:gap-x-8 short:gap-y-3"
      style={{
        paddingTop: 'max(1rem, env(safe-area-inset-top))',
        paddingBottom: 'max(1rem, env(safe-area-inset-bottom))',
      }}
    >
      {/* Icon */}
      <div className="relative short:hidden">
        <div className="flex items-center justify-center w-20 h-20 rounded-3xl bg-gradient-to-br from-meter-glow/20 to-meter-glow/5 border border-meter-glow/30">
          <svg viewBox="0 0 64 64" className="w-12 h-12">
            <circle cx="32" cy="36" r="4" fill="#00e5ff" />
            <line x1="32" y1="36" x2="48" y2="14" stroke="#00e5ff" strokeWidth="3" strokeLinecap="round" />
            <circle cx="32" cy="36" r="20" stroke="#1e2530" strokeWidth="2" fill="none" />
            <path d="M 14 44 A 20 20 0 0 1 50 44" stroke="#22c55e" strokeWidth="3" fill="none" opacity="0.6" strokeLinecap="round" />
            <path d="M 18 48 A 20 20 0 0 0 46 48" stroke="#eab308" strokeWidth="3" fill="none" opacity="0.5" strokeLinecap="round" />
            <path d="M 22 50 A 20 20 0 0 0 42 50" stroke="#ef4444" strokeWidth="3" fill="none" opacity="0.4" strokeLinecap="round" />
          </svg>
        </div>
        <div className="absolute -inset-2 rounded-3xl bg-meter-glow/10 blur-xl -z-10" />
      </div>

      <div className="text-center">
        <h1 className="text-2xl font-bold text-slate-100">Decibel Meter</h1>
        <p className="text-sm text-slate-500 mt-1">Professional sound level measurement</p>
      </div>

      {/* Features */}
      <div className="flex flex-col gap-2 w-full max-w-xs short:col-start-2 short:row-start-1 short:row-span-4">
        {([
          { icon: 'meter', text: 'Real-time SPL meter with A/C/Z weighting' },
          { icon: 'spectrum', text: 'Frequency spectrum analyzer (20Hz - 20kHz)' },
          { icon: 'dose', text: 'Noise dosimeter (OSHA / NIOSH)' },
          { icon: 'download', text: 'Export measurement data as CSV / JSON' },
        ] satisfies { icon: IconName; text: string }[]).map((f, i) => (
          <div key={i} className="flex items-center gap-3 p-2.5 rounded-lg bg-meter-surface/50 border border-meter-border/50">
            <Icon name={f.icon} className="w-5 h-5 text-meter-glow" />
            <span className="text-[13px] text-slate-400">{f.text}</span>
          </div>
        ))}
      </div>

      {error && (
        <div className="w-full max-w-xs p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-sm text-red-400 text-center">
          {error}
        </div>
      )}

      <button
        onClick={onStart}
        className="px-10 py-4 whitespace-nowrap rounded-2xl bg-meter-glow text-meter-bg text-base font-bold font-mono tracking-wide transition-all hover:scale-105 active:scale-95"
        style={{ boxShadow: '0 0 30px rgba(0, 229, 255, 0.3)' }}
      >
        <Icon name="play" className="w-4 h-4 mr-2 -mt-0.5" />
        START MEASURING
      </button>

      {onShowSaved && (
        <button
          onClick={onShowSaved}
          className="min-h-[44px] px-5 rounded-lg bg-meter-surface border border-meter-border text-sm font-mono text-slate-300"
        >
          Saved measurements
        </button>
      )}

      <div className="text-[11px] text-slate-500 text-center max-w-xs leading-relaxed">
        Tap to grant microphone access. iOS requires HTTPS (this site is). Your audio never leaves your device.
      </div>
    </div>
  )
}
