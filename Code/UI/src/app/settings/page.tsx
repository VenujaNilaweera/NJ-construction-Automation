import { Screen } from '@/components/shell/Screen';
import { Card } from '@/components/ui/primitives';

/** Settings: placeholder page. Sections (network, alarm limits, users, units…) will be added here. */
export default function SettingsPage() {
  return (
    <Screen page="Settings" title="Settings" subtitle="Application and system settings" icon="settings" tone="settings">
      <Card title="SETTINGS">
        <div className="as" style={{ margin: 0, fontSize: 16 }}>Settings will be added here. Nothing to change yet.</div>
      </Card>
    </Screen>
  );
}
