// Picks a category from what someone types, in English or Roman Urdu:
// "khana", "chai", "karhai" -> Food; "petrol" -> Fuel; "rikshaw kiraya" ->
// Transport; "bijli ka bill" -> Bills. Rules are checked in order, so the
// more specific one wins ("petrol + chai" is fuel, "rikshaw kiraya" is not
// rent). Returns null when nothing matches; the caller keeps its choice.
// Category ids are the ones in src/data/categories.ts.

type Rule = { id: number; words: string[]; phrases?: string[] };

const RULES: Rule[] = [
  { id: 8, words: ['petrol', 'patrol', 'diesel', 'fuel', 'cng', 'lpg'], phrases: ['petrol pump', 'gas station'] },
  { id: 7, words: ['rickshaw', 'rikshaw', 'riksha', 'rikhsha', 'chingchi', 'qingqi', 'taxi', 'cab', 'careem', 'uber', 'indrive', 'indriver', 'bykea',
    'yango', 'bus', 'metro', 'parking', 'toll', 'tolls', 'puncture', 'tyre', 'tire', 'mechanic', 'carwash', 'fare', 'motorway', 'tag'],
    phrases: ['car wash', 'bike repair', 'm tag', 'oil change'] },
  { id: 10, words: ['hotel', 'motel', 'airbnb', 'hostel', 'guesthouse', 'resort'], phrases: ['guest house', 'room booking'] },
  { id: 9, words: ['flight', 'airline', 'pia', 'airblue', 'airsial', 'serene', 'visa', 'safar', 'daewoo', 'train', 'railway', 'ticket', 'tickets', 'trip', 'tour'],
    phrases: ['faisal movers', 'air ticket', 'bus ticket'] },
  { id: 6, words: ['internet', 'wifi', 'ptcl', 'nayatel', 'stormfiber', 'zong', 'jazz', 'telenor', 'ufone', 'easyload', 'easypaisa', 'jazzcash', 'recharge', 'package', 'broadband'],
    phrases: ['wi fi', 'storm fiber', 'mobile package', 'mobile load', 'phone bill', 'internet bill'] },
  { id: 5, words: ['bijli', 'electricity', 'wapda', 'lesco', 'mepco', 'iesco', 'fesco', 'gepco', 'pesco', 'hesco', 'sepco', 'qesco', 'sngpl', 'ssgc', 'utility', 'utilities'],
    phrases: ['gas bill', 'sui gas', 'pani ka bill', 'water bill', 'bijli ka bill', 'k electric', 'kelectric bill', 'electricity bill'] },
  { id: 4, words: ['rent', 'kiraya', 'kiraaya', 'makan'], phrases: ['ghar ka kiraya', 'house rent', 'flat rent', 'room rent'] },
  { id: 13, words: ['dawai', 'dawa', 'dawaai', 'medicine', 'medicines', 'pharmacy', 'chemist', 'doctor', 'hospital', 'clinic', 'dentist', 'checkup', 'lab',
    'injection', 'drip', 'tablet', 'tablets', 'panadol', 'hakeem', 'hakim'], phrases: ['medical store', 'blood test'] },
  { id: 14, words: ['gift', 'gifts', 'tohfa', 'tohfay', 'tohfe', 'eidi', 'salami', 'shagun', 'present'], phrases: ['birthday gift', 'wedding gift'] },
  { id: 11, words: ['movie', 'movies', 'cinema', 'film', 'netflix', 'spotify', 'youtube', 'game', 'games', 'gaming', 'ps5', 'ps4', 'playstation', 'fifa',
    'xbox', 'cricket', 'football', 'bowling', 'snooker', 'concert', 'party', 'picnic', 'outing', 'arcade', 'gym'], phrases: ['youtube premium', 'yt premium'] },
  { id: 12, words: ['shopping', 'kapray', 'kapde', 'kapre', 'kapda', 'kurta', 'shalwar', 'kameez', 'shirt', 'shirts', 'jeans', 'shoes', 'joote', 'jootay', 'jutay',
    'clothes', 'dress', 'bag', 'watch', 'headphone', 'headphones', 'earbuds', 'charger', 'laptop', 'daraz', 'amazon', 'mall', 'tailor', 'darzi', 'baniyan',
    'socks', 'perfume', 'shampoo', 'cosmetics'] },
  { id: 3, words: ['grocery', 'groceries', 'ration', 'karyana', 'kiryana', 'sabzi', 'sabziyan', 'doodh', 'milk', 'anday', 'anda', 'eggs', 'atta', 'aata',
    'cheeni', 'sugar', 'ghee', 'tel', 'chawal', 'masala', 'phal', 'fruit', 'fruits', 'bread', 'imtiaz', 'carrefour', 'mart', 'store', 'dahi', 'yogurt'],
    phrases: ['double roti', 'cooking oil'] },
  { id: 2, words: ['khana', 'khaana', 'khane', 'food', 'lunch', 'dinner', 'breakfast', 'nashta', 'nashtay', 'nashte', 'chai', 'chae', 'chaye', 'chaey', 'tea',
    'coffee', 'roti', 'naan', 'nan', 'paratha', 'parathay', 'parathy', 'parathe', 'biryani', 'biryaani', 'pulao', 'karahi', 'karhai', 'karhaai', 'kadai', 'handi', 'haandi',
    'tikka', 'kabab', 'kebab', 'kababs', 'seekh', 'burger', 'burgers', 'pizza', 'shawarma', 'shwarma', 'zinger', 'broast', 'kfc', 'mcdonalds', 'samosa',
    'samosay', 'samosy', 'pakora', 'pakoray', 'chaat', 'haleem', 'nihari', 'paye', 'paaye', 'sajji', 'fries', 'wings', 'sandwich', 'roll', 'rolls', 'icecream',
    'kulfi', 'falooda', 'juice', 'shake', 'milkshake', 'lassi', 'dhaba', 'restaurant', 'cafe', 'mithai', 'cake', 'bbq', 'moongphali', 'mongphali', 'peanuts',
    'chinese', 'soup', 'snacks', 'snack', 'drinks', 'soda', 'cold', 'chips', 'channay', 'chanay', 'chole', 'daal', 'dal', 'bhallay', 'golgappay', 'golgappe', 'eat', 'meal',
    'golgappy', 'mungphali', 'moonphali', 'platter', 'grill', 'fish', 'piaza', 'piazza', 'piyaza', 'poaza', 'dopiaza', 'muffin', 'muffins', 'wrap', 'wraps', 'kulfa',
    'dumba', 'sweets', 'dessert', 'chicken', 'mutton', 'beef', 'qeema', 'keema', 'saji', 'siji', 'dhabba', 'treat'],
    phrases: ['ice cream', 'gol gappay', 'pani puri', 'dahi bhallay', 'cold drink', 'milk shake', 'do piaza', 'do piazza', 'do piyaza', 'do poaza'] },
];

const norm = (text: string) => ` ${text.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()} `;

export function guessCategory(description: string): number | null {
  const t = norm(description);
  if (t.trim().length < 2) return null;
  // Whole phrases first ("milk shake" is food even though "milk" alone is groceries), then single words.
  for (const r of RULES) if (r.phrases?.some((p) => t.includes(` ${p} `))) return r.id;
  for (const r of RULES) if (r.words.some((w) => t.includes(` ${w} `))) return r.id;
  return null;
}
