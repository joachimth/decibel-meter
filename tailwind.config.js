import plugin from 'tailwindcss/plugin'

/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  darkMode: 'class',
  // No sticky hover states after a tap on touch screens
  future: { hoverOnlyWhenSupported: true },
  theme: {
    extend: {
      colors: {
        meter: {
          green: '#22c55e',
          yellow: '#eab308',
          orange: '#f97316',
          red: '#ef4444',
          bg: '#0a0e14',
          surface: '#131820',
          border: '#1e2530',
          glow: '#00e5ff',
        },
      },
      fontFamily: {
        mono: ['ui-monospace', 'SFMono-Regular', 'Menlo', 'monospace'],
        display: ['system-ui', '-apple-system', 'sans-serif'],
      },
      animation: {
        'pulse-glow': 'pulse-glow 2s ease-in-out infinite',
        'needle-bounce': 'needle-bounce 0.1s ease-out',
      },
      keyframes: {
        'pulse-glow': {
          '0%, 100%': { opacity: '1' },
          '50%': { opacity: '0.6' },
        },
        'needle-bounce': {
          '0%': { transform: 'scaleY(0.8)' },
          '100%': { transform: 'scaleY(1)' },
        },
      },
    },
  },
  plugins: [
    plugin(({ addVariant }) => {
      // Phone held sideways: very little height, so layouts go side by side
      addVariant('short', '@media (orientation: landscape) and (max-height: 500px)')
    }),
  ],
}
