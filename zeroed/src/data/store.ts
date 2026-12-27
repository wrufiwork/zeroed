// The local data store: one immutable snapshot, persisted on the device.
// Screens never touch this directly; they go through api.ts and hooks.ts.
import { Platform } from 'react-native';
import * as persist from './persist';
import type { Activity, Comment, Expense, Friendship, Group, ID, Member, Profile, Revision } from './types';

/** Writes made offline in the online version, replayed in order (idempotent on the server). */
export type OutboxOp =
  | { kind: 'save'; input: unknown }
  | { kind: 'delete'; id: ID; restore: boolean }
  | { kind: 'comment'; expenseId: ID; body: string };

export type State = {
  version: number;
  me: ID | null;
  guest?: boolean; // online only: signed in as a guest (no email yet)
  /** People I blocked: no requests or notifications from them, shared groups hidden from my list. */
  blocked?: ID[];
  /** The phone already asked once to allow notifications (phones only). */
  pushPrompted?: boolean;
  profiles: Record<ID, Profile>;
  groups: Record<ID, Group>;
  members: Member[];
  friendships: Friendship[];
  expenses: Record<ID, Expense>;
  revisions: Revision[];
  comments: Comment[];
  activity: Activity[];
  activityReadAt: string;
  theme: 'system' | 'light' | 'dark';
  outbox: OutboxOp[];
  syncedAt?: string;
  /** Online only: where the last pull got to, so the next one fetches only what changed (remote/sync.ts). */
  sync?: { me: string; membership: string; small: string; fullAt: string; expenses?: string; revisions?: string; activity?: string };
  rates?: Rates;
};

/** Units of each currency per 1 USD, as published by the rate source. */
export type Rates = { base: 'USD'; rates: Record<string, number>; fetchedAt: string };

const KEY = 'zeroed:v1';

export const empty = (): State => ({
  version: 0, me: null, profiles: {}, groups: {}, members: [], friendships: [], expenses: {},
  revisions: [], comments: [], activity: [], activityReadAt: new Date(0).toISOString(), theme: 'light', outbox: [], // light by default (reviewers preferred it); Account > Appearance changes it
});

let state: State = empty();
let ready = false;
const listeners = new Set<() => void>();

export const getState = () => state;
export const isReady = () => ready;

export function subscribe(fn: () => void) {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}

/** Apply a change. `fn` gets a draft copy of the top level and returns it. */
export function update(fn: (s: State) => State) {
  state = { ...fn({ ...state }), version: state.version + 1 };
  listeners.forEach((l) => l());
  save();
}

/** Bookkeeping no screen shows (where sync got to): kept and saved, without redrawing anything. */
export function updateQuietly(fn: (s: State) => State) {
  state = fn({ ...state });
  save();
}

/** Persist (see persist.ts / persist.native.ts for when). The light copy drops the expenses, for a full browser storage. */
function save() {
  persist.write(KEY, () => JSON.stringify(state),
    () => JSON.stringify({ ...state, expenses: {}, revisions: [], activity: [], sync: undefined }));
}


// Web: another tab of the app saved. Take its data before this tab writes, so
// two open tabs never overwrite each other's changes (found by e2e S-E1).
if (Platform.OS === 'web' && typeof window !== 'undefined') {
  window.addEventListener('storage', (e) => {
    if (e.key !== KEY || !e.newValue) return;
    try {
      const next = JSON.parse(e.newValue) as State;
      state = { ...empty(), ...next, theme: state.theme, version: state.version + 1 };
      listeners.forEach((l) => l());
    } catch { /* ignore a half-written value */ }
  });
}

export async function load(seed: () => State) {
  try {
    const raw = await persist.read(KEY);
    state = raw ? { ...empty(), ...(JSON.parse(raw) as State) } : seed();
  } catch {
    state = seed();
  }
  ready = true;
  listeners.forEach((l) => l());
}

export async function reset(seed: () => State) {
  state = seed();
  save();
  persist.flush();
  listeners.forEach((l) => l());
}
