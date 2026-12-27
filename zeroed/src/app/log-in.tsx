import { useState } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { isRemote, signIn } from '@/data/api';
import { SocialSignIn } from '@/components/SocialSignIn';
import { Screen } from '@/components/Screen';
import { space } from '@/theme/tokens';
import { Button, TextField } from '@/ui';

// S03
export default function LogIn() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    setBusy(true); setError('');
    try { await signIn(email, password); router.replace('/home'); } catch (e) { setError((e as Error).message); setBusy(false); }
  };
  return (
    <Screen back title="Log in" footer={<Button label="Log in" variant="primary" size="lg" full loading={busy} onPress={submit} />}>
      <View style={{ gap: space[5] }}>
        <SocialSignIn />
        <TextField label="Email" value={email} onChangeText={setEmail} autoComplete="email" keyboardType="email-address" autoCapitalize="none"
          textContentType="emailAddress" autoFocus error={!isRemote && error ? error : undefined} onSubmitEditing={submit} />
        {isRemote && <TextField label="Password" value={password} onChangeText={setPassword} secureTextEntry autoComplete="current-password"
          textContentType="password" error={error || undefined} onSubmitEditing={submit} />}
        {/* Shown once auth emails are switched on (Gmail SMTP in Supabase). */}
        {(!isRemote || process.env.EXPO_PUBLIC_AUTH_EMAILS === 'on') && (
          <Button label="Forgot your password?" variant="ghost" size="sm" onPress={() => router.push('/reset')} />
        )}
      </View>
    </Screen>
  );
}
