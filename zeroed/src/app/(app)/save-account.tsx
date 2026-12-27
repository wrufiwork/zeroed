import { useState } from 'react';
import { View } from 'react-native';
import { Redirect, router } from 'expo-router';
import { saveAccount } from '@/data/api';
import { useIsGuest } from '@/data/hooks';
import { Screen } from '@/components/Screen';
import { space } from '@/theme/tokens';
import { Button, Text, TextField } from '@/ui';

// A guest adds an email and password. Same account, nothing moves or gets lost.
export default function SaveAccount() {
  const guest = useIsGuest();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  if (!guest) return <Redirect href="/account" />;
  const submit = async () => {
    setBusy(true); setError('');
    try {
      const r = await saveAccount(email, password);
      if (r === 'confirm-email') { setError('Check your email for a link to confirm it, then try again.'); setBusy(false); return; }
      if (router.canGoBack()) router.back(); else router.replace('/account');
    } catch (e) { setError((e as Error).message); setBusy(false); }
  };
  return (
    <Screen back title="Save your account" footer={<Button label="Save account" variant="primary" size="lg" full loading={busy} onPress={submit} />}>
      <View style={{ gap: space[5] }}>
        <Text tone="muted">Add an email and password to log in on other phones and computers. Your groups, expenses and balances stay exactly as they are.</Text>
        <TextField label="Email" value={email} onChangeText={setEmail} autoComplete="email" keyboardType="email-address" autoCapitalize="none"
          textContentType="emailAddress" returnKeyType="next" />
        <TextField label="Password (8 or more characters)" value={password} onChangeText={setPassword} secureTextEntry autoComplete="new-password"
          textContentType="newPassword" error={error || undefined} onSubmitEditing={submit} />
      </View>
    </Screen>
  );
}
