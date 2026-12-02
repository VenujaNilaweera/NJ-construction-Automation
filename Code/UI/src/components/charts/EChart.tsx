'use client';
import { useEffect, useRef } from 'react';
import * as echarts from 'echarts/core';
import { BarChart, LineChart, PieChart } from 'echarts/charts';
import { GridComponent, TooltipComponent, MarkLineComponent, LegendComponent } from 'echarts/components';
import { CanvasRenderer } from 'echarts/renderers';
import type { EChartsOption } from 'echarts';
import { useTheme } from '@/components/shell/ThemeProvider';
echarts.use([BarChart, LineChart, PieChart, GridComponent, TooltipComponent, MarkLineComponent, LegendComponent, CanvasRenderer]);

export interface Palette { txt: string; mut: string; line: string; cell: string; lift: string; gen: string; car: string; now: string }
/** Reads the active theme's CSS variables so charts always match the UI. */
export function readPalette(): Palette {
  const s = getComputedStyle(document.documentElement); const g = (n: string) => s.getPropertyValue(n).trim();
  return { txt: g('--txt'), mut: g('--mut'), line: g('--line'), cell: g('--cell'), lift: g('--c-lift'), gen: g('--c-gen'), car: g('--c-ac'), now: g('--now') };
}
/** Thin wrapper: builds options from the palette, resizes with its container, re-themes on toggle. */
/** `depKey`: change it to rebuild the chart when the data behind `build` changes (the theme already does). */
export function EChart({ build, label, depKey }: { build: (p: Palette) => EChartsOption; label: string; depKey?: string }) {
  const ref = useRef<HTMLDivElement>(null); const { theme } = useTheme();
  useEffect(() => {
    if (!ref.current) return;
    const chart = echarts.init(ref.current, undefined, { renderer: 'canvas' });
    chart.setOption(build(readPalette()));
    const ro = new ResizeObserver(() => chart.resize()); ro.observe(ref.current);
    return () => { ro.disconnect(); chart.dispose(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [theme, depKey]);
  return <div ref={ref} role="img" aria-label={label} style={{ width: '100%', height: '100%' }} />;
}
