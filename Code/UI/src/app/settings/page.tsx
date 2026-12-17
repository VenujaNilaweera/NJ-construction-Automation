import { Screen } from '@/components/shell/Screen';
import { SettingsView } from '@/components/settings/SettingsView';

export default function SettingsPage() {
  return (
    <Screen page="Settings" title="Settings" subtitle="Connection, appearance, security and users" icon="settings" tone="settings" plain>
      <SettingsView />
    </Screen>
  );
}
