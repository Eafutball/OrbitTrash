/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        orbit: {
          bg: '#04050c',
          panel: 'rgba(10, 14, 28, 0.82)',
          panelSolid: '#0a0e1c',
          edge: 'rgba(90, 160, 255, 0.22)',
          cyan: '#35d0ff',
          green: '#39ffa0',
          amber: '#ffb347',
          orange: '#ff7a3d',
          red: '#ff4d5e',
          violet: '#b18cff',
        },
      },
      fontFamily: {
        sans: [
          'Inter',
          'Roboto',
          'system-ui',
          '-apple-system',
          'Segoe UI',
          'sans-serif',
        ],
        mono: ['ui-monospace', 'SFMono-Regular', 'Menlo', 'Consolas', 'monospace'],
      },
      boxShadow: {
        glowCyan: '0 0 18px rgba(53, 208, 255, 0.55)',
        glowGreen: '0 0 18px rgba(57, 255, 160, 0.5)',
        glowOrange: '0 0 18px rgba(255, 122, 61, 0.55)',
        glowRed: '0 0 18px rgba(255, 77, 94, 0.6)',
      },
      keyframes: {
        fadeUp: {
          '0%': { opacity: '0', transform: 'translateY(10px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        flash: {
          '0%': { opacity: '0.85' },
          '100%': { opacity: '0' },
        },
        pulseGlow: {
          '0%, 100%': { opacity: '0.6' },
          '50%': { opacity: '1' },
        },
        shake: {
          '0%, 100%': { transform: 'translate(0, 0)' },
          '20%': { transform: 'translate(-4px, 2px)' },
          '40%': { transform: 'translate(4px, -2px)' },
          '60%': { transform: 'translate(-3px, -1px)' },
          '80%': { transform: 'translate(3px, 1px)' },
        },
      },
      animation: {
        fadeUp: 'fadeUp 0.3s ease-out both',
        flash: 'flash 0.6s ease-out both',
        pulseGlow: 'pulseGlow 1.6s ease-in-out infinite',
        shake: 'shake 0.4s ease-in-out',
      },
    },
  },
  plugins: [],
};
