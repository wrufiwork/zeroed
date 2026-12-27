import { useMemo, useState } from 'react';
import { FlatList, ScrollView, View } from 'react-native';
import { Check } from 'lucide-react-native';
import { CATEGORIES, tintOf } from '@/data/categories';
import { CURRENCIES } from '@/lib/money';
import { useTheme } from '@/theme/ThemeProvider';
import { space } from '@/theme/tokens';
import { CategoryTile, ListRow, Sheet, Text, TextField } from '@/ui';

export function CurrencySheet({ visible, value, onPick, onClose }: { visible: boolean; value: string; onPick: (c: string) => void; onClose: () => void }) {
  const { c } = useTheme();
  const [q, setQ] = useState('');
  const list = useMemo(() => {
    const t = q.trim().toLowerCase();
    return Object.values(CURRENCIES).filter((x) => !t || `${x.code} ${x.name ?? ''} ${x.symbol}`.toLowerCase().includes(t));
  }, [q]);
  return (
    <Sheet visible={visible} title="Currency" onClose={onClose}>
      <TextField label={`Search ${Object.keys(CURRENCIES).length} currencies`} value={q} onChangeText={setQ} autoCapitalize="none" placeholder="Name or code, like riyal or SAR" />
      {/* 155 currencies: only the rows on screen are drawn. */}
      <FlatList style={{ maxHeight: 360 }} data={list} keyExtractor={(x) => x.code} keyboardShouldPersistTaps="handled"
        initialNumToRender={12} windowSize={5}
        renderItem={({ item: x }) => (
          <ListRow title={`${x.code}  ${x.symbol}`} subtitle={x.name} onPress={() => onPick(x.code)}
            trailing={x.code === value ? <Check size={20} color={c.accentText} /> : undefined} />
        )}
        ListEmptyComponent={<Text tone="muted" style={{ padding: space[4] }}>No currency matches that.</Text>} />
    </Sheet>
  );
}

export function CategorySheet({ visible, value, onPick, onClose }: { visible: boolean; value: number; onPick: (id: number) => void; onClose: () => void }) {
  const { scheme } = useTheme();
  return (
    <Sheet visible={visible} title="Category" onClose={onClose}>
      <ScrollView style={{ maxHeight: 420 }}>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space[2] }}>
          {CATEGORIES.map((x) => <CategoryTile key={x.id} icon={x.icon} name={x.name} selected={x.id === value} tint={tintOf(x.id, scheme === 'dark')} onPress={() => onPick(x.id)} />)}
        </View>
      </ScrollView>
    </Sheet>
  );
}
