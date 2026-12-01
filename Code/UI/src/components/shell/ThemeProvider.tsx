'use client';
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { prefersReducedMotion } from '@/lib/motion';

export type Theme = 'dark' | 'light';
/** Viewport point (CSS px) the theme change spreads out from, e.g. the centre of the theme button. */
export type Origin = { x: number; y: number };
const Ctx = createContext<{ theme: Theme; toggle: (origin?: Origin) => void }>({ theme: 'dark', toggle: () => {} });
export const useTheme = () => useContext(Ctx);

const REVEAL_MS = 650;

/**
 * Holds the active theme and mirrors it to <html data-theme> (CSS variables do the actual restyling).
 * Switching uses the View Transitions API: the new theme grows as a circle from the button that was
 * pressed until it covers the whole window. Falls back to an instant switch when unsupported or
 * when the OS asks for reduced motion.
 */
export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setTheme] = useState<Theme>('dark');
  const themeRef = useRef(theme);
  themeRef.current = theme;

  // <html data-theme> is already set from localStorage by the inline script in layout.tsx (before first paint).
  // Mirror state -> DOM only after that value has been read, so a page load never flashes the default theme.
  const loaded = useRef(false);
  useEffect(() => {
    if (!loaded.current) return;
    document.documentElement.dataset.theme = theme;
    try { localStorage.setItem('nj-theme', theme); } catch {}
  }, [theme]);
  useEffect(() => {
    loaded.current = true;
    setTheme(document.documentElement.dataset.theme === 'light' ? 'light' : 'dark');
  }, []);

  const toggle = useCallback((origin?: Origin) => {
    const next: Theme = themeRef.current === 'dark' ? 'light' : 'dark';
    const apply = () => {
      flushSync(() => setTheme(next));
      document.documentElement.dataset.theme = next;
    };
    if (typeof document.startViewTransition !== 'function' || prefersReducedMotion()) { apply(); return; }

    const x = origin?.x ?? window.innerWidth / 2;
    const y = origin?.y ?? window.innerHeight / 2;
    // Radius that reaches the farthest window corner from the origin.
    const r = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y));
    // Freeze CSS colour transitions while switching, so the revealed area is already in its final colours.
    const root = document.documentElement;
    root.classList.add('theme-switching');
    const vt = document.startViewTransition(apply);
    // Unfreeze only after the new theme is applied AND the reveal has ended (or was skipped, e.g. window hidden).
    Promise.allSettled([vt.updateCallbackDone, vt.finished])
      .then(() => {
        void getComputedStyle(root).color; // flush styles so the new colours are committed without transitions
        root.classList.remove('theme-switching');
      });
    vt.ready.then(() => {
      document.documentElement.animate(
        { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${r}px at ${x}px ${y}px)`] },
        { duration: REVEAL_MS, easing: 'cubic-bezier(.65,0,.35,1)', pseudoElement: '::view-transition-new(root)' },
      );
    }).catch(() => {});
  }, []);

  return <Ctx.Provider value={{ theme, toggle }}>{children}</Ctx.Provider>;
}
