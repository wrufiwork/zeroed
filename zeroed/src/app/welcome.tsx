import { useState } from 'react';
import { Platform, View } from 'react-native';
import { Redirect, router } from 'expo-router';
import { Check, Smartphone } from 'lucide-react-native';
import { isRemote, signInDemo } from '@/data/api';
import { SocialSignIn } from '@/components/SocialSignIn';
import { useMe } from '@/data/hooks';
import { Screen } from '@/components/Screen';
import { LegalLinks } from '@/components/Legal';
import { useTheme } from '@/theme/ThemeProvider';
import { space } from '@/theme/tokens';
import { Button, Mark, Text } from '@/ui';

// S01. Our own words: the angle from fixes.md, said plainly.
const POINTS = ['Add as many expenses as you like', 'No ads, no timers, no upgrade', 'See exactly how every balance adds up'];

export default function Welcome() {
  const { c } = useTheme();
  const [busy, setBusy] = useState(false);
  if (useMe()) return <Redirect href="/home" />;
  return (
    <Screen right={Platform.OS === 'web' ? (
      <Button label="Android app" size="sm" variant="secondary" icon={<Smartphone size={16} color={c.text} />} onPress={() => router.push('/download')} />
    ) : undefined} footer={
      <View style={{ gap: space[3] }}>
        <Button label="Create an account" variant="primary" size="lg" full onPress={() => router.push('/sign-up')} />
        <Button label="Log in" variant="secondary" size="lg" full onPress={() => router.push('/log-in')} />
        {isRemote ? (
          <>
            <Button label="Continue as a guest" variant="ghost" size="lg" full onPress={() => router.push('/guest')} />
            <SocialSignIn />
          </>
        ) : (
          <Button label="Look around with demo data" variant="ghost" full loading={busy}
            onPress={async () => { setBusy(true); await signInDemo(); router.replace('/home'); }} />
        )}
      </View>
    }>
      <View style={{ gap: space[6], paddingTop: space[9] }}>
        <Mark size={72} />
        <Text variant="display" accessibilityRole="header">Split it.{'\n'}Settle it.{'\n'}Back to zero.</Text>
        <Text tone="muted">Shared costs with friends, flatmates and travel groups. Free to use, with no ads and no paid tier.</Text>
        <View style={{ gap: space[3] }}>
          {POINTS.map((p) => (
            <View key={p} style={{ flexDirection: 'row', gap: space[3], alignItems: 'center' }}>
              <View style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: c.accentSoft, alignItems: 'center', justifyContent: 'center' }}>
                <Check size={16} color={c.accentText} strokeWidth={3} />
              </View>
              <Text variant="label">{p}</Text>
            </View>
          ))}
        </View>
        <LegalLinks />
      </View>
    </Screen>
  );
}
