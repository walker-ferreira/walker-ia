/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        bg: '#0a0a0f',
        'bg-elev': '#111119',
        panel: '#15151f',
        border: '#262636',
        text: '#e6e8f0',
        'text-muted': '#9a9ab0',
        'text-dim': '#6a6a82',
        purple: '#a855f7',
        'purple-2': '#7c3aed',
        emerald: '#10b981',
        amber: '#f59e0b',
        rose: '#f43f5e'
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', 'Segoe UI', 'sans-serif'],
        mono: ['JetBrains Mono', 'Consolas', 'monospace']
      },
      borderRadius: {
        sm: '6px',
        md: '10px',
        lg: '14px'
      }
    }
  },
  plugins: []
};