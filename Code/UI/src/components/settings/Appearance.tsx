'use client';
import { Icon } from '@/components/ui/Icon';
import { Segmented, Toggle } from '@/components/ui/primitives';
import { useTheme } from '@/components/shell/ThemeProvider';
import { useMuted } from '@/lib/sound';
import { drawing, useEquipmentStyle, type EquipmentStyle } from '@/lib/equipmentStyle';
import { Group, Row } from './parts';

const OPTIONS: { id: EquipmentStyle; title: string; text: string }[] = [
  { id: 'classic', title: 'Classic WinCC', text: 'Steel pipes and 3D equipment, like a control-room screen.' },
  { id: 'cartoon', title: 'Cartoon', text: 'The earlier coloured drawings.' },
];
const SAMPLES = ['water-pump', 'garden-valve', 'overhead-tank'];
const THEMES = ['Dark', 'Light'] as const;

/** Settings > Appearance. Everything here is kept on this PC and applies at once. */
export function Appearance() {
  const [style, setStyle] = useEquipmentStyle();
  const { theme, toggle } = useTheme();
  const [muted, setMuted] = useMuted();
  return (
    <div className="set-cols">
      <Group title="Equipment style">
        <div className="style-note">How the pump, valves, tanks and meter are drawn on the Water and Alarms screens.</div>
        <div role="radiogroup" aria-label="Equipment style" className="style-grid">
          {OPTIONS.map(o => (
            <button key={o.id} type="button" role="radio" aria-checked={style === o.id} className="style-card" onClick={() => setStyle(o.id)}>
              <span className="style-head"><b>{o.title}</b><span className="style-tick"><Icon name="check" size={15} strokeWidth={3} /></span></span>
              <span className="style-pics">{SAMPLES.map(s => <img key={s} src={drawing(`/equipment/${s}.svg`, o.id)} alt="" />)}</span>
              <span className="style-text">{o.text}</span>
            </button>
          ))}
        </div>
      </Group>
      <Group title="Display">
        <Row title="Theme" hint="Dark or light colours. The button in the title bar does the same."><Segmented items={THEMES} value={theme === 'dark' ? 'Dark' : 'Light'} onChange={v => { if ((v === 'Dark') !== (theme === 'dark')) toggle(); }} /></Row>
        <Row title="Alarm and reminder sound" hint="Off silences the alarm and the reminder chime on this PC."><Toggle checked={!muted} onChange={on => setMuted(!on)} label="Alarm and reminder sound" /></Row>
      </Group>
    </div>
  );
}
