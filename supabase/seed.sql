-- Reference data. Category ids match zeroed/src/data/categories.ts.
-- Demo people and groups live in the app's local demo mode, not here: no fake
-- accounts in a real database.
insert into currencies (code, symbol, name, decimals) values
  ('PKR', 'Rs', 'Pakistani rupee', 2), ('USD', '$', 'US dollar', 2), ('EUR', '€', 'Euro', 2),
  ('GBP', '£', 'British pound', 2), ('AED', 'AED', 'UAE dirham', 2), ('SAR', 'SAR', 'Saudi riyal', 2),
  ('INR', '₹', 'Indian rupee', 2), ('CAD', 'C$', 'Canadian dollar', 2), ('AUD', 'A$', 'Australian dollar', 2),
  ('JPY', '¥', 'Japanese yen', 0), ('KWD', 'KD', 'Kuwaiti dinar', 3), ('TRY', '₺', 'Turkish lira', 2),
  ('MYR', 'RM', 'Malaysian ringgit', 2), ('THB', '฿', 'Thai baht', 2), ('CNY', '¥', 'Chinese yuan', 2)
on conflict (code) do nothing;

insert into categories (id, parent_id, name, icon, sort) values
  (1, null, 'General', 'shapes', 1), (2, null, 'Food', 'utensils', 2), (3, null, 'Groceries', 'cart', 3),
  (4, null, 'Rent', 'home', 4), (5, null, 'Bills', 'bulb', 5), (6, null, 'Internet', 'wifi', 6),
  (7, null, 'Transport', 'car', 7), (8, null, 'Fuel', 'fuel', 8), (9, null, 'Travel', 'plane', 9),
  (10, null, 'Stay', 'bed', 10), (11, null, 'Fun', 'ticket', 11), (12, null, 'Shopping', 'bag', 12),
  (13, null, 'Health', 'heart', 13), (14, null, 'Gifts', 'gift', 14)
on conflict (id) do nothing;
