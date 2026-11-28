import type { Config } from 'tailwindcss'

const config: Config = {
  content: [
    './pages/**/*.{js,ts,jsx,tsx,mdx}',
    './components/**/*.{js,ts,jsx,tsx,mdx}',
    './app/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        tv: {
          bg: '#131722',
          panel: '#1e222d',
          surface: '#2a2e39',
          border: '#2a2e39',
          borderLight: '#363a45',
          text: '#d1d4dc',
          textMuted: '#787b86',
          textDim: '#50535e',
          green: '#089981',
          greenHover: '#067a67',
          red: '#f23645',
          redHover: '#cc2431',
          blue: '#2962ff',
          blueHover: '#1e53e5',
          gold: '#fcc419',
        },
      },
      fontFamily: {
        sans: ['-apple-system', 'BlinkMacSystemFont', '"Trebuchet MS"', 'Roboto', 'Ubuntu', 'sans-serif'],
        mono: ['"Roboto Mono"', 'Menlo', 'Consolas', 'monospace'],
      },
      fontSize: {
        '2xs': '10px',
        xs: '11px',
        sm: '12px',
        base: '13px',
      },
      boxShadow: {
        'tv-popup': '0 4px 16px rgba(0, 0, 0, 0.45), 0 0 0 1px #2a2e39',
      },
    },
  },
  plugins: [],
}

export default config
