import { Icon } from './Icon'
import type { DoseStandardId, MeterStats } from '../types'
import {
  computeTWA,
  DOSE_STANDARDS,
  EU_LOWER_ACTION,
  EU_PEAK_LOWER,
  EU_PEAK_UPPER,
  type DoseStandard,
} from '../lib/reference'
import { fmt, t } from '../lib/i18n'

interface DosimeterProps {
  stats: MeterStats
  elapsedMs: number
  standardId: DoseStandardId
  onStandard: (id: DoseStandardId) => void
}

const LABELS: Record<DoseStandardId, string> = { EU: 'EU / DK', NIOSH: 'NIOSH', OSHA: 'OSHA' }

function formatDuration(ms: number): string {
  const min = Math.floor(ms / 60_000)
  if (min >= 24 * 60) return t('over 24 h')
  if (min >= 60) return t('{h} h {m} min', { h: Math.floor(min / 60), m: min % 60 })
  return min >= 1 ? t('{m} min', { m: min }) : t('{s} s', { s: Math.floor(ms / 1000) })
}

function describe(s: DoseStandard): string {
  if (s.id === 'EU')
    return t(
      'EU rules, also used in Denmark: 85 dB(A) over 8 hours is 100%, and every 3 dB more halves the time. From 80 dB(A) hearing protection must be available. Peaks count from 135 dB(C).',
    )
  if (s.id === 'NIOSH')
    return t('US recommendation: 85 dB(A) over 8 hours is 100%, and every 3 dB more halves the time. Sound below 80 dB is not counted.')
  return t('US law: 90 dB(A) over 8 hours is 100%, and every 5 dB more halves the time. Sound below 80 dB is not counted.')
}

export function Dosimeter({ stats, elapsedMs, standardId, onStandard }: DosimeterProps) {
  const index = Math.max(0, DOSE_STANDARDS.findIndex((s) => s.id === standardId))
  const standard = DOSE_STANDARDS[index]

  // Accumulated while measuring, so quiet periods never lower the dose
  const dose = stats.doses[index] ?? 0
  const level8h = computeTWA(dose, standard)
  const allDay = elapsedMs > 0 ? dose * ((standard.maxExposure * 3_600_000) / elapsedMs) : 0
  const remaining = dose <= 0 ? Infinity : Math.max(0, elapsedMs * (100 / dose - 1))

  const doseColor = dose >= 100 ? '#ef4444' : dose >= 50 ? '#f97316' : dose >= 25 ? '#eab308' : '#22c55e'
  const cells = [
    { label: t('If it goes on for 8 hours'), value: allDay > 0 ? `${fmt(allDay, 0)}%` : '--', color: allDay >= 100 ? '#ef4444' : '#e2e8f0' },
    {
      label: t('Time left to 100%'),
      value: dose <= 0 ? '--' : formatDuration(remaining),
      color: remaining < 3_600_000 ? '#ef4444' : '#e2e8f0',
    },
    { label: t('Average (LAeq)'), value: `${fmt(stats.laeq)} dB`, color: '#e2e8f0' },
    {
      label: standard.id === 'EU' ? t('Spread over 8 hours (LEX,8h)') : t('Spread over 8 hours (TWA)'),
      value: level8h > 0 ? `${fmt(level8h)} dB` : '--',
      color: level8h >= standard.criterion ? '#ef4444' : '#e2e8f0',
    },
    {
      label: t('Peak (LCpeak)'),
      value: `${fmt(stats.peak)} dB`,
      color: stats.peak > EU_PEAK_UPPER ? '#ef4444' : stats.peak > EU_PEAK_LOWER ? '#eab308' : '#e2e8f0',
    },
    { label: t('Measured'), value: formatDuration(elapsedMs), color: '#e2e8f0' },
  ]

  const warning =
    dose >= 100
      ? t('The noise limit for a day is used up. Leave the noise or wear hearing protection.')
      : standard.id === 'EU' && stats.peak > EU_PEAK_UPPER
        ? t('A peak was over 137 dB(C). That can harm hearing at once.')
        : standard.id === 'EU' && level8h > EU_LOWER_ACTION
          ? t('Over 80 dB(A) for the day. Hearing protection is a good idea.')
          : null

  return (
    <div className="flex flex-col gap-4 w-full max-w-md mx-auto pb-4">
      <div className="flex gap-2">
        {DOSE_STANDARDS.map((s) => (
          <button
            key={s.id}
            onClick={() => onStandard(s.id)}
            aria-pressed={standard.id === s.id}
            className={`flex-1 min-h-[44px] px-2 rounded-lg text-sm font-mono transition-colors ${
              standard.id === s.id
                ? 'bg-meter-glow/20 text-meter-glow border border-meter-glow/40'
                : 'bg-meter-surface text-slate-400 border border-meter-border'
            }`}
          >
            {LABELS[s.id]}
          </button>
        ))}
      </div>

      <div
        className="flex flex-col items-center justify-center py-6 short:py-4 rounded-xl border"
        style={{ backgroundColor: `${doseColor}15`, borderColor: `${doseColor}40` }}
      >
        <div className="text-sm text-slate-300 mb-1">{t("Share of a day's noise limit")}</div>
        <div className="text-5xl font-bold tabular font-mono" style={{ color: doseColor }}>
          {fmt(dose, dose > 0 && dose < 1 ? 2 : 1)}%
        </div>
        <div className="relative w-4/5 h-3 mt-4 rounded-full bg-meter-surface border border-meter-border overflow-hidden">
          <div
            className="absolute top-0 left-0 h-full rounded-full transition-all duration-300"
            style={{ width: `${Math.min(100, dose)}%`, backgroundColor: doseColor }}
          />
        </div>
      </div>

      {warning && (
        <div role="alert" className="flex items-center gap-2 p-3 rounded-lg bg-red-500/10 border border-red-500/30 fade-in">
          <Icon name="warning" className="w-5 h-5 text-red-400" />
          <span className="text-sm text-red-400">{warning}</span>
        </div>
      )}

      <div className="grid grid-cols-2 gap-3">
        {cells.map((c) => (
          <div key={c.label} className="flex flex-col p-3 rounded-lg bg-meter-surface border border-meter-border">
            <div className="text-[11px] text-slate-400">{c.label}</div>
            <div className="text-xl font-mono tabular mt-1" style={{ color: c.color }}>
              {c.value}
            </div>
          </div>
        ))}
      </div>

      <p className="text-[13px] text-slate-400 leading-relaxed">
        {describe(standard)} {t('A phone gives a good idea of the noise, but cannot document that a workplace follows the rules.')}
      </p>
    </div>
  )
}
