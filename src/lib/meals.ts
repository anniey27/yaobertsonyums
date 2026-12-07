import { weekDays } from './dates'
import type { InventoryItem, PlannedMeal } from '../types'

export type MealIdea = {
  title: string
  notes: string
  uses: string[] // inventory item ids
  needsShopping: string[]
  priority: number // higher = more urgent use-soon coverage
}

/**
 * Dinner ideas that lean on Annie's seeded inventory,
 * prioritizing pork belly, broccoli, chicken sausage, mashed potatoes.
 */
export const MEAL_IDEAS: MealIdea[] = [
  {
    title: 'Crispy pork belly + broccoli',
    notes: 'Sear the precooked TJ pork belly until the edges crisp; steam or stir-fry broccoli with garlic. Rice on the side.',
    uses: ['pork-belly', 'broccoli', 'rice', 'onions'],
    needsShopping: [],
    priority: 100,
  },
  {
    title: 'Chicken sausage skillet with peppers & mash',
    notes: 'Slice sausage and sauté with bell peppers and onion. Warm leftover mashed potatoes as the base or side.',
    uses: ['chicken-sausage', 'bell-peppers', 'mashed-potatoes', 'onions'],
    needsShopping: [],
    priority: 95,
  },
  {
    title: 'Sausage & broccoli pasta',
    notes: 'Brown chicken sausage, toss with spiral or macaroni pasta, broccoli, and garlic marinara or Rosatella.',
    uses: ['chicken-sausage', 'broccoli', 'spiral-pasta', 'garlic-marinara', 'rosatella'],
    needsShopping: [],
    priority: 90,
  },
  {
    title: 'Pork belly fried rice',
    notes: 'Dice pork belly with leftover rice, eggs, onion, and a splash of soy. Fold in any limp broccoli.',
    uses: ['pork-belly', 'rice', 'eggs', 'onions', 'broccoli'],
    needsShopping: [],
    priority: 88,
  },
  {
    title: 'Mash-topped sausage bake',
    notes: 'Sauté sausage + peppers, spread in a pan, top with leftover mashed potatoes, broil until golden.',
    uses: ['chicken-sausage', 'mashed-potatoes', 'bell-peppers', 'mexican-cheese'],
    needsShopping: [],
    priority: 85,
  },
  {
    title: 'Tofu udon bowl',
    notes: 'Pan-sear tofu, simmer udon in dashi with seaweed and veggies. Soft, cozy weeknight bowl.',
    uses: ['tofu', 'udon', 'dashi', 'seaweed', 'onions'],
    needsShopping: ['green onion (optional)', 'fresh ginger (optional)'],
    priority: 50,
  },
  {
    title: 'Pepper & cheese quesadillas',
    notes: 'Sauté peppers and onion, melt Mexican cheese in tortillas. Salsa verde on the side; salad with romaine.',
    uses: ['tortillas', 'bell-peppers', 'mexican-cheese', 'salsa-verde', 'romaine', 'onions'],
    needsShopping: [],
    priority: 45,
  },
  {
    title: 'Salmon with rice & salad',
    notes: 'Thaw salmon, roast or pan-sear. Serve with rice and a quick romaine salad with croutons.',
    uses: ['salmon', 'rice', 'romaine', 'croutons'],
    needsShopping: ['lemon (optional)', 'dressing if needed'],
    priority: 40,
  },
  {
    title: 'Spam musubi night',
    notes: 'Fry Spam, pack with rice and seaweed. Easy freezer-adjacent pantry dinner.',
    uses: ['spam', 'rice', 'seaweed'],
    needsShopping: [],
    priority: 30,
  },
  {
    title: 'Alfredo pasta with chicken',
    notes: 'Thaw chicken breast, slice, and toss with pasta and alfredo. Broccoli if any remains.',
    uses: ['chicken-breast', 'macaroni', 'alfredo', 'broccoli'],
    needsShopping: [],
    priority: 35,
  },
  {
    title: 'Lamb roll stir-fry',
    notes: 'Quick-sear thin lamb rolls with onion and peppers over rice. Fast after a thaw.',
    uses: ['lamb-rolls', 'onions', 'bell-peppers', 'rice'],
    needsShopping: [],
    priority: 32,
  },
  {
    title: 'Tuna pasta bake',
    notes: 'Mix tuna with pasta, a little evaporated milk or marinara, cheese on top. Bake until bubbly.',
    uses: ['tuna', 'macaroni', 'evap-milk', 'cheddar-slices', 'breadcrumbs'],
    needsShopping: [],
    priority: 28,
  },
  {
    title: 'Steak night + peppers',
    notes: 'Thaw a couple steaks, sear hard. Bell peppers and onions as a simple side.',
    uses: ['steaks', 'bell-peppers', 'onions'],
    needsShopping: [],
    priority: 25,
  },
  {
    title: 'Nuggets & leftover mash board',
    notes: 'Air-fry or bake nuggets. Reheat mash, add romaine salad. Low-effort reset night.',
    uses: ['nuggets', 'mashed-potatoes', 'romaine'],
    needsShopping: [],
    priority: 55,
  },
]

function availableIds(inventory: InventoryItem[]): Set<string> {
  return new Set(inventory.map((i) => i.id))
}

export function scoreIdea(idea: MealIdea, invIds: Set<string>): number {
  const have = idea.uses.filter((id) => invIds.has(id)).length
  if (have === 0) return -1
  const coverage = have / idea.uses.length
  return idea.priority * coverage + have * 2
}

export function suggestWeek(
  inventory: InventoryItem[],
  weekStart: string,
  existing: PlannedMeal[] = [],
): PlannedMeal[] {
  const invIds = availableIds(inventory)
  const ranked = [...MEAL_IDEAS]
    .map((idea) => ({ idea, score: scoreIdea(idea, invIds) }))
    .filter((r) => r.score > 0)
    .sort((a, b) => b.score - a.score)

  const days = weekDays(weekStart)
  const usedTitles = new Set(existing.map((m) => m.title))
  const usedItemPressure = new Map<string, number>()
  const useSoonIds = new Set(
    inventory.filter((i) => i.urgency === 'use-soon' || i.urgency === 'this-week').map((i) => i.id),
  )

  for (const meal of existing) {
    meal.usesItemIds.forEach((id) => {
      usedItemPressure.set(id, (usedItemPressure.get(id) ?? 0) + 1)
    })
  }

  const plan: PlannedMeal[] = []

  for (const day of days) {
    const already = existing.find((m) => m.day === day)
    if (already) {
      plan.push(already)
      continue
    }

    let best: MealIdea | null = null
    let bestScore = -Infinity

    for (const { idea, score } of ranked) {
      if (usedTitles.has(idea.title)) continue
      const pressure = idea.uses.reduce((sum, id) => {
        const times = usedItemPressure.get(id) ?? 0
        // Stronger penalty when reusing urgent items after the first appearance
        const weight = useSoonIds.has(id) ? 18 : 8
        return sum + times * weight
      }, 0)
      const adjusted = score - pressure
      if (adjusted > bestScore) {
        bestScore = adjusted
        best = idea
      }
    }

    const chosen = best ?? ranked[0]?.idea ?? MEAL_IDEAS[0]
    usedTitles.add(chosen.title)
    chosen.uses.forEach((id) => {
      usedItemPressure.set(id, (usedItemPressure.get(id) ?? 0) + 1)
    })

    plan.push({
      id: `meal-${day}`,
      day,
      title: chosen.title,
      notes: chosen.notes,
      usesItemIds: chosen.uses.filter((id) => invIds.has(id)),
      needsShopping: [...chosen.needsShopping],
    })
  }

  return plan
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
