// Drawn icons instead of characters such as ▶ and ⚙: iOS shows those as colour
// emoji, and other symbols vary in size between fonts.
const PATHS = {
  meter: 'M4 17a8 8 0 1 1 16 0M12 17l4-6',
  spectrum: 'M5 20v-6M10 20V9M15 20V4M20 20v-9',
  dose: 'M6 18 18 6M7.5 9a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3ZM16.5 18a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3Z',
  reverb: 'M4 4v16h16M8 5c1 7 4 10 12 11',
  history: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM12 7v5l3 2',
  settings: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 9a2 2 0 1 0 0-4 2 2 0 0 0 0 4ZM9 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4Z',
  download: 'M12 4v11M7 11l5 5 5-5M5 20h14',
  mark: 'M6 21V4h11l-3 4 3 4H6',
  reset: 'M5 12a7 7 0 1 0 2.5-5.4M5 4v4h4',
  warning: 'M12 4 2.5 20h19L12 4ZM12 10v4M12 17v.01',
  chevron: 'M6 9l6 6 6-6',
  play: 'M8 5v14l11-7L8 5Z',
  stop: 'M7 7h10v10H7V7Z',
}

export type IconName = keyof typeof PATHS

export function Icon({ name, className = 'w-5 h-5' }: { name: IconName; className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={`inline-block flex-shrink-0 ${className}`}
      fill={name === 'play' || name === 'stop' ? 'currentColor' : 'none'}
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={PATHS[name]} />
    </svg>
  )
}
