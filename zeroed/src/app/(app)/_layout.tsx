import { Redirect, Stack } from 'expo-router';
import { useMe } from '@/data/hooks';
import { AppShell } from '@/components/AppShell';
import { PushPrompt } from '@/components/PushControls';
import { useWidgetSync } from '@/widget/useWidgetSync';
import { useTheme } from '@/theme/ThemeProvider';

// Everything behind sign-in. Phones get the bottom tab bar, wide screens the sidebar.
export default function AppLayout() {
  if (!useMe()) return <Redirect href="/welcome" />;
  return <SignedIn />;
}

function SignedIn() {
  const { c } = useTheme();
  useWidgetSync(); // the home-screen widget shows this person's balance
  return (
    <AppShell>
      <PushPrompt />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.bg }, animation: 'slide_from_right' }}>
        <Stack.Screen name="home" options={{ animation: 'none' }} />
        <Stack.Screen name="groups/index" options={{ animation: 'none' }} />
        <Stack.Screen name="friends/index" options={{ animation: 'none' }} />
        <Stack.Screen name="activity" options={{ animation: 'none' }} />
        <Stack.Screen name="account" options={{ animation: 'none' }} />
        <Stack.Screen name="expense/new" options={{ animation: 'slide_from_bottom', presentation: 'modal' }} />
        <Stack.Screen name="settle" options={{ animation: 'slide_from_bottom', presentation: 'modal' }} />
      </Stack>
    </AppShell>
  );
}
