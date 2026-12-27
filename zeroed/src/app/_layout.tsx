import {
  InterTight_400Regular, InterTight_500Medium, InterTight_600SemiBold, InterTight_700Bold, InterTight_800ExtraBold, useFonts,
} from '@expo-google-fonts/inter-tight';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect } from 'react';
import { KeyboardProvider } from 'react-native-keyboard-controller';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { isRemote, runRecurring, setTheme, startSync } from '@/data/api';
import { useAppState, useReady } from '@/data/hooks';
import { seed } from '@/data/seed';
import { empty, load } from '@/data/store';
import { ThemeProvider, useTheme, type Preference } from '@/theme/ThemeProvider';
import { listenForTaps } from '@/lib/push';
import { clearWidget } from '@/widget/useWidgetSync';

SplashScreen.preventAutoHideAsync();

// Load the on-device data once. Online: start from the cache and sync with
// Supabase. Offline demo: seed data, and copy any recurring bills that came due.
load(isRemote ? empty : seed).then(() => (isRemote ? startSync() : runRecurring()));

function Shell() {
  const { c, scheme } = useTheme();
  return (
    <>
      <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.bg }, animation: 'slide_from_right' }}>
        <Stack.Screen name="(app)" />
        <Stack.Screen name="welcome" options={{ animation: 'fade' }} />
      </Stack>
    </>
  );
}

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    InterTight_400Regular, InterTight_500Medium, InterTight_600SemiBold, InterTight_700Bold, InterTight_800ExtraBold,
  });
  const ready = useReady();
  const { theme, me } = useAppState();
  const onPreference = useCallback((p: Preference) => { setTheme(p); }, []);
  const done = (fontsLoaded || !!fontError) && ready;
  useEffect(() => { if (done) SplashScreen.hideAsync(); }, [done]);
  useEffect(() => (done ? listenForTaps() : undefined), [done]);
  useEffect(() => { if (done && !me) clearWidget(); }, [done, me]); // signed out: no balance on the home screen
  if (!done) return null;
  return (
    <SafeAreaProvider>
      <KeyboardProvider>
        <ThemeProvider preference={theme} onPreference={onPreference}>
          <Shell />
        </ThemeProvider>
      </KeyboardProvider>
    </SafeAreaProvider>
  );
}
