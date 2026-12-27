import { useEffect, useState } from 'react';
import { ActivityIndicator, Platform, View } from 'react-native';
import * as Linking from 'expo-linking';
import { router } from 'expo-router';
import { Check, Clock3 } from 'lucide-react-native';
import { handleAuthUrl } from '@/data/api';
import { Screen } from '@/components/Screen';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, space } from '@/theme/tokens';
import { Button, Mark, Text } from '@/ui';

type Result = 'working' | 'signed-in' | 'confirmed' | 'expired' | 'failed';

// Where the email confirmation link and Google sign-in come back to.
// From an email link (?from=email) it always shows a clear "you're in" screen
// with a check mark, whether this browser can finish signing in or not.
export default function AuthCallback() {
  const linked = Linking.useLinkingURL();
  const [result, setResult] = useState<Result>('working');
  const [error, setError] = useState('');
  const url = Platform.OS === 'web' ? globalThis.location?.href : linked;
  const fromEmail = !!url && new URL(url).searchParams.get('from') === 'email';

  useEffect(() => {
    if (!url) return;
    handleAuthUrl(url)
      .then((r) => {
        if (r === 'signed-in' && !fromEmail) router.replace('/home'); // Google: straight in
        else setResult(r);
      })
      .catch((e) => {
        const m = (e as Error).message;
        if (/expired|invalid|already/i.test(m)) setResult('expired'); else { setError(m); setResult('failed'); }
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [url]);

  if (result === 'working') {
    return (
      <Screen>
        <View style={{ alignItems: 'center', gap: space[3], paddingTop: space[10] }}>
          <ActivityIndicator />
          <Text tone="muted">{fromEmail ? 'Confirming your email' : 'Signing you in'}</Text>
        </View>
      </Screen>
    );
  }
  if (result === 'signed-in' || result === 'confirmed') {
    return (
      <Done
        title="Your account is active"
        body={result === 'signed-in'
          ? 'Your email is confirmed and you are signed in. Welcome to zeroed.'
          : 'Your email is confirmed. Go back to the zeroed app and log in with your email and password.'}
        action={result === 'signed-in'
          ? { label: 'Open zeroed', onPress: () => router.replace('/home') }
          : { label: 'Log in here instead', onPress: () => router.replace('/log-in') }} />
    );
  }
  if (result === 'expired') {
    return (
      <Done waiting title="This link was already used or has expired"
        body="If you already confirmed your email, you are all set: just log in. If not, create your account again with the same email and we will send a fresh link."
        action={{ label: 'Log in', onPress: () => router.replace('/log-in') }} />
    );
  }
  return (
    <Done waiting title="That link did not work" body={`${error} Try logging in again.`}
      action={{ label: 'Log in', onPress: () => router.replace('/log-in') }} />
  );
}

/** A full screen result: big round icon, a headline, one line, one button. */
function Done({ title, body, action, waiting }: { title: string; body: string; action: { label: string; onPress: () => void }; waiting?: boolean }) {
  const { c } = useTheme();
  const Icon = waiting ? Clock3 : Check;
  return (
    <Screen>
      <View style={{ alignItems: 'center', gap: space[5], paddingTop: space[10], paddingHorizontal: space[2] }}>
        <View accessibilityRole="image" accessibilityLabel={waiting ? 'Notice' : 'Success'}
          style={{ width: 112, height: 112, borderRadius: radius.pill, backgroundColor: waiting ? c.surface2 : c.owedSoft, alignItems: 'center', justifyContent: 'center' }}>
          <View style={{ width: 76, height: 76, borderRadius: radius.pill, backgroundColor: waiting ? c.textMuted : c.owed, alignItems: 'center', justifyContent: 'center' }}>
            <Icon size={44} color="#FFFFFF" strokeWidth={3} />
          </View>
        </View>
        <View style={{ alignItems: 'center', gap: space[2] }}>
          <Text variant="xl" align="center" accessibilityRole="header">{title}</Text>
          <Text tone="muted" align="center">{body}</Text>
        </View>
        <View style={{ width: '100%', maxWidth: 360 }}>
          <Button label={action.label} variant="primary" size="lg" full onPress={action.onPress} />
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[2], paddingTop: space[6] }}>
          <Mark size={20} />
          <Text variant="sm" tone="faint">zeroed</Text>
        </View>
      </View>
    </Screen>
  );
}
