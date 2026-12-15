/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        ink: { 950: '#0e0c0a', 900: '#14110e', 850: '#1a1612', 800: '#211c17', 700: '#2c251e', 600: '#3a3128', 500: '#4d4135' },
        gold: { 300: '#f0d79a', 400: '#e2bd6a', 500: '#c99a45', 600: '#a67a32', 700: '#7d5a24' },
        bronze: { 400: '#c98a5a', 500: '#a8693d' },
        parchment: { 50: '#fbf5e6', 100: '#f3e7c9', 200: '#e8d6a8', 300: '#d6bd84', 700: '#5b4527', 900: '#2e2214' },
        blood: { 400: '#e06a5a', 500: '#c2412f', 600: '#952c1f' },
        moss: { 400: '#8fbf6a', 500: '#5f9440' },
        arcane: { 400: '#8ea2f0', 500: '#6475d6' },
      },
      fontFamily: {
        display: ['Cinzel', 'serif'],
        sans: ['Inter', 'system-ui', 'sans-serif'],
        serif: ['"Crimson Pro"', 'Georgia', 'serif'],
      },
      boxShadow: {
        card: '0 1px 0 rgba(240,215,154,0.06) inset, 0 8px 24px rgba(0,0,0,0.35)',
      },
      keyframes: {
        roll: { '0%': { transform: 'rotate(0) scale(.6)', opacity: '0' }, '60%': { transform: 'rotate(380deg) scale(1.1)', opacity: '1' }, '100%': { transform: 'rotate(360deg) scale(1)' } },
        fadein: { from: { opacity: '0', transform: 'translateY(4px)' }, to: { opacity: '1', transform: 'none' } },
        pulseRing: { '0%': { r: '10', opacity: '.9' }, '100%': { r: '30', opacity: '0' } },
      },
      animation: { roll: 'roll .6s ease-out', fadein: 'fadein .2s ease-out' },
    },
  },
  plugins: [],
};
