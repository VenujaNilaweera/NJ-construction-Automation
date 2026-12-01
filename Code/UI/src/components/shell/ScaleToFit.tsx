'use client';
import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';

/**
 * Content artboard, in design pixels. The full design is 1920×1080; the 40 px title bar is NOT part of
 * the scaled stage (it is drawn at real, OS-standard size above it), so the content area is 1920×1040.
 */
export const STAGE_W = 1920;
export const STAGE_H = 1040;

type Fit = { scale: number; w: number; h: number };

/**
 * Scales the content so the 1920×1040 design fits the space this component is given, then stretches
 * the stage along the extra dimension so it always fills that space (no empty bars):
 *  - wider than the design  -> height stays 1040 design px, width grows beyond 1920
 *  - taller than the design -> width stays 1920 design px, height grows beyond 1040
 * The flex layouts absorb the extra space, so the design keeps its sizes and proportions.
 */
export function ScaleToFit({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [fit, setFit] = useState<Fit | null>(null);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => {
      const vw = el.clientWidth, vh = el.clientHeight;
      if (!vw || !vh) return;
      const scale = Math.min(vw / STAGE_W, vh / STAGE_H);
      setFit({ scale, w: vw / scale, h: vh / scale });
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  return (
    <div className="stage-viewport" ref={ref}>
      <div
        className="stage"
        style={{
          width: fit?.w ?? STAGE_W,
          height: fit?.h ?? STAGE_H,
          transform: `scale(${fit?.scale ?? 1})`,
          // Hidden until the first measurement so the unscaled layout never flashes.
          visibility: fit ? 'visible' : 'hidden',
        }}
      >
        {children}
      </div>
    </div>
  );
}
