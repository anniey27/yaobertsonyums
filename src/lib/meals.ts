import { addDays, weekDays } from './dates'
import type { InventoryItem, MealFor, MealType, PlannedMeal } from '../types'

export type HeatLevel = 'none' | 'optional-side' | 'spicy'

export type MealIdea = {
  title: string
  notes: string
  uses: string[] // inventory item ids
  needsShopping: string[]
  priority: number // higher = more urgent use-soon coverage
  /** Shared dinners should stay mild for Annie; spicy is Drew-only / side heat. */
  heat: HeatLevel
  style: 'asian' | 'pasta' | 'mexican' | 'sandwich' | 'easy' | 'other'
  mealType?: MealType
  forWhom?: MealFor
}

/**
 * Dinner ideas that lean on Annie's seeded inventory.
 * Shared dinners stay non-spicy (heat on the side for Drew if noted).
 */
export const MEAL_IDEAS: MealIdea[] = [
  {
    title: 'Crispy pork belly + broccoli',
    notes: 'Sear the precooked TJ pork belly until the edges crisp; steam or stir-fry broccoli with garlic and a splash of soy/shaoxing. Rice on the side. Chili oil optional for Drew.',
    uses: ['pork-belly', 'broccoli', 'rice', 'onions'],
    needsShopping: [],
    priority: 100,
    heat: 'optional-side',
    style: 'asian',
  },
  {
    title: 'Chicken sausage skillet with peppers & mash',
    notes: 'Slice sausage and sauté with bell peppers and onion. Warm leftover mashed potatoes as the base or side. Mild and easy.',
    uses: ['chicken-sausage', 'bell-peppers', 'mashed-potatoes', 'onions'],
    needsShopping: [],
    priority: 95,
    heat: 'none',
    style: 'easy',
  },
  {
    title: 'Sausage & broccoli pasta',
    notes: 'Brown chicken sausage, toss with spiral or macaroni pasta, broccoli, and garlic marinara or Rosatella. Parmesan on top.',
    uses: ['chicken-sausage', 'broccoli', 'spiral-pasta', 'garlic-marinara', 'rosatella'],
    needsShopping: [],
    priority: 92,
    heat: 'none',
    style: 'pasta',
  },
  {
    title: 'Pork belly fried rice',
    notes: 'Dice pork belly with leftover rice, eggs, onion, soy + sesame oil. Fold in any limp broccoli. Keep the wok mild; spicy garlic crunch on the side for Drew.',
    uses: ['pork-belly', 'rice', 'eggs', 'onions', 'broccoli'],
    needsShopping: [],
    priority: 88,
    heat: 'optional-side',
    style: 'asian',
  },
  {
    title: 'Mash-topped sausage bake',
    notes: 'Sauté sausage + peppers, spread in a pan, top with leftover mashed potatoes, broil until golden.',
    uses: ['chicken-sausage', 'mashed-potatoes', 'bell-peppers', 'mexican-cheese'],
    needsShopping: [],
    priority: 80,
    heat: 'none',
    style: 'easy',
  },
  {
    title: 'Tofu udon bowl',
    notes: 'Pan-sear tofu, simmer udon in dashi with seaweed and veggies. Soft Asian weeknight bowl — no chili in the broth.',
    uses: ['tofu', 'udon', 'dashi', 'seaweed', 'onions'],
    needsShopping: ['green onion (optional)', 'fresh ginger (optional)'],
    priority: 70,
    heat: 'none',
    style: 'asian',
  },
  {
    title: 'Garlic marinara pasta night',
    notes: 'Easy shared pasta with garlic marinara or Rosatella, Parmesan, and a romaine salad. Annie- and Drew-friendly.',
    uses: ['macaroni', 'garlic-marinara', 'rosatella', 'romaine', 'croutons'],
    needsShopping: [],
    priority: 68,
    heat: 'none',
    style: 'pasta',
  },
  {
    title: 'Pepper & cheese quesadillas',
    notes: 'Sauté peppers and onion, melt Mexican cheese in tortillas. Salsa verde on the side; salad with romaine. Mild — Cholula for Drew if he wants.',
    uses: ['tortillas', 'bell-peppers', 'mexican-cheese', 'salsa-verde', 'romaine', 'onions'],
    needsShopping: [],
    priority: 48,
    heat: 'optional-side',
    style: 'mexican',
  },
  {
    title: 'Salmon with rice & salad',
    notes: 'Thaw salmon, roast or pan-sear. Serve with rice and a quick romaine salad (ranch or Caesar).',
    uses: ['salmon', 'rice', 'romaine', 'croutons'],
    needsShopping: ['lemon (optional)'],
    priority: 42,
    heat: 'none',
    style: 'easy',
  },
  {
    title: 'Spam musubi night',
    notes: 'Fry Spam, pack with rice and seaweed using the musubi shaper. Easy pantry dinner.',
    uses: ['spam', 'rice', 'seaweed'],
    needsShopping: [],
    priority: 36,
    heat: 'none',
    style: 'asian',
  },
  {
    title: 'Alfredo pasta with chicken',
    notes: 'Thaw chicken breast, slice, and toss with pasta and alfredo. Broccoli if any remains.',
    uses: ['chicken-breast', 'macaroni', 'alfredo', 'broccoli'],
    needsShopping: [],
    priority: 40,
    heat: 'none',
    style: 'pasta',
  },
  {
    title: 'Lamb roll stir-fry',
    notes: 'Quick-sear thin lamb rolls with onion and peppers over rice. Season mild; chili flakes optional for Drew.',
    uses: ['lamb-rolls', 'onions', 'bell-peppers', 'rice'],
    needsShopping: [],
    priority: 34,
    heat: 'optional-side',
    style: 'asian',
  },
  {
    title: 'Tuna pasta bake',
    notes: 'Mix tuna with pasta, a little evaporated milk or marinara, cheese on top. Bake until bubbly.',
    uses: ['tuna', 'macaroni', 'evap-milk', 'cheddar-slices', 'breadcrumbs'],
    needsShopping: [],
    priority: 32,
    heat: 'none',
    style: 'pasta',
  },
  {
    title: 'Steak night + peppers',
    notes: 'Thaw a couple steaks, sear with steak weight/thermometer. Bell peppers and onions as a simple side. Steak blend seasoning — keep rub mild.',
    uses: ['steaks', 'bell-peppers', 'onions'],
    needsShopping: [],
    priority: 28,
    heat: 'none',
    style: 'easy',
  },
  {
    title: 'Nuggets & leftover mash board',
    notes: 'Air-fry or bake nuggets. Reheat mash, add romaine salad. Low-effort reset night.',
    uses: ['nuggets', 'mashed-potatoes', 'romaine'],
    needsShopping: [],
    priority: 55,
    heat: 'none',
    style: 'easy',
  },
  {
    title: 'Turkey & stuffing lunch',
    notes: 'Reheat leftover turkey & stuffing. Easy grab lunch — great for Drew tomorrow.',
    uses: ['turkey-stuffing'],
    needsShopping: [],
    priority: 90,
    heat: 'none',
    style: 'easy',
    mealType: 'lunch',
    forWhom: 'drew',
  },
]

function availableIds(inventory: InventoryItem[]): Set<string> {
  return new Set(inventory.map((i) => i.id))
}

const STYLE_BIAS: Record<MealIdea['style'], number> = {
  asian: 8,
  pasta: 8,
  easy: 6,
  mexican: 2, // more Drew — still fine shared, mild
  sandwich: 1,
  other: 0,
}

export function scoreIdea(idea: MealIdea, invIds: Set<string>): number {
  if (idea.heat === 'spicy') return -1 // never auto-suggest spicy shared dinners
  const have = idea.uses.filter((id) => invIds.has(id)).length
  if (have === 0) return -1
  const coverage = have / idea.uses.length
  return idea.priority * coverage + have * 2 + STYLE_BIAS[idea.style]
}

export function suggestWeek(
  inventory: InventoryItem[],
  weekStart: string,
  existingDinners: PlannedMeal[] = [],
): PlannedMeal[] {
  const invIds = availableIds(inventory)
  const dinnerIdeas = MEAL_IDEAS.filter((i) => (i.mealType ?? 'dinner') === 'dinner')
  const ranked = [...dinnerIdeas]
    .map((idea) => ({ idea, score: scoreIdea(idea, invIds) }))
    .filter((r) => r.score > 0)
    .sort((a, b) => b.score - a.score)

  const days = weekDays(weekStart)
  const usedTitles = new Set(existingDinners.map((m) => m.title))
  const usedItemPressure = new Map<string, number>()
  const useSoonIds = new Set(
    inventory.filter((i) => i.urgency === 'use-soon' || i.urgency === 'this-week').map((i) => i.id),
  )

  for (const meal of existingDinners) {
    meal.usesItemIds.forEach((id) => {
      usedItemPressure.set(id, (usedItemPressure.get(id) ?? 0) + 1)
    })
  }

  const plan: PlannedMeal[] = []

  for (const day of days) {
    const already = existingDinners.find((m) => m.day === day && m.mealType === 'dinner')
    if (already) {
      plan.push(normalizeMeal(already))
      continue
    }

    let best: MealIdea | null = null
    let bestScore = -Infinity

    for (const { idea, score } of ranked) {
      if (usedTitles.has(idea.title)) continue
      const pressure = idea.uses.reduce((sum, id) => {
        const times = usedItemPressure.get(id) ?? 0
        const weight = useSoonIds.has(id) ? 18 : 8
        return sum + times * weight
      }, 0)
      const adjusted = score - pressure
      if (adjusted > bestScore) {
        bestScore = adjusted
        best = idea
      }
    }

    const chosen = best ?? ranked[0]?.idea ?? dinnerIdeas[0]
    usedTitles.add(chosen.title)
    chosen.uses.forEach((id) => {
      usedItemPressure.set(id, (usedItemPressure.get(id) ?? 0) + 1)
    })

    plan.push({
      id: `dinner-${day}`,
      day,
      mealType: 'dinner',
      forWhom: 'both',
      title: chosen.title,
      notes: chosen.notes,
      usesItemIds: chosen.uses.filter((id) => invIds.has(id)),
      needsShopping: [...chosen.needsShopping],
    })
  }

  return plan
}

/** Suggest Drew’s lunch from turkey & stuffing leftovers when available. */
export function suggestTurkeyLunch(
  inventory: InventoryItem[],
  weekStart: string,
  existing: PlannedMeal[],
): PlannedMeal | null {
  const turkey = inventory.find((i) => i.id === 'turkey-stuffing')
  if (!turkey) return null
  const lunchDay = addDays(weekStart, 1) // Tuesday of the week, or use tomorrow relative to today
  // Prefer tomorrow if it falls in this week; else first open lunch day
  const today = new Date()
  const todayIso = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`
  const tomorrow = addDays(todayIso, 1)
  const days = weekDays(weekStart)
  const target = days.includes(tomorrow) ? tomorrow : lunchDay

  const already = existing.some(
    (m) => m.day === target && m.mealType === 'lunch' && m.usesItemIds.includes('turkey-stuffing'),
  )
  if (already) return null

  return {
    id: `lunch-${target}-turkey`,
    day: target,
    mealType: 'lunch',
    forWhom: 'drew',
    title: 'Turkey & stuffing leftovers',
    notes: 'Reheat leftover turkey & stuffing — Drew’s lunch.',
    usesItemIds: ['turkey-stuffing'],
    needsShopping: [],
  }
}

export function normalizeMeal(meal: PlannedMeal): PlannedMeal {
  return {
    ...meal,
    mealType: meal.mealType ?? 'dinner',
    forWhom: meal.forWhom ?? 'both',
    usesItemIds: meal.usesItemIds ?? [],
    needsShopping: meal.needsShopping ?? [],
    notes: meal.notes ?? '',
  }
}

export function shoppingGaps(plan: PlannedMeal[]): { name: string; forMeals: string[] }[] {
  const map = new Map<string, string[]>()
  for (const meal of plan) {
    for (const need of meal.needsShopping) {
      const key = need.trim()
      if (!key) continue
      const list = map.get(key) ?? []
      list.push(meal.title)
      map.set(key, list)
    }
  }
  return [...map.entries()].map(([name, forMeals]) => ({ name, forMeals }))
}

export function mealLabel(meal: PlannedMeal): string {
  if (meal.mealType === 'lunch') {
    if (meal.forWhom === 'drew') return 'Drew’s lunch'
    if (meal.forWhom === 'annie') return 'Annie’s lunch'
    return 'Lunch'
  }
  return 'Dinner'
}
