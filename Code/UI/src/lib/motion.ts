// Shared animation settings (Motion library: https://motion.dev). Keep UI motion short and calm:
// this is an operator HMI. Never animate equipment state here; equipment visuals follow confirmed feedback only.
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

/** Dialog open: backdrop fades, panel scales up slightly. */
export function playDialogOpen(scrim: HTMLElement, panel: HTMLElement) {
  if (prefersReducedMotion()) return;
  animate(scrim, { opacity: [0, 1] }, { duration: 0.2 });
  animate(panel, { opacity: [0, 1], scale: [0.96, 1], y: [10, 0] }, { duration: 0.28, ease: EASE_OUT });
}
