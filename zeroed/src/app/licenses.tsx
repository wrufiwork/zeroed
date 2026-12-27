import { useState } from 'react';
import { View } from 'react-native';
import { FONT_LICENSE, LICENSES } from '@/lib/licenses';
import { LegalLinks } from '@/components/Legal';
import { Panel, Screen } from '@/components/Screen';
import { space } from '@/theme/tokens';
import { ListRow, Text } from '@/ui';

// Every library and font that ships in zeroed, with its licence text (scripts/licenses.mjs).
export default function Licenses() {
  const [open, setOpen] = useState<string | null>(null);
  const rows = [{ name: 'Inter Tight (font)', version: '', license: 'SIL Open Font License 1.1', text: FONT_LICENSE }, ...LICENSES];
  return (
    <Screen back title="Open-source licences">
      <Text variant="sm" tone="muted">zeroed is built with these open-source libraries and the Inter Tight font. The zeroed name and logo were made for zeroed; the icons are from Lucide. Tap a name to read its licence.</Text>
      <Panel>
        {rows.map((r) => (
          <View key={r.name}>
            <ListRow title={r.name} subtitle={`${r.license}${r.version ? ` · ${r.version}` : ''}`} chevron
              onPress={() => setOpen(open === r.name ? null : r.name)} />
            {open === r.name ? (
              <View style={{ paddingHorizontal: space[4], paddingBottom: space[4] }}>
                <Text variant="xs" selectable>{r.text}</Text>
              </View>
            ) : null}
          </View>
        ))}
      </Panel>
      <LegalLinks />
    </Screen>
  );
}
