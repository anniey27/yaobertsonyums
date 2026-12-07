import type {
  AppState,
  EquipmentItem,
  InventoryItem,
  PreferenceProfile,
  Staple,
  StapleCategory,
} from '../types'
import { mondayOf } from '../lib/dates'

const today = () => new Date().toISOString().slice(0, 10)

function item(
  partial: Omit<InventoryItem, 'id' | 'addedAt'> & { id: string; addedAt?: string },
): InventoryItem {
  return {
    addedAt: today(),
    ...partial,
  }
}

function staple(id: string, name: string, category: StapleCategory, notes?: string): Staple {
  return { id, name, category, notes }
}

/** Seed inventory from Annie's household capture (Dec 6, 2026). */
export const SEED_INVENTORY: InventoryItem[] = [
  // Fridge — use soon first
  item({
    id: 'pork-belly',
    name: "Trader Joe's pork belly (precooked)",
    location: 'fridge',
    quantity: '1 pack',
    urgency: 'use-soon',
    notes: 'Priority — use soon',
  }),
  item({
    id: 'broccoli',
    name: 'Broccoli',
    location: 'fridge',
    quantity: '1 head / bunch',
    urgency: 'use-soon',
    notes: 'About to go bad',
  }),
  item({
    id: 'mashed-potatoes',
    name: 'Leftover mashed potatoes',
    location: 'fridge',
    quantity: 'leftovers',
    urgency: 'use-soon',
  }),
  item({
    id: 'turkey-stuffing',
    name: 'Leftover turkey & stuffing',
    location: 'fridge',
    quantity: 'leftovers',
    urgency: 'use-soon',
    notes: 'Good as Drew’s lunch tomorrow',
  }),
  item({
    id: 'chicken-sausage',
    name: "Trader Joe's chicken sausage",
    location: 'fridge',
    quantity: '1 pack, unopened',
    urgency: 'this-week',
    notes: '~1 week left',
  }),
  item({
    id: 'yogurt',
    name: 'Chobani yogurts',
    location: 'fridge',
    quantity: 'many',
    urgency: 'fine',
  }),
  item({
    id: 'bagels',
    name: 'Everything bagels',
    location: 'fridge',
    quantity: '2',
    urgency: 'this-week',
  }),
  item({
    id: 'salsa-verde',
    name: 'Salsa verde',
    location: 'fridge',
    quantity: 'half jar',
    urgency: 'fine',
  }),
  item({
    id: 'tortillas',
    name: 'Tortillas',
    location: 'fridge',
    quantity: '4',
    urgency: 'this-week',
  }),
  item({
    id: 'romaine',
    name: 'Costco mini romaine lettuce',
    location: 'fridge',
    quantity: '1 pack',
    urgency: 'this-week',
  }),
  item({
    id: 'bell-peppers',
    name: 'Costco bell peppers',
    location: 'fridge',
    quantity: '6-pack',
    urgency: 'fine',
  }),
  item({
    id: 'tofu',
    name: "Trader Joe's extra firm protein tofu",
    location: 'fridge',
    quantity: '1 pack',
    urgency: 'fine',
  }),
  item({
    id: 'grapes',
    name: 'Green grapes',
    location: 'fridge',
    quantity: '1 bunch',
    urgency: 'this-week',
    notes: 'Snack',
  }),
  item({
    id: 'eggs',
    name: 'Eggs',
    location: 'fridge',
    quantity: '~30',
    urgency: 'fine',
  }),
  item({
    id: 'rosatella',
    name: 'Rosatella pasta sauce',
    location: 'fridge',
    quantity: 'half jar',
    urgency: 'fine',
  }),
  item({
    id: 'milk',
    name: 'Milk',
    location: 'fridge',
    quantity: '1 gallon',
    urgency: 'fine',
  }),
  // Cheeses & deli — cold storage (fridge)
  item({
    id: 'cheddar-slices',
    name: 'Tillamook sharp cheddar slices',
    location: 'fridge',
    quantity: '1 pack',
    urgency: 'fine',
  }),
  item({
    id: 'mexican-cheese',
    name: 'Mexican shredded cheese',
    location: 'fridge',
    quantity: '1 pack',
    urgency: 'fine',
  }),
  item({
    id: 'salami',
    name: 'Salami',
    location: 'fridge',
    quantity: '1 pack',
    urgency: 'fine',
  }),
  item({
    id: 'turkey-deli',
    name: 'Turkey deli slices',
    location: 'fridge',
    quantity: '1 pack',
    urgency: 'fine',
  }),

  // Pantry
  item({
    id: 'onions',
    name: 'Costco yellow onions',
    location: 'pantry',
    quantity: '1 pack',
    urgency: 'fine',
  }),
  item({
    id: 'alfredo',
    name: 'Alfredo sauce',
    location: 'pantry',
    quantity: '3 jars',
    urgency: 'staple',
  }),
  item({
    id: 'udon',
    name: 'Udon noodles',
    location: 'pantry',
    quantity: '1 pack',
    urgency: 'fine',
  }),
  item({
    id: 'garlic-marinara',
    name: 'Garlic marinara',
    location: 'pantry',
    quantity: '2 jars',
    urgency: 'staple',
  }),
  item({
    id: 'rice',
    name: 'Rice',
    location: 'pantry',
    quantity: 'bag',
    urgency: 'staple',
  }),
  item({
    id: 'macaroni',
    name: 'Macaroni-type pasta',
    location: 'pantry',
    quantity: '3 boxes',
    urgency: 'staple',
  }),
  item({
    id: 'spiral-pasta',
    name: 'Spiral pasta',
    location: 'pantry',
    quantity: '1 box',
    urgency: 'fine',
  }),
  item({
    id: 'croutons',
    name: 'Croutons',
    location: 'pantry',
    quantity: 'half bag',
    urgency: 'fine',
  }),
  item({
    id: 'breadcrumbs',
    name: 'Breadcrumbs',
    location: 'pantry',
    quantity: '1 container',
    urgency: 'staple',
  }),
  item({
    id: 'dashi',
    name: 'Dashi',
    location: 'pantry',
    quantity: '1',
    urgency: 'staple',
  }),
  item({
    id: 'seaweed',
    name: 'Seaweed',
    location: 'pantry',
    quantity: '1 pack',
    urgency: 'staple',
  }),
  item({
    id: 'spam',
    name: 'Spam',
    location: 'pantry',
    quantity: '5 cans',
    urgency: 'staple',
  }),
  item({
    id: 'evap-milk',
    name: 'Evaporated milk',
    location: 'pantry',
    quantity: '1 can',
    urgency: 'fine',
  }),
  item({
    id: 'tuna',
    name: 'Tuna',
    location: 'pantry',
    quantity: '6 cans',
    urgency: 'staple',
  }),
  item({
    id: 'ramen',
    name: 'Ramen',
    location: 'pantry',
    quantity: 'many packs',
    urgency: 'staple',
  }),
  item({
    id: 'baking',
    name: 'Baking supplies & cornstarch',
    location: 'pantry',
    quantity: 'assorted',
    urgency: 'staple',
  }),

  // Freezer
  item({
    id: 'steaks',
    name: 'Steaks',
    location: 'freezer',
    quantity: '12',
    urgency: 'fine',
  }),
  item({
    id: 'lamb-rolls',
    name: 'Costco lamb rolls (thin slices)',
    location: 'freezer',
    quantity: '1 pack',
    urgency: 'fine',
  }),
  item({
    id: 'ribeye-rolls',
    name: 'Beef ribeye rolls (thin slices)',
    location: 'freezer',
    quantity: 'half pack',
    urgency: 'fine',
  }),
  item({
    id: 'chicken-breast',
    name: 'Chicken breast',
    location: 'freezer',
    quantity: '2×2 pack',
    urgency: 'fine',
  }),
  item({
    id: 'ground-beef',
    name: 'Ground beef',
    location: 'freezer',
    quantity: '×2',
    urgency: 'fine',
  }),
  item({
    id: 'ground-pork',
    name: 'Ground pork',
    location: 'freezer',
    quantity: '×2',
    urgency: 'fine',
  }),
  item({
    id: 'nuggets',
    name: 'Costco breaded chicken nuggets',
    location: 'freezer',
    quantity: '1 pack',
    urgency: 'fine',
  }),
  item({
    id: 'salmon',
    name: 'Salmon',
    location: 'freezer',
    quantity: '1 pack',
    urgency: 'fine',
  }),
]

/** Seasonings / oils / sauces from household prefs capture. */
export const SEED_STAPLES: Staple[] = [
  staple('s-soy', 'Soy sauce', 'sauce'),
  staple('s-mirin', 'Mirin', 'sauce'),
  staple('s-fish', 'Fish sauce', 'sauce'),
  staple('s-honey', 'Honey', 'sweetener'),
  staple('s-brown-sugar', 'Brown sugar', 'sweetener'),
  staple('s-sesame-oil', 'Sesame oil', 'oil'),
  staple('s-shaoxing', 'Shaoxing wine', 'sauce'),
  staple('s-dark-soy', 'Dark soy sauce', 'sauce'),
  staple('s-rice-vinegar', 'Rice vinegar', 'sauce'),
  staple('s-oyster', 'Oyster sauce', 'sauce'),
  staple('s-chili-oil', 'Chili oil', 'sauce', 'Heat on the side for Drew — Annie skips'),
  staple('s-tabasco', 'Tabasco', 'condiment', 'Drew'),
  staple('s-cholula', 'Cholula', 'condiment', 'Drew'),
  staple('s-mayo', 'Mayo', 'condiment'),
  staple('s-mustard', 'Mustard', 'condiment'),
  staple('s-ketchup', 'Ketchup', 'condiment'),
  staple('s-kewpie', 'Kewpie mayo', 'condiment'),
  staple('s-lemon', 'Lemon juice', 'condiment'),
  staple('s-ranch', 'Ranch', 'condiment'),
  staple('s-caesar', 'Caesar dressing', 'condiment'),
  staple('s-sundried', 'Sundried tomatoes', 'other'),
  staple('s-giardiniera', 'Hot giardiniera sando sauce', 'condiment', 'Drew sandwiches'),
  staple('s-parmesan', 'Grated Parmesan', 'other'),
  staple('s-beef-stock', 'Beef stock', 'stock'),
  staple('s-chicken-stock', 'Chicken stock', 'stock'),
  staple('s-cfa', 'Chick-fil-A sauce', 'condiment'),
  staple('s-chili-flakes', 'Red chili flakes', 'seasoning', 'Optional heat — not for Annie’s plate'),
  staple('s-salt', 'Salt', 'seasoning'),
  staple('s-pepper', 'Pepper', 'seasoning'),
  staple('s-garlic-powder', 'Garlic powder', 'seasoning'),
  staple('s-onion-powder', 'Onion powder', 'seasoning'),
  staple('s-garlic-salt', 'Garlic salt', 'seasoning'),
  staple('s-taco', 'Taco seasoning', 'seasoning'),
  staple('s-basil', 'Basil', 'seasoning'),
  staple('s-everything', 'Everything bagel seasoning', 'seasoning'),
  staple('s-italian', 'Italian seasoning', 'seasoning'),
  staple('s-smoked-paprika', 'Smoked paprika', 'seasoning'),
  staple('s-bouillon', 'Chicken bouillon', 'seasoning'),
  staple('s-steak-blend', 'Steak blend seasoning', 'seasoning'),
  staple('s-woodfired-garlic', 'Woodfired garlic', 'seasoning'),
  staple('s-spicy-garlic-crunch', 'Spicy garlic crunch', 'seasoning', 'Drew / optional side heat'),
  staple('s-parsley', 'Parsley', 'seasoning'),
  staple('s-cinnamon', 'Cinnamon', 'seasoning'),
  staple('s-cooking-oil', 'Cooking oil', 'oil'),
]

export const SEED_EQUIPMENT: EquipmentItem[] = [
  { id: 'e-pots', name: 'Costco stainless pots & pans' },
  { id: 'e-grater', name: 'Cheese grater' },
  { id: 'e-rice-cooker', name: 'Rice cooker' },
  { id: 'e-air-fryer', name: 'Air fryer' },
  { id: 'e-kettle', name: 'Kettle' },
  { id: 'e-boards', name: 'Cutting boards' },
  { id: 'e-knives', name: 'Knives' },
  { id: 'e-measuring', name: 'Measuring cups' },
  { id: 'e-whisk', name: 'Whisk' },
  { id: 'e-utensils', name: 'Cooking utensils' },
  { id: 'e-thermo', name: 'Meat thermometer' },
  { id: 'e-steak-weight', name: 'Steak weight' },
  { id: 'e-sushi', name: 'Bamboo sushi shaper' },
  { id: 'e-musubi', name: 'Spam musubi shaper' },
  { id: 'e-colander', name: 'Colander' },
  { id: 'e-drainer', name: 'Drainer' },
  { id: 'e-oven', name: 'Oven' },
  { id: 'e-microwave', name: 'Microwave' },
  { id: 'e-spinner', name: 'Salad / fruit spinner' },
]

export const SEED_PREFERENCES: PreferenceProfile = {
  annie: {
    name: 'Annie',
    background: 'Chinese',
    likes: 'Asian meals, pasta, easy weeknight dinners',
    dislikes: 'Spicy food (hates spicy)',
    notes: 'Keep shared dinners mild; heat on the side if Drew wants it.',
  },
  drew: {
    name: 'Drew',
    background: 'White / “white meals”',
    likes: 'Everything including spicy; sandwiches; Mexican; pasta; easy dinners',
    dislikes: '',
    notes: 'Leans sandwiches & Mexican more than Annie. Fine with heat.',
  },
  shared:
    'Pasta, Asian, easy-to-cook dinners. Sandwiches and Mexican more for Drew. Primary loop is dinners; lunches are optional labels (leftovers, who eats them).',
  dietary: '',
  avoid: 'Spicy shared dinners — Annie hates spicy. Optional chili oil / Cholula / Tabasco on the side for Drew only.',
  notes: 'Shared household — Annie & Drew.',
}

/** Bump when seed inventory / prefs / staples / equipment change meaningfully. */
export const SEED_VERSION = 2

export function createSeedState(): AppState {
  return {
    inventory: SEED_INVENTORY.map((i) => ({ ...i })),
    preferences: structuredClone(SEED_PREFERENCES),
    staples: SEED_STAPLES.map((s) => ({ ...s })),
    equipment: SEED_EQUIPMENT.map((e) => ({ ...e })),
    weekPlan: [],
    weekStart: mondayOf(new Date()),
    seedVersion: SEED_VERSION,
  }
}
