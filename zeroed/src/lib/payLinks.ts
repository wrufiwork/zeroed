// Links that open the receiver's own payment app with the amount filled in
// (fixes.md #4). zeroed never moves or holds money; the person confirms in
// their app, then records the payment here. Handles are validated on save
// (local.validateHandles and the pay_handles_shape check), and every part is
// URL-encoded again here.
import type { PayHandles } from '@/data/types';
import { currency } from './money';

export type PayLink = { app: 'PayPal' | 'Venmo' | 'UPI'; url: string; note?: string };

const plain = (minor: number, code: string) => (minor / 10 ** currency(code).decimals).toFixed(currency(code).decimals);

export function payLinks(h: PayHandles | undefined, minor: number, code: string, note: string): PayLink[] {
  if (!h || minor <= 0) return [];
  const amt = plain(minor, code);
  const out: PayLink[] = [];
  if (h.paypal) out.push({ app: 'PayPal', url: `https://paypal.me/${encodeURIComponent(h.paypal)}/${amt}${encodeURIComponent(code)}` });
  if (h.venmo) {
    out.push({
      app: 'Venmo', url: `https://venmo.com/${encodeURIComponent(h.venmo)}?txn=pay&amount=${amt}&note=${encodeURIComponent(note)}`,
      note: code === 'USD' ? undefined : 'Venmo is US dollars only',
    });
  }
  if (h.upi && code === 'INR') {
    out.push({ app: 'UPI', url: `upi://pay?pa=${encodeURIComponent(h.upi)}&am=${amt}&cu=INR&tn=${encodeURIComponent(note)}` });
  }
  return out;
}
