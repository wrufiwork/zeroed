import {
  BedDouble, Car, Fuel, Gift, HeartPulse, Home, Lightbulb, Plane, Shapes, ShoppingBag, ShoppingCart, Ticket,
  UtensilsCrossed, Wifi, Wallet, type LucideIcon,
} from 'lucide-react-native';

// Our own category list and icons (Lucide, ISC licence).
export type Category = { id: number; name: string; icon: LucideIcon };

/**
 * Each category has its own colour, so a list of expenses reads at a glance:
 * [icon on light, tile on light, icon on dark]. The dark tile is the dark icon
 * colour at 16% (hex alpha 29). Icons are not text: 3:1 is the bar, all pass.
 */
const TINTS: Record<number, [string, string, string]> = {
  1: ['#475569', '#EEF1F5', '#CBD5E1'], // General: slate
  2: ['#BE123C', '#FFE4E9', '#FDA4AF'], // Food: rose
  3: ['#15803D', '#DCFCE7', '#86EFAC'], // Groceries: green
  4: ['#4338CA', '#E0E7FF', '#A5B4FC'], // Rent: indigo
  5: ['#B45309', '#FEF3C7', '#FCD34D'], // Bills: amber
  6: ['#0369A1', '#E0F2FE', '#7DD3FC'], // Internet: sky
  7: ['#6D28D9', '#EDE9FE', '#C4B5FD'], // Transport: violet
  8: ['#9A3412', '#FFEDD5', '#FDBA74'], // Fuel: rust
  9: ['#0E7490', '#CFFAFE', '#67E8F9'], // Travel: cyan
  10: ['#A21CAF', '#FAE8FF', '#F0ABFC'], // Stay: fuchsia
  11: ['#BE185D', '#FCE7F3', '#F9A8D4'], // Fun: pink
  12: ['#0F766E', '#CCFBF1', '#5EEAD4'], // Shopping: teal
  13: ['#B91C1C', '#FEE2E2', '#FCA5A5'], // Health: red
  14: ['#7E22CE', '#F3E8FF', '#D8B4FE'], // Gifts: purple
};
/** The icon and tile colours for a category, light or dark. */
export function tintOf(id: number, dark: boolean): { fg: string; bg: string } {
  const t = TINTS[id] ?? TINTS[1];
  return dark ? { fg: t[2], bg: `${t[2]}29` } : { fg: t[0], bg: t[1] };
}

export const CATEGORIES: Category[] = [
  { id: 1, name: 'General', icon: Shapes },
  { id: 2, name: 'Food', icon: UtensilsCrossed },
  { id: 3, name: 'Groceries', icon: ShoppingCart },
  { id: 4, name: 'Rent', icon: Home },
  { id: 5, name: 'Bills', icon: Lightbulb },
  { id: 6, name: 'Internet', icon: Wifi },
  { id: 7, name: 'Transport', icon: Car },
  { id: 8, name: 'Fuel', icon: Fuel },
  { id: 9, name: 'Travel', icon: Plane },
  { id: 10, name: 'Stay', icon: BedDouble },
  { id: 11, name: 'Fun', icon: Ticket },
  { id: 12, name: 'Shopping', icon: ShoppingBag },
  { id: 13, name: 'Health', icon: HeartPulse },
  { id: 14, name: 'Gifts', icon: Gift },
];

export const PAYMENT_ICON = Wallet;

const map = new Map(CATEGORIES.map((c) => [c.id, c]));
export const category = (id: number) => map.get(id) ?? CATEGORIES[0];
