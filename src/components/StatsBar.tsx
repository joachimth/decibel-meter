import { memo } from 'react'
import { Icon } from './Icon'
import { fmt, t } from '../lib/i18n'
import type { MeterStats, ResponseTime, Weighting } from '../types'

interface StatsBarProps {
  stats: MeterStats
  weighting: Weighting
  responseTime: ResponseTime
}

const RESPONSE_LETTER: Record<ResponseTime, string> = { fast: 'F', slow: 'S', impulse: 'I' }

export const StatsBar = memo(function StatsBar({ stats, weighting, responseTime }: StatsBarProps) {
  const w = weighting
  const r = RESPONSE_LETTER[responseTime]
  const items = [
    { label: t('Average'), value: stats.avg, color: '#00e5ff', symbol: `L${w}eq`, text: t('Average by sound energy since the start. This is the figure noise limits use.') },
    { label: t('Min'), value: stats.min, color: '#22c55e', symbol: `L${w}${r}min`, text: t('Lowest level.') },
    { label: t('Max'), value: stats.max, color: '#eab308', symbol: `L${w}${r}max`, text: t('Highest level.') },
    { label: t('Peak'), value: stats.peak, color: '#ef4444', symbol: 'LCpeak', text: t('Highest instant of the sound wave itself. Bangs can harm hearing above 135 dB(C).') },
    { label: t('Last min'), value: stats.lastMinute, color: '#00e5ff', symbol: `L${w}eq,1min`, text: t('Average of the last minute.') },
    { label: 'L10', value: stats.l10, color: '#e2e8f0', symbol: 'L10', text: t('Exceeded 10% of the time: the loud moments.') },
    { label: 'L50', value: stats.l50, color: '#e2e8f0', symbol: 'L50', text: t('Exceeded half of the time: the typical level.') },
    { label: 'L90', value: stats.l90, color: '#e2e8f0', symbol: 'L90', text: t('Exceeded 90% of the time: the background noise.') },
  ]

  return (
    <div>
      <div className="grid grid-cols-4 gap-2 w-full">
        {items.map((item) => (
          <div
            key={item.label}
            className="flex flex-col items-center justify-center py-2 rounded-lg bg-meter-surface border border-meter-border"
          >
            <div
              className="text-lg font-bold tabular font-mono"
              style={{ color: item.value > -Infinity ? item.color : '#64748b' }}
            >
              {fmt(item.value)}
            </div>
            <div className="text-[11px] text-slate-400 mt-0.5">{item.label}</div>
          </div>
        ))}
      </div>
      <details className="group mt-1 text-sm text-slate-400">
        <summary className="flex items-center min-h-[44px] cursor-pointer">
          {t('What do the numbers mean?')}
          <Icon name="chevron" className="w-4 h-4 ml-1 transition-transform group-open:rotate-180" />
        </summary>
        <dl className="flex flex-col gap-2 pb-2">
          {items.map((item) => (
            <div key={item.label}>
              <dt className="inline text-slate-200">
                {item.label}
                {item.symbol !== item.label && ` (${item.symbol})`}:{' '}
              </dt>
              <dd className="inline">{item.text}</dd>
            </div>
          ))}
        </dl>
      </details>
    </div>
  )
})
