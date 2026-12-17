'use client';
import { useEffect, useState } from 'react';
import { Screen } from '@/components/shell/Screen';
import { HistoryTabs, SourceList, TrendPanel } from '@/components/history/HistoryParts';
import { historySources } from '@/lib/historySources';
import { historyApi, paths } from '@/lib/api/client';
import { usePoll } from '@/lib/api/usePoll';

const KIND: Record<string, string> = { ceb: 'ceb', solar: 'solar', gen: 'generator', acs: 'ac', car: 'car' };

export default function HistoryPage() {
  const [sel, setSel] = useState('ceb');
  // "/history/#wmeter" (the Report button on the Water screen) opens that device.
  useEffect(() => {
    const id = window.location.hash.slice(1);
    if (historySources.some(s => s.id === id)) setSel(id);
  }, []);
  const today = usePoll(paths.periods).data?.[0];
  const water = usePoll(paths.water).data?.meter.todayL;
  // The figure beside each device is today's recorded total.
  const sources = historySources.map(s => {
    const kwh = s.id === 'total' ? today?.total : today?.rows.find(r => r.kind === KIND[s.id])?.kwh;
    const latest = s.id === 'wmeter' ? (water && water !== '—' ? `${water} L` : '—') : kwh && kwh !== '—' ? `${kwh} kWh` : '—';
    return { ...s, latest };
  });
  const src = sources.find(s => s.id === sel)!;
  return (
    <Screen page="History" title="History" subtitle="Charts for each device, and how much electricity the building uses" icon="hist" tone="hist" plain>
      <HistoryTabs active="/history/" />
      <div style={{ display: 'grid', gridTemplateColumns: '440px 1fr', gap: 20, flex: 1, minHeight: 0 }}>
        <SourceList sources={sources} selected={sel} onSelect={setSel} />
        {/* key: switching device resets to that device's first metric */}
        <TrendPanel key={src.id} source={src} load={(m, r) => historyApi.trend(src.id, m.id, r)} />
      </div>
    </Screen>
  );
}
