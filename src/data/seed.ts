import type { AppState, InventoryItem, Staple } from '../types'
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

export const SEED_STAPLES: Staple[] = [
  { id: 's-soy', name: 'Soy sauce', category: 'sauce' },
  { id: 's-oil', name: 'Cooking oil', category: 'oil' },
  { id: 's-salt', name: 'Salt & pepper', category: 'seasoning' },
  { id: 's-garlic', name: 'Garlic (assumed)', category: 'seasoning', notes: 'Confirm / update' },
  { id: 's-butter', name: 'Butter', category: 'other', notes: 'Confirm in fridge' },
]

export const SEED_VERSION = 1

export function createSeedState(): AppState {
  return {
    inventory: SEED_INVENTORY.map((i) => ({ ...i })),
    preferences: {
      tastes: '',
      dietary: '',
      avoid: '',
      notes: 'Shared household — Annie & partner. Fill in tastes and dietary notes over time.',
    },
    staples: SEED_STAPLES.map((s) => ({ ...s })),
    weekPlan: [],
    weekStart: mondayOf(new Date()),
    seedVersion: SEED_VERSION,
  }
}
