'use client';
import { useLayoutEffect, useRef, type ReactNode } from 'react';
import { playEntrance } from '@/lib/motion';

/** Plays the staggered entrance animation for the screen it wraps, once per page mount. */
export function PageEntrance({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => (ref.current ? playEntrance(ref.current) : undefined), []);
  return <div ref={ref} style={{ display: 'contents' }}>{children}</div>;
}
