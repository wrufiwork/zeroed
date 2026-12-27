// Invite links. They open the web app, which works on any phone or computer;
// people who have the app can keep using it there after joining.
import * as Clipboard from 'expo-clipboard';
import { Platform, Share } from 'react-native';
import type { Group } from '@/data/types';

/** The public address of the web app (EXPO_PUBLIC_APP_URL overrides it). */
export const APP_URL = (process.env.EXPO_PUBLIC_APP_URL || 'https://zeroed-gamma.vercel.app').replace(/\/$/, '');

export const inviteLink = (g: Pick<Group, 'inviteToken'>) => `${APP_URL}/join/${g.inviteToken}`;

/** Opens the phone's share sheet; on the web, the browser's share or a copy. Returns what happened. */
export async function shareInvite(g: Pick<Group, 'name' | 'inviteToken'>): Promise<'shared' | 'copied'> {
  const link = inviteLink(g);
  const message = `Join "${g.name}" on zeroed to split costs: ${link}`;
  if (Platform.OS !== 'web') {
    await Share.share({ message });
    return 'shared';
  }
  const nav = globalThis.navigator as Navigator | undefined;
  if (nav?.share && /Android|iPhone|iPad/i.test(nav.userAgent)) {
    try { await nav.share({ title: `Join ${g.name}`, text: message, url: link }); return 'shared'; } catch { /* closed or not allowed: copy instead */ }
  }
  await Clipboard.setStringAsync(link);
  return 'copied';
}

export async function copyInvite(g: Pick<Group, 'inviteToken'>) {
  await Clipboard.setStringAsync(inviteLink(g));
}
