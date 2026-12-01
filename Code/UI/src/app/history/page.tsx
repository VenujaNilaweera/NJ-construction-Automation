'use client';
import { useState } from 'react';
import { Screen } from '@/components/shell/Screen';
import { HistoryTabs, SourceList, TrendPanel } from '@/components/history/HistoryParts';
import { historySources } from '@/lib/mock';

export default function HistoryPage() {
  const [sel, setSel] = useState('ceb'); const src = historySources.find(s => s.id === sel)!;
  return (
    <Screen page="History" title="History" subtitle="Trends and readings for every meter and sensor" icon="hist" tone="hist">
      <HistoryTabs active="/history/" />
      <div style={{ display: 'grid', gridTemplateColumns: '440px 1fr', gap: 20, flex: 1, minHeight: 0 }}>
        <SourceList sources={historySources} selected={sel} onSelect={setSel} /><TrendPanel title={src.name} />
      </div>
    </Screen>
  );
}
