import { Screen } from '@/components/shell/Screen';
import { LightsView } from '@/components/lights/LightsView';

export default function LightsPage() {
  return (
    <Screen page="Lights & Shades" title="Lights & Shades" subtitle="Lighting and shade systems" icon="bulb" tone="light">
      <LightsView />
    </Screen>
  );
}
