import type { Tab } from '../types'

interface TabBarProps {
  active: Tab
  onChange: (tab: Tab) => void
  isListening: boolean
}

const TABS: { id: Tab; label: string; icon: string }[] = [
  { id: 'meter', label: 'Meter', icon: 'M' },
  { id: 'spectrum', label: 'Spectrum', icon: '∿' },
  { id: 'dosimeter', label: 'Dose', icon: '%' },
  { id: 'reverb', label: 'Reverb', icon: '◣' },
  { id: 'history', label: 'History', icon: '◷' },
  { id: 'settings', label: 'Settings', icon: '⚙' },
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
            className={`flex flex-col items-center justify-center py-2 px-0.5 flex-1 min-w-0 transition-colors min-h-[44px] short:flex-row short:gap-2 short:py-0 ${
              isActive ? 'text-meter-glow' : 'text-slate-500'
            }`}
          >
            <span
              className={`text-lg font-mono leading-none ${isActive && isListening ? 'rec-pulse' : ''}`}
              style={{ fontWeight: isActive ? 700 : 400 }}
            >
              {tab.icon}
            </span>
            <span className="text-[10px] font-mono mt-0.5 uppercase tracking-wide short:mt-0">{tab.label}</span>
          </button>
        )
      })}
    </nav>
  )
}
