import { useState } from 'react';
import { View } from 'react-native';
import { MailCheck } from 'lucide-react-native';
import { requestPasswordReset } from '@/data/api';
import { Screen } from '@/components/Screen';
import { useTheme } from '@/theme/ThemeProvider';
import { space } from '@/theme/tokens';
import { Button, Text, TextField } from '@/ui';

// S04. Sends nothing until /replica-backend wires Supabase Auth; the screen states are final.
export default function Reset() {
  const { c } = useTheme();
  const [email, setEmail] = useState('');
  const [error, setError] = useState('');
  const [sent, setSent] = useState(false);
  const submit = async () => {
    setError('');
    try { await requestPasswordReset(email); setSent(true); } catch (e) { setError((e as Error).message); }
  };
  return (
    <Screen back title="Reset your password" footer={!sent ? <Button label="Send reset link" variant="primary" size="lg" full onPress={submit} /> : undefined}>
      {sent ? (
        <View style={{ alignItems: 'center', gap: space[3], paddingTop: space[8] }} accessibilityLiveRegion="polite">
          <MailCheck size={48} color={c.accentText} />
          <Text variant="lg" align="center">Check your inbox</Text>
          <Text tone="muted" align="center">{`If ${email.trim()} has an account, a link to set a new password is on its way.`}</Text>
        </View>
      ) : (
        <View style={{ gap: space[5] }}>
          <Text tone="muted">Enter the email you signed up with and we will send you a link.</Text>
          <TextField label="Email" value={email} onChangeText={setEmail} autoComplete="email" keyboardType="email-address" autoCapitalize="none"
            autoFocus error={error || undefined} onSubmitEditing={submit} />
        </View>
      )}
    </Screen>
  );
}
