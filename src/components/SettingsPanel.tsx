import { useState } from 'react'
import type { Language, MeterSettings, Weighting, ResponseTime } from '../types'
import type { Health, MicInfo } from '../hooks/useAudioMeter'
import { fmt, locale, t } from '../lib/i18n'
import { Calibrator } from './Calibrator'
import { ConfirmButton } from './ConfirmButton'
import { Troubleshooting } from './Troubleshooting'
import {
  ALARM_HOLD_MAX,
  ALARM_HOLD_MIN,
  ALARM_MAX,
  ALARM_MIN,
  CALIBRATION_MAX,
  DISPLAY_MAX,
  DISPLAY_MIN,
  DISPLAY_MIN_SPAN,
} from '../lib/settings'

interface SettingsPanelProps {
  settings: MeterSettings
  onChange: (s: MeterSettings) => void
  onReset: () => void
  isListening: boolean
  mic: MicInfo | null
  mics: { id: string; label: string }[]
  onMic: (id: string) => void
  start: () => Promise<boolean>
  getEnergy: () => { seconds: number; energy: number }
  getHealth: () => Health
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
      <div className="text-[11px] text-slate-400 font-mono mb-1">{label}</div>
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

const HEADING = 'text-sm font-medium text-slate-300'

export function SettingsPanel({
  settings,
  onChange,
  onReset,
  isListening,
  mic,
  mics,
  onMic,
  start,
  getEnergy,
  getHealth,
}: SettingsPanelProps) {
  const update = <K extends keyof MeterSettings>(key: K, value: MeterSettings[K]) => {
    onChange({ ...settings, [key]: value })
  }

  return (
    <div className="flex flex-col gap-6 w-full max-w-md mx-auto pb-4">
      {/* Calibration */}
      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between">
          <h2 className={HEADING}>{t('Calibration')}</h2>
          <div className="text-sm font-mono text-meter-glow">
            {settings.calibrationOffset > 0 ? '+' : ''}
            {fmt(settings.calibrationOffset)} dB
          </div>
        </div>
        {settings.calibratedMic && mic && mic.label !== settings.calibratedMic && (
          <p role="alert" className="text-sm text-amber-400">
            {t('Calibrated with "{a}", but now measuring with "{b}". Calibrate again.', {
              a: settings.calibratedMic,
              b: mic.label,
            })}
          </p>
        )}
        <Calibrator
          weighting={settings.weighting}
          isListening={isListening}
          start={start}
          getEnergy={getEnergy}
          onCalibrate={(offset) => onChange({ ...settings, calibrationOffset: offset, calibratedMic: mic?.label ?? '' })}
        />
        <input
          type="range"
          aria-label={t('Adjust by hand')}
          min={-CALIBRATION_MAX}
          max={CALIBRATION_MAX}
          step="0.1"
          value={settings.calibrationOffset}
          onChange={(e) => onChange({ ...settings, calibrationOffset: parseFloat(e.target.value), calibratedMic: '' })}
          className="w-full"
        />
        <div className="flex justify-between text-[11px] text-slate-400 font-mono">
          <span>-{CALIBRATION_MAX} dB</span>
          <span>{t('Adjust by hand')}</span>
          <span>+{CALIBRATION_MAX} dB</span>
        </div>
      </div>

      {/* Microphone */}
      <div className="flex flex-col gap-2">
        <h2 className={HEADING}>{t('Microphone')}</h2>
        {mics.length > 1 ? (
          <select
            aria-label={t('Microphone')}
            value={mics.some((m) => m.id === settings.micId) ? settings.micId : (mics.find((m) => m.label === mic?.label)?.id ?? mics[0].id)}
            onChange={(e) => onMic(e.target.value)}
            className="w-full min-h-[44px] px-3 rounded-lg bg-meter-surface border border-meter-border text-slate-200 text-base"
          >
            {mics.map((m) => (
              <option key={m.id} value={m.id}>
                {m.label}
              </option>
            ))}
          </select>
        ) : (
          <p className="text-sm text-slate-400">{mic?.label || t('Shown when a measurement has been started.')}</p>
        )}
        {mic?.processed && (
          <p className="text-sm text-amber-400">
            {t('This microphone adjusts the sound itself, for example the volume. The levels can be wrong.')}
          </p>
        )}
        <p className="text-[13px] text-slate-400 leading-relaxed">
          {t("Use the phone's own microphone. Headsets and earbuds are made for speech and measure wrong.")}
        </p>
      </div>

      {/* Noise alarm */}
      <div>
        <button
          role="switch"
          aria-checked={settings.alarmEnabled}
          onClick={() => update('alarmEnabled', !settings.alarmEnabled)}
          className="flex w-full min-h-[44px] items-center justify-between"
        >
          <span className={HEADING}>{t('Noise alarm')}</span>
          <span
            className={`px-3 py-1.5 rounded-lg text-sm font-mono border ${
              settings.alarmEnabled
                ? 'bg-meter-glow/20 text-meter-glow border-meter-glow/40'
                : 'bg-meter-surface text-slate-400 border-meter-border'
            }`}
          >
            {settings.alarmEnabled ? t('On') : t('Off')}
          </span>
        </button>
        {settings.alarmEnabled && (
          <div className="flex gap-3 mt-2">
            <NumberField
              label={t('Limit (dB {w})', { w: settings.weighting })}
              value={settings.alarmThreshold}
              min={ALARM_MIN}
              max={ALARM_MAX}
              onCommit={(v) => update('alarmThreshold', v)}
            />
            <NumberField
              label={t('Seconds over limit')}
              value={settings.alarmHoldSec}
              min={ALARM_HOLD_MIN}
              max={ALARM_HOLD_MAX}
              onCommit={(v) => update('alarmHoldSec', v)}
            />
          </div>
        )}
        <div className="text-[11px] text-slate-400 mt-2 leading-relaxed">
          {t('Shows a red warning when the level stays over the limit. There is no sound, since the microphone would measure it.')}
        </div>
      </div>

      {/* Weighting */}
      <div>
        <h2 className={`${HEADING} mb-2`}>{t('Frequency weighting')}</h2>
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
              <div className="text-[11px] text-slate-400 mt-0.5">
                {w === 'A' ? t('Like the ear') : w === 'C' ? t('With bass') : t('Everything')}
              </div>
            </button>
          ))}
        </div>
      </div>

      {/* Response Time */}
      <div>
        <h2 className={`${HEADING} mb-2`}>{t('Response time')}</h2>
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
              <div className="text-base font-bold capitalize">{t(rt)}</div>
              <div className="text-[11px] text-slate-400 mt-0.5">
                {rt === 'slow' ? '1 s' : rt === 'fast' ? '125 ms' : '35 ms / 1.5 s'}
              </div>
            </button>
          ))}
        </div>
      </div>

      {/* Display Range */}
      <div>
        <h2 className={`${HEADING} mb-2`}>{t('Scale on meter and graph')}</h2>
        <div className="flex gap-2 items-center">
          <NumberField
            label={t('From (dB)')}
            value={settings.minDisplay}
            min={DISPLAY_MIN}
            max={settings.maxDisplay - DISPLAY_MIN_SPAN}
            onCommit={(v) => update('minDisplay', v)}
          />
          <div className="text-slate-400 mt-4">—</div>
          <NumberField
            label={t('To (dB)')}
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
          <h2 className={HEADING}>{t('Height of the spectrum')}</h2>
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
        <div className="flex justify-between text-[11px] text-slate-400 font-mono">
          <span>40 dB</span>
          <span>120 dB</span>
        </div>
      </div>

      {/* Language */}
      <div>
        <h2 className={`${HEADING} mb-2`}>{t('Language')}</h2>
        <div className="grid grid-cols-3 gap-2">
          {(['auto', 'da', 'en'] as Language[]).map((l) => (
            <button
              key={l}
              onClick={() => update('language', l)}
              aria-pressed={settings.language === l}
              className={`min-h-[44px] rounded-lg text-sm border ${
                settings.language === l
                  ? 'bg-meter-glow/20 text-meter-glow border-meter-glow/40'
                  : 'bg-meter-surface text-slate-400 border-meter-border'
              }`}
            >
              {l === 'auto' ? t('Automatic') : l === 'da' ? 'Dansk' : 'English'}
            </button>
          ))}
        </div>
      </div>

      <ConfirmButton
        ask
        onConfirm={onReset}
        className="min-h-[44px] rounded-lg bg-meter-surface border border-meter-border text-slate-400 text-sm transition-colors"
      >
        {t('Reset settings and calibration')}
      </ConfirmButton>

      <Troubleshooting getHealth={getHealth} mic={mic} />

      <div className="text-[13px] text-slate-400 leading-relaxed">
        <h2 className={`${HEADING} mb-1`}>{t('How accurate is it?')}</h2>
        <p>
          {t('The calculations follow the standard for sound level meters (IEC 61672-1). The microphone is the weak link: without calibration the level can be 5 to 10 dB off. Comparing two places or times with the same phone is much more reliable.')}
        </p>
        <p className="mt-2">
          {t('Very quiet rooms (below about 30 dB) and very loud sound (above about 110 dB) are beyond most phones.')}
        </p>
        <p className="mt-3 font-mono text-[11px]">
          Version {__APP_VERSION__} · {new Date(`${__BUILD_DATE__}Z`).toLocaleString(locale(), { dateStyle: 'medium', timeStyle: 'short' })}
        </p>
      </div>
    </div>
  )
}
