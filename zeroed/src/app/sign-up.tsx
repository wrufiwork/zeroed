import { useState } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { isRemote, signUp } from '@/data/api';
import { SocialSignIn } from '@/components/SocialSignIn';
import { ConsentNote } from '@/components/Legal';
import { MailCheck } from 'lucide-react-native';
import { useTheme } from '@/theme/ThemeProvider';
import { CURRENCIES } from '@/lib/money';
import { Screen } from '@/components/Screen';
import { CurrencySheet } from '@/components/Pickers';
import { space } from '@/theme/tokens';
import { Button, ListRow, Text, TextField } from '@/ui';

// S02. Online: email + password with confirmation, or Google / Apple. Offline demo: name and email only.
export default function SignUp() {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [sent, setSent] = useState(false);
  const { c } = useTheme();
  const [currency, setCurrency] = useState('PKR');
  const [pick, setPick] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    setBusy(true); setError('');
    try {
      const r = await signUp({ name, email, currency, password });
      if (r === 'confirm-email') { setSent(true); setBusy(false); } else router.replace('/home');
    } catch (e) { setError((e as Error).message); setBusy(false); }
  };
  return (
    sent ? (
      <Screen back title="Check your email">
        <View style={{ alignItems: 'center', gap: space[3], paddingTop: space[8] }} accessibilityLiveRegion="polite">
          <MailCheck size={48} color={c.accentText} />
          <Text variant="lg" align="center">One more step</Text>
          <Text tone="muted" align="center">{`We sent a link to ${email.trim()}. Open it on this device to finish signing up.`}</Text>
        </View>
      </Screen>
    ) :
    <Screen back title="Create your account" footer={<View style={{ gap: space[2] }}>
      <Button label="Create account" variant="primary" size="lg" full loading={busy} onPress={submit} />
      <ConsentNote action="Create account" />
    </View>}>
      <View style={{ gap: space[5] }}>
        <SocialSignIn />
        <Text tone="muted">Your name is how friends will see you in groups.</Text>
        <TextField label="Your name" value={name} onChangeText={setName} autoComplete="name" textContentType="name" autoFocus returnKeyType="next" maxLength={80} />
        <TextField label="Email" value={email} onChangeText={setEmail} autoComplete="email" keyboardType="email-address" autoCapitalize="none" textContentType="emailAddress"
          error={!isRemote && error ? error : undefined} onSubmitEditing={submit} />
        {isRemote && <TextField label="Password (8 or more characters)" value={password} onChangeText={setPassword} secureTextEntry autoComplete="new-password"
          textContentType="newPassword" error={error || undefined} onSubmitEditing={submit} />}
        <ListRow title="Main currency" subtitle={`${currency} · ${CURRENCIES[currency]?.symbol ?? currency}`} chevron onPress={() => setPick(true)} />
        {!isRemote && <Text variant="xs" tone="faint">This is the offline demo build: no password, and your data stays on this device.</Text>}
      </View>
      <CurrencySheet visible={pick} value={currency} onClose={() => setPick(false)} onPick={(c) => { setCurrency(c); setPick(false); }} />
    </Screen>
  );
}
