// Phones: the data lives in one file in the app's documents folder.
// AsyncStorage was used before; on Android it cannot read back one value over
// 2 MB (a few thousand expenses), and every save crossed the bridge whole.
// Saves are spaced at least 500 ms apart and happen at once when the app goes
// to the background, so a burst of changes is written one time.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { File, Paths } from 'expo-file-system';
import { AppState } from 'react-native';

const DELAY = 500;
const file = () => new File(Paths.document, 'zeroed-state.json');

export async function read(key: string): Promise<string | null> {
  const f = file();
  if (f.exists) return f.text();
  // First start after this update: move the old copy across, once.
  const old = await AsyncStorage.getItem(key).catch(() => null);
  if (old) {
    try { f.create(); f.write(old); await AsyncStorage.removeItem(key); } catch { /* keep the old copy */ }
  }
  return old;
}

let timer: ReturnType<typeof setTimeout> | null = null;
let pending: (() => string) | null = null;

export function write(_key: string, text: () => string, _light?: () => string) {
  pending = text;
  if (!timer) timer = setTimeout(flush, DELAY);
}

export function flush() {
  if (timer) { clearTimeout(timer); timer = null; }
  const text = pending;
  pending = null;
  if (!text) return;
  try {
    const f = file();
    if (!f.exists) f.create();
    f.write(text());
  } catch { /* a failed save only costs the cache: the next pull fills it */ }
}

AppState.addEventListener('change', (s) => { if (s !== 'active') flush(); });
