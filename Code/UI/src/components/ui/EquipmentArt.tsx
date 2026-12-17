'use client';
import { useEffect, useRef, useState } from 'react';
import { drawing, useEquipmentStyle } from '@/lib/equipmentStyle';

/**
 * Equipment drawing inlined from /public/equipment/*.svg so its tagged parts can be driven
 * (data-part="rotor" | "status" | "handle" | "gate" | "water" | "surface" | "total" ...).
 * `apply` receives the live <svg> and is re-run whenever `applyKey` changes.
 * RULE: drive parts from CONFIRMED feedback only, never from a command.
 * Inlining needs fetch of the file (works for the dev server, the static export and the app:// protocol).
 */
const cache = new Map<string, Promise<string>>();
const load = (src: string) => {
  let p = cache.get(src);
  if (!p) { p = fetch(src).then(r => { if (!r.ok) throw new Error(src); return r.text(); }); cache.set(src, p); }
  return p;
};
let seq = 0;

export function EquipmentArt({ src: base, label, apply, applyKey }: { src: string; label: string; apply?: (svg: SVGSVGElement) => void; applyKey: string }) {
  const [style] = useEquipmentStyle();
  const src = drawing(base, style); // the drawing set chosen in Settings > Appearance
  const host = useRef<HTMLDivElement>(null); const [svg, setSvg] = useState<SVGSVGElement | null>(null);
  useEffect(() => {
    let live = true; const ns = `eq${++seq}-`;
    load(src).then(text => {
      if (!live || !host.current) return;
      // Several drawings share gradient ids ("blue", "silver"): give each instance its own so they never clash.
      const unique = text.replace(/id="([^"]+)"/g, `id="${ns}$1"`).replace(/url\(#([^)]+)\)/g, `url(#${ns}$1)`).replace(/href="#([^"]+)"/g, `href="#${ns}$1"`);
      host.current.innerHTML = unique;
      const el = host.current.querySelector('svg');
      if (!el) return;
      el.removeAttribute('width'); el.removeAttribute('height');
      el.setAttribute('role', 'img'); el.setAttribute('aria-label', label); el.style.width = '100%'; el.style.height = '100%'; el.style.display = 'block';
      el.dataset.fresh = '1'; // no transitions until the first state has been applied
      setSvg(el);
    }).catch(() => {});
    return () => { live = false; };
  }, [src, label]);
  useEffect(() => {
    if (!svg) return;
    apply?.(svg);
    if (svg.dataset.fresh) window.setTimeout(() => { delete svg.dataset.fresh; }, 120);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [svg, applyKey]);
  // The plain image shows until the inline drawing is ready, so nothing flashes in late.
  return (
    <>
      {!svg && <img src={src} alt={label} style={{ width: '100%', height: '100%', objectFit: 'contain' }} />}
      <div ref={host} style={{ width: '100%', height: '100%', display: svg ? 'block' : 'none' }} />
    </>
  );
}
