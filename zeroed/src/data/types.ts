// Client-side shapes. They mirror replica/schema.sql in camelCase so the
// Supabase data layer can replace the local one without touching screens.

export type ID = string;
export type GroupType = 'home' | 'trip' | 'couple' | 'other';
export type SplitType = 'equal' | 'exact' | 'percent' | 'shares' | 'adjustment' | 'itemized' | 'payment';
export type Repeat = 'never' | 'weekly' | 'fortnightly' | 'monthly' | 'yearly';
export type PaymentMethod = 'cash' | 'bank' | 'app' | 'other';

/** How friends can pay this person. Shown on settle up; zeroed never moves money. */
export type PayHandles = { paypal?: string; venmo?: string; upi?: string; other?: string };

export type Profile = {
  id: ID;
  name: string;
  email?: string;
  phone?: string;
  status: 'invited' | 'active' | 'deleted';
  defaultCurrency: string;
  invitedBy?: ID;
  payHandles?: PayHandles;
  /** Unique, lowercase, for finding someone (accounts only). */
  username?: string;
  /** Profile photo: storage path (online) and the address to show it from. */
  avatarPath?: string;
  avatarUrl?: string;
};

/** Someone found by exact email or @username, and where we stand with them. */
export type ReportReason = 'spam' | 'harassment' | 'fake' | 'inappropriate' | 'other';

export type FoundPerson = { id: ID; name: string; username?: string; avatarUrl?: string; isFriend: boolean; request: 'sent' | 'received' | null };
export type FriendRequest = { id: ID; direction: 'sent' | 'received'; person: ID; name: string; username?: string; avatarUrl?: string; createdAt: string };

export type Group = {
  id: ID;
  name: string;
  type: GroupType;
  defaultCurrency: string;
  simplifyDebts: boolean;
  inviteToken: string;
  createdBy: ID;
  createdAt: string;
  deletedAt?: string;
};

export type Member = { groupId: ID; profileId: ID; joinedAt: string; leftAt?: string };
export type Friendship = { a: ID; b: ID; createdAt: string; deletedAt?: string };

export type Share = { profileId: ID; paid: number; owed: number; input?: number };
export type Item = { name: string; amount: number; kind: 'item' | 'tax' | 'tip' | 'discount'; assignedTo: ID[] };

export type Expense = {
  id: ID;
  clientId: ID;
  groupId: ID | null;
  description: string;
  notes?: string;
  cost: number;            // minor units, always > 0
  currency: string;
  categoryId: number;
  date: string;            // YYYY-MM-DD, a calendar date with no time zone
  splitType: SplitType;
  isPayment: boolean;
  isRefund?: boolean;
  paymentMethod?: PaymentMethod;
  repeat: Repeat;
  seriesId?: ID;
  nextRepeatOn?: string;
  /** Receipt photo: a path in the private receipts store (online), or the picture itself (demo). */
  receiptPath?: string;
  shares: Share[];
  items?: Item[];
  createdBy: ID;
  createdAt: string;
  updatedAt: string;
  updatedBy?: ID;
  deletedAt?: string;
  deletedBy?: ID;
};

export type Revision = { id: ID; expenseId: ID; by: ID; at: string; snapshot: Expense };
export type Comment = { id: ID; expenseId: ID; authorId: ID | null; body: string; at: string; deletedAt?: string };

export type ActivityType =
  | 'expense_added' | 'expense_updated' | 'expense_deleted' | 'expense_restored' | 'payment_added'
  | 'comment_added' | 'member_added' | 'member_removed' | 'group_created' | 'group_updated'
  | 'group_deleted' | 'group_restored' | 'friend_added' | 'simplify_changed' | 'friend_requested' | 'payment_reminder';

export type Activity = {
  id: ID;
  actorId: ID | null;
  type: ActivityType;
  groupId?: ID;
  expenseId?: ID;
  audience: ID[];
  payload: Record<string, string | number | boolean>;
  at: string;
};

export type PersonInput = { name: string; email?: string; phone?: string };

export type Transfer = { from: ID; to: ID; currency: string; amount: number };
