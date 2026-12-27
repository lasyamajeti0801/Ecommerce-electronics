/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        obsidian: {
          950: '#050508',
          900: '#09090F',
          850: '#0E0E17',
          800: '#141421',
          700: '#1D1D2F',
        },
        purple: {
          electric: '#8B5CF6',
          neon: '#A855F7',
          glow: '#C084FC',
          deep: '#4C1D95',
        },
        silver: {
          100: '#F8FAFC',
          200: '#E2E8F0',
          300: '#CBD5E1',
          400: '#94A3B8',
          500: '#64748B',
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'sans-serif'],
        display: ['Space Grotesk', 'Inter', 'system-ui', 'sans-serif'],
        mono: ['JetBrains Mono', 'monospace'],
      },
      boxShadow: {
        'purple-glow': '0 0 30px rgba(139, 92, 246, 0.25)',
        'purple-soft': '0 10px 40px -10px rgba(168, 85, 247, 0.2)',
        'glass': '0 8px 32px rgba(0, 0, 0, 0.45)',
      },
    },
  },
  plugins: [],
}
