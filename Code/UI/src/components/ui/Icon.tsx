import {
  ArrowLeft, Bell, Calendar, CalendarCheck, Car, Check, ChevronDown, ChevronLeft, ChevronRight, ChevronUp, ChartColumn, ChartLine, Clock,
  Database, Download, Droplet, FileText, Gauge, History as HistoryIcon, Lightbulb, Minus, Moon, Plug, Plus, Repeat, Server, Square, Sun, Thermometer,
  TriangleAlert, Waves, Wind, Wrench, X, Zap, Settings2, type LucideProps,
} from 'lucide-react';
const map = {
  back: ArrowLeft, bell: Bell, cal: Calendar, calcheck: CalendarCheck, car: Car, check: Check, down: ChevronDown, left: ChevronLeft, right: ChevronRight, up: ChevronUp,
  bars: ChartColumn, trend: ChartLine, clock: Clock, tank: Database, dl: Download, drop: Droplet, file: FileText, gauge: Gauge, hist: HistoryIcon, bulb: Lightbulb,
  min: Minus, moon: Moon, plug: Plug, plus: Plus, repeat: Repeat, server: Server, max: Square, sun: Sun, temp: Thermometer, alarm: TriangleAlert, sump: Waves,
  wind: Wind, wrench: Wrench, x: X, zap: Zap, pump: Settings2, valve: Settings2,
} as const;
export type IconName = keyof typeof map;
export function Icon({ name, size = 20, ...p }: { name: IconName; size?: number } & LucideProps) {
  const C = map[name]; return <C size={size} strokeWidth={2} aria-hidden {...p} />;
}
