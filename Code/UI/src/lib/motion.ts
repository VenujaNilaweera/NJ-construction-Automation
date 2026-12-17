// Shared animation settings (Motion library: https://motion.dev). Keep UI motion short and calm:
// this is an operator HMI. Never animate equipment state here; equipment visuals follow confirmed feedback only.
import { useLayoutEffect, useRef } from 'react';
import { animate, stagger } from 'motion';

export const EASE_OUT: [number, number, number, number] = [0.22, 1, 0.36, 1];

export function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/** Large background images: fade in only (opacity), never moved or scaled. */
const BACKDROP_TARGETS = '.hero-img';

/** Elements that fade/slide in, in document order, when a screen opens. Backgrounds are handled separately. */
const ENTRANCE_TARGETS = [
  '.conn-strip', '.hero-eyebrow', '.hero-title', '.hero-sub', '.menu-lbl', '.menu-card', '.about',
  '.back', '.sh', '.lbl', '.mc', '.pc', '.wcard',
].join(',');

/** Staggered fade-up of a screen's blocks. Returns a cancel function. */
export function playEntrance(root: ParentNode): () => void {
  if (prefersReducedMotion()) return () => {};
  const backdrops = Array.from(root.querySelectorAll<HTMLElement>(BACKDROP_TARGETS));
  const fade = backdrops.length ? animate(backdrops, { opacity: [0, 1] }, { duration: 0.9, ease: 'easeOut' }) : null;
  const els = Array.from(root.querySelectorAll<HTMLElement>(ENTRANCE_TARGETS))
    // Skip cards nested inside an animated card, so each block moves once.
    .filter((el, _, all) => !all.some(other => other !== el && other.contains(el)))
    .filter(el => !document.documentElement.classList.contains('nav') || !el.matches('.sh, .back'))
    .slice(0, 36);
  const controls = els.length
    ? animate(els, { opacity: [0, 1], y: [14, 0] }, { duration: 0.42, ease: EASE_OUT, delay: stagger(0.03) })
    : null;
  return () => { fade?.stop(); controls?.stop(); };
}

/** Smart-home style toggle feedback: the bulb pops with a springy overshoot (bigger and tilting when switching on). */
export function playBulbPop(bulb: HTMLElement, turningOn: boolean) {
  if (prefersReducedMotion()) return;
  animate(
    bulb,
    turningOn ? { scale: [0.55, 1], rotate: [-14, 0] } : { scale: [1.15, 1], rotate: [0, 0] },
    { type: 'spring', stiffness: 380, damping: turningOn ? 9 : 12 },
  );
}

/** Popup open: the background blurs in, the panel rises and settles. */
function playPopupOpen(back: HTMLElement) {
  animate(back, { opacity: [0, 1] }, { duration: 0.22, ease: 'easeOut' });
  const panel = back.firstElementChild;
  if (panel) animate(panel, { scale: [0.94, 1], y: [22, 0] }, { type: 'spring', stiffness: 420, damping: 32 });
}

/** Popup close: React removes the real one at once, so a picture of it (no values, not clickable) fades away. */
function playPopupClose(back: HTMLElement, parent: Node | null) {
  const ghost = back.cloneNode(true) as HTMLElement;
  ghost.style.pointerEvents = 'none';
  ghost.style.opacity = '';
  ghost.setAttribute('aria-hidden', 'true');
  ghost.inert = true;
  parent?.appendChild(ghost);
  const panel = ghost.firstElementChild;
  if (panel) animate(panel, { scale: [1, 0.97], y: [0, 10] }, { duration: 0.17, ease: 'easeIn' });
  animate(ghost, { opacity: [1, 0] }, { duration: 0.17, ease: 'easeIn' });
  window.setTimeout(() => ghost.remove(), 190);
}

/** Put the returned ref on a popup's background (the panel is its first child). */
export function usePopupMotion(open = true) {
  const back = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = back.current;
    if (!open || !el || prefersReducedMotion()) return;
    const parent = el.parentNode; // React may already have removed the popup when the clean-up runs
    playPopupOpen(el);
    return () => playPopupClose(el, parent);
  }, [open]);
  return back;
}

/** "No": a short shake, for a wrong PIN. */
export function playShake(panel: Element | null | undefined) {
  if (panel && !prefersReducedMotion()) animate(panel, { x: [0, -9, 8, -6, 4, 0] }, { duration: 0.36, ease: 'easeInOut' });
}
