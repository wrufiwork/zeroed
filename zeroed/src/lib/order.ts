// Sorting helpers. Dates and timestamps here are ISO strings, so plain string
// order is date order. localeCompare is avoided on purpose: on Android's
// Hermes engine every call goes through the locale library and is slow, and a
// list of a few thousand expenses makes tens of thousands of comparisons.

/** a before b: -1, same: 0, after: 1, by code unit (right for ISO dates and ids). */
export const asc = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
export const desc = (a: string, b: string) => (a < b ? 1 : a > b ? -1 : 0);

/** Newest expense first: by date, then by when it was added. */
export const newestFirst = (a: { date: string; createdAt: string }, b: { date: string; createdAt: string }) =>
  a.date === b.date ? desc(a.createdAt, b.createdAt) : desc(a.date, b.date);

/** Oldest expense first. */
export const oldestFirst = (a: { date: string; createdAt: string }, b: { date: string; createdAt: string }) =>
  a.date === b.date ? asc(a.createdAt, b.createdAt) : asc(a.date, b.date);

/** People's names, case-insensitive, without the locale library. */
export const byName = (a: string, b: string) => asc(a.toLowerCase(), b.toLowerCase());
