// Phone notifications (Android, and iOS later). Only important things are sent
// (see supabase/functions/push): an expense with you, a payment with you,
// being added to a group, friend requests. The phone asks permission first.
import Constants from 'expo-constants';
import * as Notifications from 'expo-notifications';
import { router } from 'expo-router';
import { Platform } from 'react-native';

export type PushState = 'on' | 'off' | 'denied' | 'unavailable';

Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }),
});

let token: string | null = null;
export const currentPushToken = () => token;

/** Current state without asking. */
export async function pushState(): Promise<PushState> {
  const { status } = await Notifications.getPermissionsAsync();
  return status === 'granted' ? (token ? 'on' : 'off') : status === 'denied' ? 'denied' : 'off';
}

/**
 * Turn notifications on: make the channel, ask permission if `ask`, get this
 * phone's address and hand it to `register` (the server stores it).
 */
export async function enablePush(ask: boolean, register: (token: string, platform: string) => Promise<void>): Promise<PushState> {
  try {
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('default', { name: 'Expenses and friends', importance: Notifications.AndroidImportance.HIGH });
    }
    let { status } = await Notifications.getPermissionsAsync();
    if (status !== 'granted' && ask) status = (await Notifications.requestPermissionsAsync()).status;
    if (status !== 'granted') return status === 'denied' ? 'denied' : 'off';
    const projectId = Constants.expoConfig?.extra?.eas?.projectId as string | undefined;
    token = (await Notifications.getExpoPushTokenAsync(projectId ? { projectId } : undefined)).data;
    await register(token, Platform.OS);
    return 'on';
  } catch {
    return 'unavailable'; // e.g. this build has no push service set up yet
  }
}

/** Tapping a notification opens what it is about. */
export function listenForTaps() {
  const open = (r: Notifications.NotificationResponse | null) => {
    const url = r?.notification.request.content.data?.url;
    if (typeof url === 'string' && url.startsWith('/')) router.push(url as never);
  };
  Notifications.getLastNotificationResponseAsync().then(open).catch(() => {});
  const sub = Notifications.addNotificationResponseReceivedListener(open);
  return () => sub.remove();
}
