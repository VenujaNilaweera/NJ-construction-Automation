'use client';
import { useEffect, useRef, useState } from 'react';
import type { HistoryRange } from '@/lib/types';
import { downloadReport } from '@/lib/api/client';
import { Icon } from '@/components/ui/Icon';

/** "Export Excel" that asks which one: the summary (totals and every day) or the detailed file (all the data). */
export function ExportMenu({ source, range, onProblem, block }: { source: string; range: HistoryRange; onProblem: (m?: string) => void; block?: boolean }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    window.addEventListener('pointerdown', away); window.addEventListener('keydown', key);
    return () => { window.removeEventListener('pointerdown', away); window.removeEventListener('keydown', key); };
  }, [open]);
  const get = (detail: boolean) => { setOpen(false); onProblem(); downloadReport(source, range, detail).catch((e: Error) => onProblem(e.message)); };
  return (
    <div className="xm" ref={box} style={block ? { width: '100%' } : undefined}>
      <button type="button" className={`report xm-go${block ? ' block' : ''}`} aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(o => !o)}>
        <Icon name="dl" size={18} />{block ? 'Download Excel' : 'Export Excel'}<Icon name="down" size={16} />
      </button>
      {open && (
        <div className="xm-pop" role="menu">
          <button type="button" role="menuitem" onClick={() => get(false)}><b>Summary</b><span>Totals, then every day (or hour) for each meter, with alarms and commands</span></button>
          <button type="button" role="menuitem" onClick={() => get(true)}><b>Detailed</b><span>Everything above, and each hour, every minute reading and every water reading. A bigger file</span></button>
        </div>
      )}
    </div>
  );
}
