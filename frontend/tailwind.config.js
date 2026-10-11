/** @type {import('tailwindcss').Config} */

// Colours resolve to CSS variables (see src/styles/tokens.css) so the dark /
// light palettes share one definition and support Tailwind opacity modifiers.
const token = (name) => `rgb(var(--c-${name}) / <alpha-value>)`;

export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        canvas: token('canvas'),
        surface: token('surface'),
        panel: token('panel'),
        inset: token('inset'),
        line: token('line'),
        ink: token('ink'),
        muted: token('muted'),
        accent: token('accent'),
        'accent-ink': token('accent-ink'),
        locked: token('locked'),
        repair: token('repair'),
        inspect: token('inspect'),
        running: token('running'),
      },
      fontFamily: {
        sans: ['"IBM Plex Sans"', 'system-ui', 'sans-serif'],
        cond: ['"IBM Plex Sans Condensed"', '"IBM Plex Sans"', 'system-ui', 'sans-serif'],
        mono: ['"IBM Plex Mono"', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      borderRadius: {
        none: '0px',
        DEFAULT: '2px',
        sm: '2px',
        md: '2px',
        lg: '2px',
        xl: '2px',
        '2xl': '2px',
        '3xl': '2px',
        full: '2px',
      },
      boxShadow: {
        // Hard-edged "print" shadow only, no soft glow anywhere
        tag: '4px 4px 0 0 rgb(var(--c-line))',
      },
    },
  },
  plugins: [],
}
