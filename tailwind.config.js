/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      fontFamily: {
        sans: ['Vazirmatn', 'Tahoma', 'Arial', 'sans-serif'],
      },
      colors: {
        mci: '#008B9A',
        irancell: '#F5A623',
        rightel: '#8E2462',
        shatel: '#1D4ED8',
        unknown: '#64748B',
      },
      boxShadow: {
        panel: '0 8px 30px rgba(15, 23, 42, 0.12)',
        pill: '0 4px 16px rgba(15, 23, 42, 0.10)',
      },
    },
  },
  plugins: [],
};
