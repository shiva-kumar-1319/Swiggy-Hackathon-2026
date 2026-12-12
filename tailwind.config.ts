import type { Config } from 'tailwindcss'

// Tailwind v4 reads runtime tokens from app/globals.css.
// This config mirrors the Swiggy palette for editor tooling and plugins.
const config: Config = {
  content: [
    './app/**/*.{ts,tsx}',
    './components/**/*.{ts,tsx}',
    './lib/**/*.{ts,tsx}',
  ],
  theme: {
    extend: {
      colors: {
        swiggy: '#FC8019',
        swiggyDark: '#E26A0A',
        background: '#F5F5F5',
        card: '#FFFFFF',
        text: '#3D4152',
        textSecondary: '#686B78',
        veg: '#60B246',
        nonVeg: '#E23744',
        vegan: '#8B5CF6',
        primary: '#FC8019',
        'primary-hover': '#E26A0A',
        'primary-soft': '#FFF3E8',
        surface: '#FFFFFF',
        'surface-muted': '#F5F5F5',
        ink: '#3D4152',
        'ink-muted': '#686B78',
        success: '#60B246',
        danger: '#E23744',
        warning: '#DB7C38',
      },
      fontFamily: {
        sans: ['system-ui', '-apple-system', 'Segoe UI', 'sans-serif'],
      },
      borderRadius: {
        xl: '12px',
        '2xl': '16px',
        button: '4px',
        card: '8px',
      },
      boxShadow: {
        card: '0 2px 8px rgba(0, 0, 0, 0.08)',
        'swiggy-soft': '0 2px 8px rgba(0, 0, 0, 0.08)',
      },
      keyframes: {
        fadeIn: {
          from: { opacity: '0' },
          to: { opacity: '1' },
        },
        slideUp: {
          from: { transform: 'translate3d(0, 100%, 0)' },
          to: { transform: 'translate3d(0, 0, 0)' },
        },
        shimmer: {
          '0%': { backgroundPosition: '200% 0' },
          '100%': { backgroundPosition: '-200% 0' },
        },
      },
      animation: {
        fadeIn: 'fadeIn 0.3s ease-in both',
        slideUp: 'slideUp 0.3s cubic-bezier(0.22, 1, 0.36, 1) both',
      },
    },
  },
  plugins: [],
}

export default config
