// One "Email or phone" field, read into one or the other.
// Phones are stored as typed digits with an optional leading +, so
// "+92 300 1234567" and "+923001234567" match. Local numbers ("0300...") stay
// local: without a country we do not guess one.

export type Contact = { email?: string; phone?: string };

export function normalizePhone(text: string): string | null {
  const t = text.trim();
  if (!/^\+?[\d\s().-]+$/.test(t)) return null;
  const digits = t.replace(/\D/g, '');
  if (digits.length < 7 || digits.length > 15) return null;
  return (t.startsWith('+') ? '+' : '') + digits;
}

/** Throws a readable message when it is neither. Empty is allowed (name only). */
export function readContact(text: string | undefined): Contact {
  const t = (text ?? '').trim();
  if (!t) return {};
  if (t.includes('@')) {
    if (!/^\S+@\S+\.\S+$/.test(t)) throw new Error('That email does not look right');
    return { email: t.toLowerCase() };
  }
  const phone = normalizePhone(t);
  if (!phone) throw new Error('Enter an email, or a phone number with 7 to 15 digits');
  return { phone };
}
