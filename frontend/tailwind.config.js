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
        sans: ['"Inter"', '"Plus Jakarta Sans"', 'system-ui', '-apple-system', 'Segoe UI', 'sans-serif'],
        display: ['"Plus Jakarta Sans"', '"Inter"', 'system-ui', 'sans-serif'],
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
          soft: 'rgb(var(--brand-soft) / <alpha-value>)',
          ink: 'rgb(var(--brand-ink) / <alpha-value>)',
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
        sm: '0.5rem',
        md: '0.6875rem',
        lg: '0.875rem',
        xl: '1.125rem',
        '2xl': '1.375rem',
      },
      boxShadow: {
        xs: 'var(--shadow-xs)',
        card: 'var(--shadow-card)',
        float: 'var(--shadow-float)',
      },
      spacing: {
        sidebar: '16.25rem',
        'sidebar-collapsed': '4.5rem',
      },
    },
  },
  plugins: [],
};
