import { useState } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { FileSpreadsheet, UserPlus } from 'lucide-react-native';
import { createGroup } from '@/data/api';
import { readContact } from '@/lib/contact';
import { useMe, usePeople } from '@/data/hooks';
import type { GroupType } from '@/data/types';
import { CurrencySheet } from '@/components/Pickers';
import { Screen } from '@/components/Screen';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, space } from '@/theme/tokens';
import { Button, Chip, ListRow, Segmented, Text, TextField } from '@/ui';

type Person = { key: string; name: string; email?: string; phone?: string; invited?: boolean };

// S07. Add people from your contacts list, or by name and (optionally) email.
export default function NewGroup() {
  const { c } = useTheme();
  const me = useMe();
  const known = usePeople();
  const [name, setName] = useState('');
  const [type, setType] = useState<GroupType>('home');
  const [currency, setCurrency] = useState(me?.defaultCurrency ?? 'PKR');
  const [people, setPeople] = useState<Person[]>([]);
  const [newName, setNewName] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [pickCurrency, setPickCurrency] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const addNew = () => {
    if (!newName.trim()) { setError('Type a name to add someone'); return; }
    let contact;
    try { contact = readContact(newEmail); } catch (e) { setError((e as Error).message); return; }
    setPeople((p) => [...p, { key: `${newName}-${p.length}`, name: newName.trim(), ...contact, invited: true }]);
    setNewName(''); setNewEmail(''); setError('');
  };
  const save = async () => {
    setBusy(true); setError('');
    try {
      const id = await createGroup({ name, type, currency, people: people.map((p) => ({ name: p.name, email: p.email, phone: p.phone })) });
      router.replace(`/groups/${id}`);
    } catch (e) { setError((e as Error).message); setBusy(false); }
  };
  const suggestions = known.filter(({ person }) => !people.some((p) => p.email && p.email === person.email)).slice(0, 6);

  return (
    <Screen back="close" title="New group" footer={<Button label="Create group" variant="primary" size="lg" full loading={busy} onPress={save} />}>
      <ListRow title="Moving from Splitwise?" subtitle="Import a group with all its expenses" leading={<FileSpreadsheet size={22} color={c.text} />} chevron
        onPress={() => router.push('/import')} />
      <TextField label="Group name" value={name} onChangeText={setName} placeholder="Flat 4B, Skardu trip..." autoFocus maxLength={80}
        error={error && !name.trim() ? error : undefined} />
      <View style={{ gap: space[2] }}>
        <Text variant="label" tone="muted">Type</Text>
        <Segmented value={type} onChange={setType} options={[
          { value: 'home', label: 'Home' }, { value: 'trip', label: 'Trip' }, { value: 'couple', label: 'Couple' }, { value: 'other', label: 'Other' }]} />
      </View>
      <ListRow title="Currency" subtitle={currency} chevron onPress={() => setPickCurrency(true)} />

      <View style={{ gap: space[3] }}>
        <Text variant="label" tone="muted">{`People (${people.length + 1})`}</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space[2] }}>
          <Chip name={`${me?.name ?? 'You'} (you)`} />
          {people.map((p) => <Chip key={p.key} name={p.name} invited={p.invited} onRemove={() => setPeople((x) => x.filter((y) => y.key !== p.key))} />)}
        </View>
        {suggestions.length > 0 && (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space[2] }}>
            {suggestions.map(({ person }) => (
              <Button key={person.id} label={`+ ${person.name.split(' ')[0]}`} size="sm" variant="secondary"
                onPress={() => setPeople((p) => [...p, { key: person.id, name: person.name, email: person.email, invited: person.status === 'invited' }])} />
            ))}
          </View>
        )}
        <View style={{ gap: space[3], padding: space[4], borderRadius: radius.lg, backgroundColor: c.surface }}>
          <TextField label="Name" value={newName} onChangeText={setNewName} placeholder="Who else is in?" returnKeyType="next" maxLength={80}
            error={error && name.trim() ? error : undefined} />
          <TextField label="Email or phone (optional)" value={newEmail} onChangeText={setNewEmail} keyboardType="email-address" autoCapitalize="none"
            helper="With neither, they still get a spot. Share the invite link so they can claim it." onSubmitEditing={addNew} />
          <Button label="Add person" variant="ink" icon={<UserPlus size={18} color={c.onInk} />} onPress={addNew} />
        </View>
      </View>
      <CurrencySheet visible={pickCurrency} value={currency} onClose={() => setPickCurrency(false)} onPick={(x) => { setCurrency(x); setPickCurrency(false); }} />
    </Screen>
  );
}
