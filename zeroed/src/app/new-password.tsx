import { useEffect, useState } from 'react';
import { Platform } from 'react-native';
import * as Linking from 'expo-linking';
import { router } from 'expo-router';
import { handleAuthUrl, setNewPassword } from '@/data/api';
import { Screen } from '@/components/Screen';
import { Button, Text, TextField } from '@/ui';

// Opened from the password reset email.
export default function NewPassword() {
  const linked = Linking.useLinkingURL();
  const [password, setPassword] = useState('');
  const [again, setAgain] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const url = Platform.OS === 'web' ? globalThis.location?.href : linked;
    if (url && url.includes('code=')) handleAuthUrl(url).catch((e) => setError((e as Error).message));
  }, [linked]);
  const save = async () => {
    setError('');
    if (password !== again) { setError('The two passwords are not the same'); return; }
    setBusy(true);
    try { await setNewPassword(password); router.replace('/home'); } catch (e) { setError((e as Error).message); setBusy(false); }
  };
  return (
    <Screen title="Set a new password" footer={<Button label="Save password" variant="primary" size="lg" full loading={busy} onPress={save} />}>
      <Text tone="muted">Choose a password of 8 or more characters.</Text>
      <TextField label="New password" value={password} onChangeText={setPassword} secureTextEntry autoComplete="new-password" textContentType="newPassword" autoFocus />
      <TextField label="Type it again" value={again} onChangeText={setAgain} secureTextEntry autoComplete="new-password" error={error || undefined} onSubmitEditing={save} />
    </Screen>
  );
}
