import { useState } from 'react';
import { router } from 'expo-router';
import { Search } from 'lucide-react-native';
import { useTheme } from '@/theme/ThemeProvider';
import { addFriend } from '@/data/api';
import { readContact } from '@/lib/contact';
import { Screen } from '@/components/Screen';
import { Button, ListRow, TextField } from '@/ui';

// S14. Name is enough; an email lets them claim their place when they sign up, a phone helps tell people apart.
export default function AddFriend() {
  const { c } = useTheme();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setError(''); setBusy(true);
    try { const id = await addFriend({ name, ...readContact(email) }); router.replace(`/friends/${id}`); } catch (e) { setError((e as Error).message); setBusy(false); }
  };
  return (
    <Screen back="close" title="Add a friend" footer={<Button label="Add friend" variant="primary" size="lg" full loading={busy} onPress={save} />}>
      <ListRow title="Already on zeroed?" subtitle="Find them by email or @username and send a friend request" chevron
        leading={<Search size={22} color={c.text} />} onPress={() => router.replace('/friends/find')} />
      <TextField label="Name" value={name} onChangeText={setName} autoFocus maxLength={80} />
      <TextField label="Email or phone (optional)" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none"
        helper="Someone without an account is added at once, to split with. If the email belongs to someone on zeroed, they get a friend request instead." error={error || undefined} onSubmitEditing={save} />
    </Screen>
  );
}
