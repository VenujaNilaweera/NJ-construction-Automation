import type { Config } from 'tailwindcss';
// Tailwind reads the same CSS variables as globals.css, so utilities follow the active theme.
const config: Config = {
  content: ['./src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        bg: 'var(--bg)', rail: 'var(--rail)', bar: 'var(--bar)', card: 'var(--cell)', line: 'var(--line)',
        txt: 'var(--txt)', mut: 'var(--mut)', acc: 'var(--acc)',
        lift: 'var(--c-lift)', gen: 'var(--c-gen)', ac: 'var(--c-ac)', filter: 'var(--c-filter)', panel: 'var(--c-panel)',
      },
      fontFamily: { sans: ['Inter', 'system-ui', 'sans-serif'] },
    },
  },
  plugins: [],
};
export default config;
