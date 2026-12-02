'use client';
import { useState } from 'react';
import { Screen } from '@/components/shell/Screen';
import { HistoryTabs, SourceList, TrendPanel } from '@/components/history/HistoryParts';
import { getTrend, historySources } from '@/lib/mockHistory';

export default function HistoryPage() {
  const [sel, setSel] = useState('ceb'); const src = historySources.find(s => s.id === sel)!;
  return (
    <Screen page="History" title="History" subtitle="Charts for each device, and how much electricity the building uses" icon="hist" tone="hist">
      <HistoryTabs active="/history/" />
      <div style={{ display: 'grid', gridTemplateColumns: '440px 1fr', gap: 20, flex: 1, minHeight: 0 }}>
        <SourceList sources={historySources} selected={sel} onSelect={setSel} />
        {/* key: switching device resets to that device's first metric */}
        <TrendPanel key={src.id} source={src} load={(m, r) => getTrend(src.id, m, r)} />
      </div>
    </Screen>
  );
}
