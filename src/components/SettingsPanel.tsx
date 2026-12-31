import { useState } from 'react'
import type { MeterSettings, Weighting, ResponseTime } from '../types'
import {
  ALARM_HOLD_MAX,
  ALARM_HOLD_MIN,
  ALARM_MAX,
  ALARM_MIN,
  DISPLAY_MAX,
  DISPLAY_MIN,
  DISPLAY_MIN_SPAN,
} from '../lib/settings'

interface SettingsPanelProps {
  settings: MeterSettings
  onChange: (s: MeterSettings) => void
  onReset: () => void
  hasMicPermission: boolean
}

interface NumberFieldProps {
  label: string
  value: number
  min: number
  max: number
  onCommit: (v: number) => void
}

/**
 * Number input that lets the user type freely. Valid values are applied right
 * away; anything else is clamped or reverted when the field loses focus.
 */
function NumberField({ label, value, min, max, onCommit }: NumberFieldProps) {
  const [draft, setDraft] = useState<string | null>(null)

  const handleChange = (text: string) => {
    setDraft(text)
    const n = Number(text)
    if (text !== '' && Number.isInteger(n) && n >= min && n <= max) onCommit(n)
  }

  const handleBlur = () => {
    const n = Math.round(Number(draft))
    if (draft && Number.isFinite(n)) onCommit(Math.min(max, Math.max(min, n)))
    setDraft(null)
  }

  return (
    <label className="flex-1">
      <div className="text-[11px] text-slate-500 font-mono mb-1">{label}</div>
      <input
        type="number"
        inputMode="numeric"
        value={draft ?? value}
        min={min}
        max={max}
        onChange={(e) => handleChange(e.target.value)}
        onBlur={handleBlur}
        className="w-full min-h-[44px] px-3 rounded-lg bg-meter-surface border border-meter-border text-slate-200 font-mono text-base focus:border-meter-glow/40 outline-none"
      />
    </label>
  )
}

export function SettingsPanel({ settings, onChange, onReset }: SettingsPanelProps) {
  const update = <K extends keyof MeterSettings>(key: K, value: MeterSettings[K]) => {
    onChange({ ...settings, [key]: value })
  }

  return (
    <div className="flex flex-col gap-5 w-full max-w-md mx-auto pb-4">
      {/* Noise alarm */}
      <div>
        <button
          role="switch"
          aria-checked={settings.alarmEnabled}
          onClick={() => update('alarmEnabled', !settings.alarmEnabled)}
          className="flex w-full min-h-[44px] items-center justify-between"
        >
          <span className="text-xs text-slate-400 font-mono uppercase tracking-wider">Noise Alarm</span>
          <span
            className={`px-3 py-1.5 rounded-lg text-sm font-mono border ${
              settings.alarmEnabled
                ? 'bg-meter-glow/20 text-meter-glow border-meter-glow/40'
                : 'bg-meter-surface text-slate-400 border-meter-border'
            }`}
          >
            {settings.alarmEnabled ? 'On' : 'Off'}
          </span>
        </button>
        {settings.alarmEnabled && (
          <div className="flex gap-3 mt-2">
            <NumberField
              label={`Limit (dB ${settings.weighting})`}
              value={settings.alarmThreshold}
              min={ALARM_MIN}
              max={ALARM_MAX}
              onCommit={(v) => update('alarmThreshold', v)}
            />
            <NumberField
              label="Seconds over limit"
              value={settings.alarmHoldSec}
              min={ALARM_HOLD_MIN}
              max={ALARM_HOLD_MAX}
              onCommit={(v) => update('alarmHoldSec', v)}
            />
          </div>
        )}
        <div className="text-[11px] text-slate-500 mt-2 leading-relaxed">
          Shows a red warning when the level stays over the limit. There is no sound, since the microphone would measure it.
        </div>
      </div>

      {/* Weighting */}
      <div>
        <div className="text-xs text-slate-400 font-mono uppercase tracking-wider mb-2">Frequency Weighting</div>
        <div className="grid grid-cols-3 gap-2">
          {(['A', 'C', 'Z'] as Weighting[]).map((w) => (
            <button
              key={w}
              onClick={() => update('weighting', w)}
              className={`py-3 rounded-lg text-sm font-mono transition-colors ${
                settings.weighting === w
                  ? 'bg-meter-glow/20 text-meter-glow border border-meter-glow/40'
                  : 'bg-meter-surface text-slate-400 border border-meter-border'
              }`}
            >
              <div className="text-base font-bold">{w}</div>
              <div className="text-[11px] text-slate-500 mt-0.5">
                {w === 'A' ? 'Human ear' : w === 'C' ? 'Flat-ish' : 'Unweighted'}
              </div>
            </button>
          ))}
        </div>
      </div>

      {/* Response Time */}
      <div>
        <div className="text-xs text-slate-400 font-mono uppercase tracking-wider mb-2">Response Time</div>
        <div className="grid grid-cols-3 gap-2">
          {(['slow', 'fast', 'impulse'] as ResponseTime[]).map((rt) => (
            <button
              key={rt}
              onClick={() => update('responseTime', rt)}
              className={`py-3 rounded-lg text-sm font-mono transition-colors capitalize ${
                settings.responseTime === rt
                  ? 'bg-meter-glow/20 text-meter-glow border border-meter-glow/40'
                  : 'bg-meter-surface text-slate-400 border border-meter-border'
              }`}
            >
              <div className="text-base font-bold capitalize">{rt}</div>
              <div className="text-[11px] text-slate-500 mt-0.5">
                {rt === 'slow' ? '1s' : rt === 'fast' ? '125ms' : '35ms/1.5s'}
              </div>
            </button>
          ))}
        </div>
      </div>

      {/* Calibration */}
      <div>
        <div className="flex items-center justify-between">
          <div className="text-xs text-slate-400 font-mono uppercase tracking-wider">Calibration Offset</div>
          <div className="text-sm font-mono text-meter-glow">{settings.calibrationOffset > 0 ? '+' : ''}{settings.calibrationOffset.toFixed(1)} dB</div>
        </div>
        <input
          type="range"
          min="-20"
          max="20"
          step="0.5"
          value={settings.calibrationOffset}
          onChange={(e) => update('calibrationOffset', parseFloat(e.target.value))}
          className="w-full"
        />
        <div className="flex justify-between text-[11px] text-slate-500 font-mono">
          <span>-20 dB</span>
          <span>0 dB</span>
          <span>+20 dB</span>
        </div>
        <div className="text-[11px] text-slate-500 mt-2 leading-relaxed">
          Adjust to match a reference SPL meter. Use a calibrated sound source (e.g. 94 dB calibrator) for best accuracy.
        </div>
      </div>

      {/* Display Range */}
      <div>
        <div className="text-xs text-slate-400 font-mono uppercase tracking-wider mb-2">Gauge Range</div>
        <div className="flex gap-2 items-center">
          <NumberField
            label="Min (dB)"
            value={settings.minDisplay}
            min={DISPLAY_MIN}
            max={settings.maxDisplay - DISPLAY_MIN_SPAN}
            onCommit={(v) => update('minDisplay', v)}
          />
          <div className="text-slate-500 mt-4">—</div>
          <NumberField
            label="Max (dB)"
            value={settings.maxDisplay}
            min={settings.minDisplay + DISPLAY_MIN_SPAN}
            max={DISPLAY_MAX}
            onCommit={(v) => update('maxDisplay', v)}
          />
        </div>
      </div>

      {/* Spectrum Range */}
      <div>
        <div className="flex items-center justify-between">
          <div className="text-xs text-slate-400 font-mono uppercase tracking-wider">Spectrum Dynamic Range</div>
          <div className="text-sm font-mono text-meter-glow">{settings.dynamicRange} dB</div>
        </div>
        <input
          type="range"
          min="40"
          max="120"
          step="5"
          value={settings.dynamicRange}
          onChange={(e) => update('dynamicRange', parseInt(e.target.value))}
          className="w-full"
        />
        <div className="flex justify-between text-[11px] text-slate-500 font-mono">
          <span>40 dB</span>
          <span>120 dB</span>
        </div>
      </div>

      {/* Reset */}
      <button
        onClick={onReset}
        className="py-3 rounded-lg bg-meter-surface border border-meter-border text-slate-400 text-sm font-mono hover:border-red-500/30 hover:text-red-400 transition-colors"
      >
        Reset all settings to defaults
      </button>

      {/* Info */}
      <div className="p-3 rounded-lg bg-meter-surface/50 border border-meter-border/50 text-[11px] text-slate-500 leading-relaxed">
        <div className="font-mono text-slate-400 mb-1">About accuracy</div>
        Phone microphone sensitivity varies by device. This app provides relative measurements suitable for comparing noise levels. For absolute SPL accuracy, calibrate against a certified sound level meter. The A-weighting filter follows IEC 61672-1.
      </div>
    </div>
  )
}
