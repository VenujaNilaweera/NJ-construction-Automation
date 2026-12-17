'use client';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useLayoutEffect, useRef } from 'react';
import { prefersReducedMotion } from '@/lib/motion';

const GIVE_UP_MS = 700; // never hold the screen longer than this
const clean = (path: string) => path.replace(/\/+$/, '') || '/';
const menuTile = (path: string) => Array.from(document.querySelectorAll<HTMLAnchorElement>('a:has(>.menu-card)')).find(a => clean(a.pathname) === path)?.querySelector<HTMLElement>('.menu-tile');

/**
 * Moving between screens: the page area slides, and the tapped menu icon grows into the icon of the page header
 * (and back). The rail, title bar and alarm badge stay still. Uses the browser's View Transitions; the styles are in
 * globals.css under "Page transitions". Mounted once in app/layout.tsx.
 */
export function PageTransitions() {
  const router = useRouter();
  const pathname = clean(usePathname());
  const arrived = useRef<(() => void) | undefined>(undefined);
  const here = useRef(pathname);
  useLayoutEffect(() => { here.current = pathname; arrived.current?.(); arrived.current = undefined; }, [pathname]);

  useEffect(() => {
    const root = document.documentElement;
    let run = 0;
    const onClick = (e: MouseEvent) => {
      const link = (e.target as Element | null)?.closest?.('a');
      if (!link || e.defaultPrevented || e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey || link.target || link.hasAttribute('download')) return;
      if (link.origin !== window.location.origin || clean(link.pathname) === here.current) return;
      if (typeof document.startViewTransition !== 'function' || prefersReducedMotion() || root.classList.contains('theme-switching')) return;
      e.preventDefault(); // we navigate ourselves; the link's own onClick still runs
      const from = here.current;
      const to = clean(link.pathname);
      const mine = ++run;
      root.classList.add('nav');
      root.dataset.nav = to === '/' ? 'back' : 'forward';
      const opened = from === '/' ? menuTile(to) : undefined;
      if (opened) opened.style.setProperty('view-transition-name', 'page-icon');
      let closing: HTMLElement | null | undefined;
      const move = document.startViewTransition(async () => {
        opened?.style.removeProperty('view-transition-name');
        const there = new Promise<void>(resolve => { arrived.current = resolve; window.setTimeout(resolve, GIVE_UP_MS); });
        router.push(link.pathname + link.search + link.hash);
        await there;
        if (to === '/') { closing = menuTile(from); closing?.style.setProperty('view-transition-name', 'page-icon'); }
      });
      void move.ready.catch(() => {}); // skipped, for example when another link is clicked quickly
      void move.finished.catch(() => {}).finally(() => {
        closing?.style.removeProperty('view-transition-name');
        if (mine === run) { root.classList.remove('nav'); delete root.dataset.nav; }
      });
    };
    document.addEventListener('click', onClick, true);
    return () => document.removeEventListener('click', onClick, true);
  }, [router]);
  return null;
}
