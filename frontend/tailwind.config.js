import path from 'node:path';
import { fileURLToPath } from 'node:url';

const rootDir = path.dirname(fileURLToPath(import.meta.url)).replace(/\\/g, '/');

/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: [`${rootDir}/index.html`, `${rootDir}/src/**/*.{ts,tsx}`],
  theme: {
    extend: {
      fontFamily: {
        sans: [
          '"Plus Jakarta Sans"',
          'system-ui',
          '-apple-system',
          '"Segoe UI"',
          'sans-serif',
        ],
        display: [
          '"Plus Jakarta Sans"',
          'system-ui',
          '-apple-system',
          '"Segoe UI"',
          'sans-serif',
        ],
        editorial: ['"Newsreader"', 'Georgia', 'Cambria', '"Times New Roman"', 'serif'],
        mono: [
          '"JetBrains Mono"',
          '"Cascadia Mono"',
          'ui-monospace',
          'SFMono-Regular',
          'Consolas',
          'monospace',
        ],
      },
      colors: {
        canvas: 'rgb(var(--bg-canvas) / <alpha-value>)',
        surface: 'rgb(var(--bg-surface) / <alpha-value>)',
        elevated: 'rgb(var(--bg-elevated) / <alpha-value>)',
        sunken: 'rgb(var(--bg-sunken) / <alpha-value>)',
        ink: {
          DEFAULT: 'rgb(var(--text-primary) / <alpha-value>)',
          muted: 'rgb(var(--text-secondary) / <alpha-value>)',
          subtle: 'rgb(var(--text-tertiary) / <alpha-value>)',
        },
        line: {
          DEFAULT: 'rgb(var(--border-subtle) / <alpha-value>)',
          strong: 'rgb(var(--border-strong) / <alpha-value>)',
        },
        primary: {
          DEFAULT: 'rgb(var(--primary) / <alpha-value>)',
          hover: 'rgb(var(--primary-hover) / <alpha-value>)',
          ink: 'rgb(var(--primary-ink) / <alpha-value>)',
        },
        brand: {
          DEFAULT: 'rgb(var(--brand) / <alpha-value>)',
          hover: 'rgb(var(--brand-hover) / <alpha-value>)',
          on: 'rgb(var(--brand-on) / <alpha-value>)',
          soft: 'rgb(var(--brand-soft) / <alpha-value>)',
          ink: 'rgb(var(--brand-ink) / <alpha-value>)',
        },
        sidebar: {
          DEFAULT: 'rgb(var(--sidebar-bg) / <alpha-value>)',
          elevated: 'rgb(var(--sidebar-elevated) / <alpha-value>)',
          line: 'rgb(var(--sidebar-border) / <alpha-value>)',
          ink: 'rgb(var(--sidebar-ink) / <alpha-value>)',
          muted: 'rgb(var(--sidebar-muted) / <alpha-value>)',
          active: 'rgb(var(--sidebar-active-bg) / <alpha-value>)',
          'active-ink': 'rgb(var(--sidebar-active-ink) / <alpha-value>)',
        },
        success: {
          DEFAULT: 'rgb(var(--status-success) / <alpha-value>)',
          soft: 'rgb(var(--status-success-soft) / <alpha-value>)',
          ink: 'rgb(var(--status-success-ink) / <alpha-value>)',
        },
        warning: {
          DEFAULT: 'rgb(var(--status-warning) / <alpha-value>)',
          soft: 'rgb(var(--status-warning-soft) / <alpha-value>)',
          ink: 'rgb(var(--status-warning-ink) / <alpha-value>)',
        },
        danger: {
          DEFAULT: 'rgb(var(--status-danger) / <alpha-value>)',
          soft: 'rgb(var(--status-danger-soft) / <alpha-value>)',
          ink: 'rgb(var(--status-danger-ink) / <alpha-value>)',
        },
        info: {
          DEFAULT: 'rgb(var(--status-info) / <alpha-value>)',
          soft: 'rgb(var(--status-info-soft) / <alpha-value>)',
          ink: 'rgb(var(--status-info-ink) / <alpha-value>)',
        },
      },
      borderRadius: {
        xs: '0.25rem',
        sm: '0.4375rem',
        md: '0.5625rem',
        lg: '0.75rem',
        xl: '0.9375rem',
        '2xl': '1.125rem',
      },
      boxShadow: {
        xs: 'var(--shadow-xs)',
        card: 'var(--shadow-card)',
        'card-hover': 'var(--shadow-card-hover)',
        float: 'var(--shadow-float)',
      },
      spacing: {
        sidebar: '16rem',
        'sidebar-collapsed': '4.5rem',
      },
      screens: {
        'mobile-landscape': {
          raw: '(orientation: landscape) and (min-width: 560px) and (max-width: 1023.98px)',
        },
        'short-landscape': {
          raw: '(orientation: landscape) and (max-height: 520px) and (max-width: 1023.98px)',
        },
      },
    },
  },
  plugins: [],
};
