/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        // Backgrounds
        bg: '#09090F',
        'bg-elev': '#0E0E16',
        panel: '#13131D',
        card: '#181824',
        border: '#252536',
        // Text
        text: '#F8FAFC',
        'text-muted': '#94A3B8',
        'text-dim': '#64748B',
        // Brand
        purple: '#7C3AED',
        'purple-2': '#A855F7',
        'purple-3': '#C084FC',
        // Status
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
        'glow-sm': '0 0 12px rgba(124, 58, 237, 0.15)',
        'glow': '0 0 24px rgba(124, 58, 237, 0.25)',
        'glow-lg': '0 0 48px rgba(124, 58, 237, 0.35)',
        'card': '0 2px 8px rgba(0, 0, 0, 0.4), 0 0 1px rgba(255,255,255,0.03)',
        'card-hover': '0 8px 24px rgba(0, 0, 0, 0.5), 0 0 2px rgba(124, 58, 237, 0.2)',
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