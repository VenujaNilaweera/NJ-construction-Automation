import { SIMULATION } from '@/lib/config';
import { Screen } from '@/components/shell/Screen';
import { LightsView } from '@/components/lights/LightsView';
import { lightGroups } from '@/lib/mock';

export default function LightsPage() {
  return (
    <Screen page="Lights & Shades" title="Lights & Shades" subtitle={SIMULATION ? 'Equipment and functions to be confirmed with the existing system' : 'Lighting and shade systems'} icon="bulb" tone="light">
      <LightsView groups={lightGroups} />
    </Screen>
  );
}
