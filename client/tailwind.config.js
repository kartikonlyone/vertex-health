/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: { brand: { DEFAULT: '#0D9488', dark: '#0F766E', light: '#CCFBF1', 50: '#F0FDFA' }, emerald: { 600: '#059669' } },
      fontFamily: { sans: ['Inter', 'system-ui', 'sans-serif'] },
      boxShadow: { card: '0 1px 2px rgba(15,23,42,.05), 0 4px 16px rgba(15,23,42,.06)' },
    },
  },
  plugins: [],
};
