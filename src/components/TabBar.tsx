import type { Tab } from '../types'
import { Icon, type IconName } from './Icon'
import { t } from '../lib/i18n'

interface TabBarProps {
  active: Tab
  onChange: (tab: Tab) => void
  isListening: boolean
}

const TABS: { id: Tab; label: string; icon: IconName }[] = [
  { id: 'meter', label: 'Meter', icon: 'meter' },
  { id: 'spectrum', label: 'Spectrum', icon: 'spectrum' },
  { id: 'dosimeter', label: 'Dose', icon: 'dose' },
  { id: 'reverb', label: 'Reverb', icon: 'reverb' },
  { id: 'history', label: 'History', icon: 'history' },
  { id: 'settings', label: 'Settings', icon: 'settings' },
]

export function TabBar({ active, onChange, isListening }: TabBarProps) {
  return (
    <nav
      className="flex flex-shrink-0 items-center justify-around border-t border-meter-border"
      style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
    >
      {TABS.map((tab) => {
        const isActive = active === tab.id
        return (
          <button
            key={tab.id}
            onClick={() => onChange(tab.id)}
            aria-current={isActive ? 'page' : undefined}
            className={`flex flex-col items-center justify-center py-2 px-0.5 flex-1 min-w-0 transition-colors min-h-[44px] short:flex-row short:gap-2 short:py-0 ${
              isActive ? 'text-meter-glow' : 'text-slate-400'
            }`}
          >
            <Icon name={tab.icon} className={`w-5 h-5 ${isActive && isListening ? 'rec-pulse' : ''}`} />
            <span className="text-[10px] font-mono mt-0.5 uppercase tracking-wide short:mt-0">{t(tab.label)}</span>
          </button>
        )
      })}
    </nav>
  )
}
