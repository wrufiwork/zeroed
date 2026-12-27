import { useEffect, useState } from 'react';
import { Linking, Platform } from 'react-native';
import { Bell } from 'lucide-react-native';
import { isRemote, registerDevice } from '@/data/api';
import { useAppState } from '@/data/hooks';
import { update } from '@/data/store';
import { enablePush, pushState, type PushState } from '@/lib/push';
import { useTheme } from '@/theme/ThemeProvider';
import { Button, ListRow } from '@/ui';
import { Panel } from './Screen';

const available = Platform.OS !== 'web' && isRemote;
const WHAT = 'Only what matters: an expense with you, a payment with you, being added to a group, and friend requests.';

/**
 * Asks once, by itself, shortly after the app opens signed in: the phone shows
 * its own Allow / Don't allow box. After that it never asks again; the
 * Notifications row on Account turns them on later.
 */
export function PushPrompt() {
  const asked = useAppState().pushPrompted;
  useEffect(() => {
    if (!available || asked) return;
    const t = setTimeout(async () => {
      try { await enablePush(true, registerDevice); } finally { update((s) => ({ ...s, pushPrompted: true })); }
    }, 1500);
    return () => clearTimeout(t);
  }, [asked]);
  return null;
}

/** The Account row: shows the state and turns notifications on. */
export function PushRow() {
  const { c } = useTheme();
  const [state, setState] = useState<PushState | null>(null);
  useEffect(() => { if (available) pushState().then(setState).catch(() => setState('unavailable')); }, []);
  if (!available) return null;
  const subtitle = state === 'on' ? 'On. ' + WHAT : state === 'denied' ? 'Blocked in your phone settings. Tap to open them.'
    : state === 'unavailable' ? 'Not available in this version of the app yet.' : 'Off. ' + WHAT;
  return (
    <Panel>
      <ListRow title="Notifications" subtitle={subtitle} leading={<Bell size={22} color={c.text} />}
        trailing={state === 'off' ? <Button label="Turn on" size="sm" variant="primary" onPress={async () => setState(await enablePush(true, registerDevice))} /> : undefined}
        onPress={state === 'denied' ? () => Linking.openSettings() : undefined} />
    </Panel>
  );
}
