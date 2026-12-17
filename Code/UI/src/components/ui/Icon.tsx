import {
  ArrowLeft, Bell, Lock, User, Eye, EyeOff, Calendar, CalendarCheck, Car, Check, ChevronDown, ChevronLeft, ChevronRight, ChevronUp, ChartColumn, ChartLine, Clock,
  Database, Download, Droplet, FileText, Gauge, History as HistoryIcon, Info, Lightbulb, Minus, Moon, Plug, Plus, Repeat, Server, Square, Sun, Thermometer,
  TriangleAlert, Volume2, VolumeX, Waves, Wind, Wrench, X, Zap, Settings, Settings2, Blinds, type LucideProps,
} from 'lucide-react';
const map = {
  back: ArrowLeft, bell: Bell, lock: Lock, user: User, eye: Eye, eyeoff: EyeOff, cal: Calendar, calcheck: CalendarCheck, car: Car, check: Check, down: ChevronDown, left: ChevronLeft, right: ChevronRight, up: ChevronUp,
  bars: ChartColumn, trend: ChartLine, clock: Clock, tank: Database, dl: Download, drop: Droplet, file: FileText, gauge: Gauge, hist: HistoryIcon, info: Info, bulb: Lightbulb,
  min: Minus, moon: Moon, plug: Plug, plus: Plus, repeat: Repeat, server: Server, max: Square, sun: Sun, temp: Thermometer, alarm: TriangleAlert, sump: Waves,
  wind: Wind, blinds: Blinds, wrench: Wrench, x: X, zap: Zap, settings: Settings, sound: Volume2, mute: VolumeX, pump: Settings2, valve: Settings2,
} as const;
export type IconName = keyof typeof map;
export function Icon({ name, size = 20, ...p }: { name: IconName; size?: number } & LucideProps) {
  const C = map[name]; return <C size={size} strokeWidth={2} aria-hidden {...p} />;
}
