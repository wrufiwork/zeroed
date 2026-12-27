import { useState } from 'react';
import { Platform, View } from 'react-native';
import { router } from 'expo-router';
import { isRemote, signInWithProvider } from '@/data/api';
import { getState } from '@/data/store';
import { space } from '@/theme/tokens';
import { Button, Text } from '@/ui';

// Each provider shows only once it is set up in Supabase (see .env.example).
// $0 plan: Google is free to set up; Apple needs the paid Apple Developer
// account, so it stays off until then. If the iOS App Store app ever ships
// with Google sign-in, Apple sign-in must be turned on too (Apple's rule).
const GOOGLE = process.env.EXPO_PUBLIC_GOOGLE_SIGNIN === 'on';
const APPLE = process.env.EXPO_PUBLIC_APPLE_SIGNIN === 'on';

/** Google and Apple sign-in, online version only, each when switched on. */
export function SocialSignIn() {
  const [busy, setBusy] = useState<'google' | 'apple' | null>(null);
  const [error, setError] = useState('');
  if (!isRemote || (!GOOGLE && !APPLE)) return null;
  const go = async (p: 'google' | 'apple') => {
    setBusy(p); setError('');
    try {
      await signInWithProvider(p);
      if (getState().me) router.replace('/home');
    } catch (e) { setError((e as Error).message); } finally { setBusy(null); }
  };
  return (
    <View style={{ gap: space[2] }}>
      {APPLE && (Platform.OS === 'ios' || Platform.OS === 'web') && <Button label="Continue with Apple" variant="ink" full loading={busy === 'apple'} onPress={() => go('apple')} />}
      {GOOGLE && <Button label="Continue with Google" variant="secondary" full loading={busy === 'google'} onPress={() => go('google')} />}
      {error ? <Text variant="sm" tone="danger">{error}</Text> : null}
    </View>
  );
}
