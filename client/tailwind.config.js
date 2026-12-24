/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        primary: {
          50: '#eff6ff',
          100: '#dbeafe',
          200: '#bfdbfe',
          300: '#93c5fd',
          400: '#60a5fa',
          500: '#3b82f6',
          600: '#2563eb',
          700: '#1d4ed8',
          800: '#1e40af',
          900: '#1e3a8a',
          950: '#172554',
        },
        secondary: {
          50: '#f8fafc',
          100: '#f1f5f9',
          200: '#e2e8f0',
          300: '#cbd5e1',
          400: '#94a3b8',
          500: '#64748b',
          600: '#475569',
          700: '#334155',
          800: '#1e293b',
          900: '#0f172a',
          950: '#020617',
        },
        // The landing page: black and white, with the colours of the app's icon
        // (an amber and red capsule on a blue label)
        capsule: { DEFAULT: '#ffb52e', red: '#c8302c' },
        // The desktop app's own blue (its bg-blue-600); light: on black
        brand: { DEFAULT: '#2563eb', dark: '#1d4ed8', light: '#60a5fa', pale: '#dbeafe' },
        label: { DEFAULT: '#1597e0', deep: '#24508f' },
        coal: { DEFAULT: '#1c1c1c', light: '#2a2a2a' },
        shelf: { DEFAULT: '#f4f4f4', dark: '#e7e7e7' },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
        // The landing page's: headings, and everything else
        display: ['"Red Hat Display"', 'system-ui', 'sans-serif'],
        text: ['"Red Hat Text"', 'system-ui', 'sans-serif'],
      },
    },
  },
  plugins: [],
}
