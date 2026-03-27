import type { Config } from 'tailwindcss'

const config: Config = {
  content: [
    './src/pages/**/*.{js,ts,jsx,tsx,mdx}',
    './src/components/**/*.{js,ts,jsx,tsx,mdx}',
    './src/app/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      colors: {
        twitch: {
          purple: '#9147ff',
          dark: '#0e0e10',
          card: '#18181b',
          border: '#2d2d35',
          text: '#efeff1',
          muted: '#adadb8',
        },
      },
      animation: {
        'vote-bar': 'vote-bar 0.5s ease-out forwards',
        'pulse-glow': 'pulse-glow 2s infinite',
      },
      keyframes: {
        'vote-bar': {
          '0%': { width: '0%' },
          '100%': { width: 'var(--target-width)' },
        },
        'pulse-glow': {
          '0%, 100%': { boxShadow: '0 0 5px #9147ff' },
          '50%': { boxShadow: '0 0 20px #9147ff, 0 0 40px #9147ff' },
        },
      },
    },
  },
  plugins: [],
}

export default config
