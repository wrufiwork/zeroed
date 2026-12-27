import { useState } from 'react';
import { View } from 'react-native';
import { Redirect, router } from 'expo-router';
import { signInAsGuest } from '@/data/api';
import { useMe } from '@/data/hooks';
import { CURRENCIES } from '@/lib/money';
import { CurrencySheet } from '@/components/Pickers';
import { Screen } from '@/components/Screen';
import { ConsentNote } from '@/components/Legal';
import { space } from '@/theme/tokens';
import { Button, ListRow, Text, TextField } from '@/ui';

// Use zeroed without an email. A real login kept on this phone; Account > Save your account adds an email later.
export default function Guest() {
  const [name, setName] = useState('');
  const [currency, setCurrency] = useState('PKR');
  const [pick, setPick] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  if (useMe()) return <Redirect href="/home" />;
  const start = async () => {
    setBusy(true); setError('');
    try { await signInAsGuest({ name, currency }); router.replace('/home'); }
    catch (e) { setError((e as Error).message); setBusy(false); }
  };
  return (
    <Screen back title="Continue as a guest" footer={<View style={{ gap: space[2] }}>
      <Button label="Start using zeroed" variant="primary" size="lg" full loading={busy} onPress={start} />
      <ConsentNote action="Start using zeroed" />
    </View>}>
      <View style={{ gap: space[5] }}>
        <Text tone="muted">No email or password. Everything works, and friends can join your groups with an invite link.</Text>
        <TextField label="Your name (optional)" value={name} onChangeText={setName} autoComplete="name" textContentType="name"
          helper="How friends see you in groups. You can change it later." maxLength={60} onSubmitEditing={start} error={error || undefined} />
        <ListRow title="Main currency" subtitle={`${currency} · ${CURRENCIES[currency]?.symbol ?? currency}`} chevron onPress={() => setPick(true)} />
        <Text variant="xs" tone="faint">Your guest account lives on this device. To keep it if you lose or reset your phone, add an email in Account, any time.</Text>
      </View>
      <CurrencySheet visible={pick} value={currency} onClose={() => setPick(false)} onPick={(x) => { setCurrency(x); setPick(false); }} />
    </Screen>
  );
}
