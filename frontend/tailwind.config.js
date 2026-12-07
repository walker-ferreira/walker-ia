/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        bg: '#0B0B10',
        'bg-deep': '#0B0B10',
        'bg-base': '#14141C',
        'bg-elev': '#14141C',
        'bg-surface': '#1B1B26',
        'bg-elevated': '#222230',
        panel: '#1B1B26',
        card: '#222230',
        border: '#2A2A3B',
        'border-subtle': '#232332',
        'border-default': '#2E2E40',
        'border-strong': '#3D3D54',
        text: '#F5F5F5',
        'text-primary': '#F5F5F5',
        'text-secondary': '#D4D4D8',
        'text-muted': '#A1A1AA',
        'text-dim': '#71717A',
        purple: {
          DEFAULT: '#8B3DE9',
          200: '#DDD6FE',
          300: '#C4B5FD',
          400: '#A855F7',
          500: '#8B3DE9',
          600: '#7C3AED',
          700: '#6D28D9',
          800: '#4C1D95',
          900: '#3B0764',
        },
        'purple-2': '#A855F7',
        'purple-3': '#C4B5FD',
        success: '#22C55E',
        info: '#3B82F6',
        warning: '#F59E0B',
        error: '#EF4444',
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', 'Segoe UI', 'sans-serif'],
        mono: ['JetBrains Mono', 'Consolas', 'monospace']
      },
      borderRadius: {
        sm: '6px',
        md: '10px',
        lg: '14px',
        xl: '18px'
      },
      boxShadow: {
        'glow-sm': '0 0 12px rgba(139, 61, 233, 0.18)',
        'glow': '0 0 24px rgba(139, 61, 233, 0.28)',
        'glow-lg': '0 0 48px rgba(139, 61, 233, 0.35)',
        'card': '0 2px 8px rgba(0, 0, 0, 0.45), 0 0 1px rgba(255,255,255,0.03)',
        'card-hover': '0 8px 24px rgba(0, 0, 0, 0.55), 0 0 2px rgba(139, 61, 233, 0.25)',
      },
      animation: {
        'pulse-slow': 'pulse 3s cubic-bezier(0.4, 0, 0.6, 1) infinite',
        'spin-slow': 'spin 2s linear infinite',
        'fade-in': 'fadeIn 0.2s ease-out',
        'slide-up': 'slideUp 0.25s ease-out',
        'slide-down': 'slideDown 0.2s ease-out',
      },
      keyframes: {
        fadeIn: { '0%': { opacity: '0' }, '100%': { opacity: '1' } },
        slideUp: { '0%': { opacity: '0', transform: 'translateY(8px)' }, '100%': { opacity: '1', transform: 'translateY(0)' } },
        slideDown: { '0%': { opacity: '0', transform: 'translateY(-8px)' }, '100%': { opacity: '1', transform: 'translateY(0)' } },
      },
      transitionDuration: {
        '200': '200ms',
        '300': '300ms',
      }
    }
  },
  plugins: []
};