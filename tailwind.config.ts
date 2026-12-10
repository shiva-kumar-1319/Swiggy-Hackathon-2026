import type { Config } from 'tailwindcss'

// Tailwind v4 reads design tokens from app/globals.css.
// This config is kept for editor tooling and future plugin additions.
const config: Config = {
  content: [
    './app/**/*.{ts,tsx}',
    './components/**/*.{ts,tsx}',
    './lib/**/*.{ts,tsx}',
  ],
  theme: {
    extend: {
      colors: {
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
      borderRadius: {
        button: '4px',
        card: '8px',
      },
      boxShadow: {
        card: '0 2px 8px rgba(0, 0, 0, 0.08)',
      },
    },
  },
  plugins: [],
}

export default config
