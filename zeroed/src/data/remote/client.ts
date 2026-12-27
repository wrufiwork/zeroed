// Supabase client, only when the project keys are set (.env.local). Without
// them the app runs in local demo mode. The anon/publishable key is meant to be
// public; every row is protected by RLS and the RPCs in supabase/migrations.
import 'react-native-url-polyfill/auto';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient, processLock, type SupabaseClient } from '@supabase/supabase-js';
import { AppState, Platform } from 'react-native';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const key = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;

export const supabase: SupabaseClient | null = url && key
  ? createClient(url, key, {
    auth: {
      // Web keeps the session in localStorage and reads OAuth and email links from the URL.
      // Phones keep it in app storage and get links through deep links (see auth.ts).
      storage: Platform.OS === 'web' ? undefined : AsyncStorage,
      autoRefreshToken: true,
      persistSession: true,
      detectSessionInUrl: Platform.OS === 'web',
      flowType: 'pkce',
      lock: processLock,
    },
  })
  : null;

export const isRemote = !!supabase;

// Refresh tokens only while the app is in the foreground (Supabase guidance for React Native).
if (supabase && Platform.OS !== 'web') {
  AppState.addEventListener('change', (s) => {
    if (s === 'active') supabase.auth.startAutoRefresh();
    else supabase.auth.stopAutoRefresh();
  });
}
