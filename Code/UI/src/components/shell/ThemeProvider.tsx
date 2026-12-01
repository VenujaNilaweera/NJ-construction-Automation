'use client';
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
export type Theme = 'dark' | 'light';
const Ctx = createContext<{ theme: Theme; toggle: () => void }>({ theme: 'dark', toggle: () => {} });
export const useTheme = () => useContext(Ctx);

/** Holds the active theme and mirrors it to <html data-theme> (CSS variables do the actual restyling). */
export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setTheme] = useState<Theme>('dark');
  useEffect(() => { const t = (localStorage.getItem('nj-theme') as Theme) || 'dark'; setTheme(t); }, []);
  useEffect(() => { document.documentElement.dataset.theme = theme; localStorage.setItem('nj-theme', theme); }, [theme]);
  const toggle = useCallback(() => setTheme(t => (t === 'dark' ? 'light' : 'dark')), []);
  return <Ctx.Provider value={{ theme, toggle }}>{children}</Ctx.Provider>;
}
