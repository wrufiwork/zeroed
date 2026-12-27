// Web: localStorage, saved in the same tick so a reload right after an action
// never loses it. Browsers allow about 5 MB; if a very big account does not
// fit, a light copy without expenses is kept and the next start pulls them.

export async function read(key: string): Promise<string | null> {
  try { return globalThis.localStorage?.getItem(key) ?? null; } catch { return null; }
}

let queued: { key: string; text: () => string; light?: () => string } | null = null;

export function write(key: string, text: () => string, light?: () => string) {
  const first = !queued;
  queued = { key, text, light };
  if (first) queueMicrotask(flush);
}

export function flush() {
  const q = queued;
  queued = null;
  if (!q) return;
  try { globalThis.localStorage?.setItem(q.key, q.text()); }
  catch {
    try { if (q.light) globalThis.localStorage?.setItem(q.key, q.light()); } catch { /* storage unavailable */ }
  }
}
