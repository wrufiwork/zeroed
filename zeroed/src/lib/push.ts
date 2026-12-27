// Web: no phone notifications (the website shows new activity in the feed).
export type PushState = 'on' | 'off' | 'denied' | 'unavailable';
export const currentPushToken = (): string | null => null;
export async function pushState(): Promise<PushState> { return 'unavailable'; }
export async function enablePush(_ask: boolean, _register: (token: string, platform: string) => Promise<void>): Promise<PushState> { return 'unavailable'; }
export function listenForTaps() { return () => {}; }
