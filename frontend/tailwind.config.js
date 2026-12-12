/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        obsidian: '#ECEBE6',
        carbon: '#F7F6F2',
        graphite: '#FFFFFF',
        hover: '#E2E0D8',
        rowalt: '#E6E4DD',
        ti: {
          dark: '#DCDAD0',
          gun: '#C8C5BA',
          brushed: '#6E737E',
          satin: '#525660',
          light: '#3A3E47',
          plat: '#2A2D34',
        },
        gold: {
          DEFAULT: '#2A2D34',
          light: '#3A3E47',
          antique: '#525660',
          muted: '#6E737E',
          dark: '#1D1F24',
        },
        pos: '#15803D',
        neg: '#DC2626',
        warn: '#D97706',
        info: '#6E737E',
      },
      fontFamily: {
        head: ['"Plus Jakarta Sans"', 'sans-serif'],
        sans: ['"DM Sans"', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'monospace'],
      },
      borderRadius: { card: '12px', btn: '8px' },
    },
  },
  plugins: [],
};
