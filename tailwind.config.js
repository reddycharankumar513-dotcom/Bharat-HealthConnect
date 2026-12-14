/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        navy: {
          DEFAULT: '#080F20',
          950: '#03090C',
          900: '#080F20',
          800: '#101C26',
          700: '#163B5C',
        },
        midnight: '#03090C',
        darknavy: '#080F20',
        darksurface: '#101C26',
        emeraldref: '#00D084',
        brandblue: {
          DEFAULT: '#2563EB',
          600: '#2563EB',
          700: '#1D4ED8',
        },
        cyanaccent: '#22D3EE',
        clinicalwhite: '#FFFFFF',
        softgrey: '#F5F7FA',
        textslate: '#475569',
        emergency: '#DC2626',
        status: {
          success: '#16A34A',
          warning: '#D97706',
          critical: '#DC2626',
          info: '#2563EB',
        },
        surface: '#F5F7FA',
        teal: {
          50: '#f0fdfa',
          100: '#ccfbf1',
          200: '#99f6e4',
          300: '#5eead4',
          400: '#2dd4bf',
          500: '#14b8a6',
          600: '#0d9488',
          700: '#0f766e',
          800: '#115e59',
          900: '#044347',
          950: '#02282a',
        },
        medblue: {
          50: '#eff6ff',
          100: '#dbeafe',
          200: '#bfdbfe',
          300: '#93c5fd',
          400: '#60a5fa',
          500: '#3b82f6',
          600: '#2563eb',
          700: '#1d4ed8',
          800: '#1e40af',
          900: '#071A2B',
        },
        mint: {
          50: '#ecfdf5',
          100: '#d1fae5',
          200: '#a7f3d0',
          300: '#6ee7b7',
          400: '#34d399',
          500: '#10b981',
          600: '#059669',
          700: '#047857',
        }
      },
      fontFamily: {
        sans: ['Inter', 'Noto Sans Devanagari', 'Noto Sans Telugu', 'Noto Sans Tamil', 'Noto Sans Kannada', 'Plus Jakarta Sans', 'system-ui', '-apple-system', 'sans-serif'],
        display: ['Plus Jakarta Sans', 'Inter', 'Noto Sans Devanagari', 'Noto Sans Telugu', 'system-ui', 'sans-serif'],
        mono: ['JetBrains Mono', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      boxShadow: {
        'subtle': '0 1px 3px 0 rgba(7, 26, 43, 0.05), 0 1px 2px 0 rgba(7, 26, 43, 0.03)',
        'card': '0 4px 10px -2px rgba(7, 26, 43, 0.05), 0 2px 4px -1px rgba(7, 26, 43, 0.03)',
        'elevated': '0 12px 24px -4px rgba(7, 26, 43, 0.08), 0 4px 8px -2px rgba(7, 26, 43, 0.04)',
      }
    },
  },
  plugins: [],
};
