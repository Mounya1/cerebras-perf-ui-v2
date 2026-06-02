/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        cerebras: {
          50: '#eef7ff',
          100: '#d9ecff',
          200: '#bcdfff',
          300: '#8eccff',
          400: '#59b0ff',
          500: '#338dff',
          600: '#1b6cf5',
          700: '#1456e1',
          800: '#1746b6',
          900: '#193d8f',
          950: '#142757',
        },
        surface: {
          0: '#0a0e17',
          1: '#0f1520',
          2: '#151c2a',
          3: '#1c2536',
          4: '#243042',
        },
      },
      fontFamily: {
        mono: ['JetBrains Mono', 'SF Mono', 'monospace'],
        display: ['DM Sans', 'system-ui', 'sans-serif'],
        body: ['DM Sans', 'system-ui', 'sans-serif'],
      },
    },
  },
  plugins: [],
}
