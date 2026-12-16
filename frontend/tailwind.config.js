/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        navy: 'rgb(var(--kop-navy-rgb) / <alpha-value>)',
        'navy-hover': 'rgb(var(--kop-navy-hover-rgb) / <alpha-value>)',
        'navy-active': 'rgb(var(--kop-navy-active-rgb) / <alpha-value>)',
        blue: 'rgb(var(--kop-blue-rgb) / <alpha-value>)',
        'blue-hover': 'rgb(var(--kop-blue-hover-rgb) / <alpha-value>)',
        'blue-active': 'rgb(var(--kop-blue-active-rgb) / <alpha-value>)',
        background: 'rgb(var(--kop-background-rgb) / <alpha-value>)',
        surface: 'rgb(var(--kop-surface-rgb) / <alpha-value>)',
        text: 'rgb(var(--kop-text-rgb) / <alpha-value>)',
        muted: 'rgb(var(--kop-text-muted-rgb) / <alpha-value>)',
        'muted-strong': 'rgb(var(--kop-text-muted-strong-rgb) / <alpha-value>)',
        border: 'rgb(var(--kop-border-rgb) / <alpha-value>)',
        'border-strong': 'rgb(var(--kop-border-strong-rgb) / <alpha-value>)',
        success: 'rgb(var(--kop-success-rgb) / <alpha-value>)',
        'success-text': 'rgb(var(--kop-success-text-rgb) / <alpha-value>)',
        warning: 'rgb(var(--kop-warning-rgb) / <alpha-value>)',
        'warning-text': 'rgb(var(--kop-warning-text-rgb) / <alpha-value>)',
        danger: 'rgb(var(--kop-danger-rgb) / <alpha-value>)',
        'danger-hover': 'rgb(var(--kop-danger-hover-rgb) / <alpha-value>)',
        'danger-active': 'rgb(var(--kop-danger-active-rgb) / <alpha-value>)',
        'danger-text': 'rgb(var(--kop-danger-text-rgb) / <alpha-value>)',
      },
      borderColor: {
        DEFAULT: 'rgb(var(--kop-border-rgb) / <alpha-value>)',
      },
      fontFamily: {
        sans: ['var(--kop-font-sans)'],
      },
      fontSize: {
        '11': ['11px', { lineHeight: '16px' }],
        '12': ['12px', { lineHeight: '18px' }],
        '13': ['13px', { lineHeight: '20px' }],
        '14': ['14px', { lineHeight: '20px' }],
        '16': ['16px', { lineHeight: '24px' }],
        '20': ['20px', { lineHeight: '28px', letterSpacing: 'var(--kop-tracking-heading)' }],
        '28': ['28px', { lineHeight: '34px', letterSpacing: 'var(--kop-tracking-heading)' }],
        '36': ['36px', { lineHeight: '42px', letterSpacing: 'var(--kop-tracking-heading)' }],
      },
      fontWeight: {
        ui: '500',
      },
      letterSpacing: {
        heading: 'var(--kop-tracking-heading)',
        label: 'var(--kop-tracking-label)',
      },
      borderRadius: {
        control: 'var(--kop-radius-control)',
        panel: 'var(--kop-radius-panel)',
        pill: 'var(--kop-radius-pill)',
      },
      boxShadow: {
        flyout: 'var(--kop-shadow-flyout)',
      },
      spacing: {
        sidebar: 'var(--kop-sidebar-width)',
        content: 'var(--kop-content-max)',
        'content-pad': 'var(--kop-content-padding)',
        row: 'var(--kop-row-height)',
      },
      transitionDuration: {
        micro: 'var(--kop-duration-micro)',
        panel: 'var(--kop-duration-panel)',
      },
      transitionTimingFunction: {
        kop: 'var(--kop-ease)',
      },
      keyframes: {
        'kop-fade-in': {
          from: { opacity: '0' },
          to: { opacity: '1' },
        },
        'kop-dialog-in': {
          from: { opacity: '0', transform: 'translateY(6px) scale(0.99)' },
          to: { opacity: '1', transform: 'translateY(0) scale(1)' },
        },
        'kop-toast-in': {
          from: { opacity: '0', transform: 'translateY(8px)' },
          to: { opacity: '1', transform: 'translateY(0)' },
        },
      },
      animation: {
        'kop-fade-in': 'kop-fade-in var(--kop-duration-panel) var(--kop-ease) both',
        'kop-dialog-in': 'kop-dialog-in var(--kop-duration-panel) var(--kop-ease) both',
        'kop-toast-in': 'kop-toast-in var(--kop-duration-panel) var(--kop-ease) both',
      },
    },
  },
  plugins: [],
}
