/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', 'system-ui', '-apple-system', 'sans-serif'],
        display: ['"Fraunces"', 'Georgia', 'serif'],
      },
      colors: {
        brand: {
          50: '#f2f7f5',
          100: '#dfede7',
          200: '#c0dad0',
          500: '#2d6a56',
          600: '#1f5242',
          700: '#183f33',
          800: '#142f26',
          900: '#10241d',
          950: '#0a1813',
        },
        saffron: {
          50: '#fdf4f0',
          100: '#fae5dc',
          200: '#f4c7b3',
          400: '#e07a54',
          500: '#c85a32',
          600: '#aa4522',
          700: '#89361b',
        },
        ivory: '#faf7f2',
      },
      boxShadow: {
        soft: '0 2px 16px -4px rgba(16, 36, 29, 0.08), 0 1px 4px -1px rgba(16, 36, 29, 0.04)',
        card: '0 8px 30px -12px rgba(16, 36, 29, 0.14)',
      },
    },
  },
  plugins: [],
};
