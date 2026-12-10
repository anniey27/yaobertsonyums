import { weekDays } from './dates'
import { SEED_RECIPES } from '../data/recipes'
import { asCookSteps, stepLines } from './recipeFormat'
import type {
  CookBy,
  CookStep,
  HeatLevel,
  InventoryItem,
  MealFor,
  MealStyle,
  MealType,
  PlannedMeal,
  PreferenceProfile,
  Recipe,
  RecipeEquipmentNeed,
  RecipeIngredient,
  SlotKind,
} from '../types'

export type RankedMealOption = Recipe & {
  score: number
  haveCount: number
  missingRequired: string[]
  missingOptional: string[]
  coverage: number
  reasons: string[]
  fromLeftover?: boolean
}

const STYLE_BIAS: Record<Recipe['style'], number> = {
  asian: 8,
  pasta: 8,
  easy: 6,
  mexican: 3,
  sandwich: 2,
  other: 0,
}

function availableIds(inventory: InventoryItem[]): Set<string> {
  return new Set(inventory.map((i) => i.id))
}

/** Inventory ids already claimed by planned cook slots (not TBD / dine-out). */
export function reservedItemIds(
  plan: PlannedMeal[],
  exceptMealId?: string,
): Set<string> {
  const reserved = new Set<string>()
  for (const meal of plan) {
    if (exceptMealId && meal.id === exceptMealId) continue
    if (meal.slotKind !== 'meal') continue
    for (const id of meal.usesItemIds ?? []) reserved.add(id)
  }
  return reserved
}

export type ItemReservation = {
  itemId: string
  mealId: string
  day: string
  title: string
}

/** Map inventory id → which planned meal reserved it. */
export function reservationsByItemId(
  plan: PlannedMeal[],
  exceptMealId?: string,
): Map<string, ItemReservation> {
  const map = new Map<string, ItemReservation>()
  for (const meal of plan) {
    if (exceptMealId && meal.id === exceptMealId) continue
    if (meal.slotKind !== 'meal') continue
    for (const id of meal.usesItemIds ?? []) {
      if (!map.has(id)) {
        map.set(id, { itemId: id, mealId: meal.id, day: meal.day, title: meal.title })
      }
    }
  }
  return map
}

/** Inventory still free for meal suggestions (excludes items reserved by the week plan). */
export function inventoryAvailableForPlanning(
  inventory: InventoryItem[],
  plan: PlannedMeal[],
  exceptMealId?: string,
): InventoryItem[] {
  const reserved = reservedItemIds(plan, exceptMealId)
  if (reserved.size === 0) return inventory
  return inventory.filter((i) => !reserved.has(i.id))
}

/** Half / splash / partial — stay in kitchen; full packs are removed on assign. */
export function isPartialIngredientUse(ing: Pick<RecipeIngredient, 'amount' | 'optional'>): boolean {
  if (ing.optional) return true
  const amount = (ing.amount ?? '').toLowerCase().trim()
  if (!amount) return false
  if (/partial|splash|dash|pinch|drizzle|to taste|\bknob\b|pat of/.test(amount)) return true
  // tsp-scale seasonings — not a pantry clear-out
  if (/\b\d+\s*(tsp|teaspoons?)\b/.test(amount) && !/\b(tbsp|tablespoons?|cup)/.test(amount)) return true
  // "½ onion" / "half a head" — but not "1½ cups" or "1–1½ cups"
  if (/\d\s*½|\d½|\d\s*-\s*\d|\d\s*–\s*\d/.test(amount)) return false
  if (/(?:^|[^0-9])(?:½|1\s*\/\s*2|half)(?=\s|,|$)/.test(amount)) return true
  return false
}

export type ConsumeResult = {
  inventory: InventoryItem[]
  consumedItems: InventoryItem[]
  usesItemIds: string[]
  partialItemIds: string[]
}

/**
 * Remove fully-used inventory rows for a recipe. Partial / half / optional lines stay put
 * (noted in partialItemIds). Caller should restore `consumedItems` if the meal is cleared.
 */
export function consumeInventoryForOption(
  inventory: InventoryItem[],
  ingredients: RecipeIngredient[],
): ConsumeResult {
  const byId = new Map(inventory.map((i) => [i.id, i]))
  const removeIds = new Set<string>()
  const partialIds = new Set<string>()
  const uses = new Set<string>()

  for (const ing of ingredients) {
    if (!ing.inventoryId) continue
    if (!byId.has(ing.inventoryId)) continue
    uses.add(ing.inventoryId)
    if (isPartialIngredientUse(ing)) partialIds.add(ing.inventoryId)
    else removeIds.add(ing.inventoryId)
  }

  // If the same item appears as both full and partial, full use wins (remove).
  for (const id of removeIds) partialIds.delete(id)

  const consumedItems = [...removeIds]
    .map((id) => byId.get(id))
    .filter((i): i is InventoryItem => !!i)
    .map((i) => ({ ...i }))

  const nextInventory = inventory
    .filter((i) => !removeIds.has(i.id))
    .map((i) => {
      if (!partialIds.has(i.id)) return i
      const tag = '[partial use planned]'
      if (i.notes?.includes(tag)) return i
      return {
        ...i,
        notes: i.notes ? `${i.notes} ${tag}` : tag,
      }
    })

  return {
    inventory: nextInventory,
    consumedItems,
    usesItemIds: [...uses],
    partialItemIds: [...partialIds],
  }
}

export function restoreConsumedItems(
  inventory: InventoryItem[],
  meal: PlannedMeal,
): InventoryItem[] {
  const existing = new Set(inventory.map((i) => i.id))
  const restored = (meal.consumedItems ?? [])
    .filter((i) => !existing.has(i.id))
    .map((i) => ({ ...i }))
  if (!restored.length && !(meal.partialItemIds ?? []).length) return inventory

  const partial = new Set(meal.partialItemIds ?? [])
  const cleaned = inventory.map((i) => {
    if (!partial.has(i.id) || !i.notes?.includes('[partial use planned]')) return i
    return {
      ...i,
      notes: i.notes
        .replace(/\s*\[partial use planned\]/g, '')
        .trim() || undefined,
    }
  })
  return [...restored, ...cleaned]
}

function compareMeals(a: PlannedMeal, b: PlannedMeal): number {
  const day = a.day.localeCompare(b.day)
  if (day !== 0) return day
  if (a.mealType === b.mealType) return a.forWhom.localeCompare(b.forWhom)
  return a.mealType === 'lunch' ? -1 : 1
}

/**
 * Put a meal in the plan. A slot (day + meal type + who it's for) holds one thing, so a new
 * cook, TBD or dine-out replaces whatever was there and gives its ingredients back to the kitchen.
 */
export function placeMealInPlan(
  inventory: InventoryItem[],
  weekPlan: PlannedMeal[],
  meal: PlannedMeal,
): { inventory: InventoryItem[]; weekPlan: PlannedMeal[] } {
  const others = weekPlan.filter((m) => m.id !== meal.id)
  const replaced = others.filter(
    (m) => m.day === meal.day && m.mealType === meal.mealType && m.forWhom === meal.forWhom,
  )
  const kept = others.filter((m) => !replaced.includes(m))

  let nextInventory = replaced.reduce((inv, old) => restoreConsumedItems(inv, old), inventory)
  if (meal.slotKind === 'meal') {
    const drop = new Set((meal.consumedItems ?? []).map((i) => i.id))
    nextInventory = nextInventory.filter((i) => !drop.has(i.id))
    const partial = new Set(meal.partialItemIds ?? [])
    if (partial.size) {
      nextInventory = nextInventory.map((i) => {
        if (!partial.has(i.id)) return i
        const tag = '[partial use planned]'
        if (i.notes?.includes(tag)) return i
        return { ...i, notes: i.notes ? `${i.notes} ${tag}` : tag }
      })
    }
  }

  return { inventory: nextInventory, weekPlan: [...kept, meal].sort(compareMeals) }
}

function inventoryNameSet(inventory: InventoryItem[]): string[] {
  return inventory.map((i) => i.name.toLowerCase())
}

function ingredientInInventory(
  ing: { name: string; inventoryId?: string },
  invIds: Set<string>,
  names: string[],
): boolean {
  if (ing.inventoryId && invIds.has(ing.inventoryId)) return true
  const n = ing.name.toLowerCase()
  return names.some((x) => x.includes(n) || n.includes(x) || n.split(' ').some((w) => w.length > 3 && x.includes(w)))
}

export function allRecipes(custom: Recipe[] = []): Recipe[] {
  const byKey = new Map<string, Recipe>()
  for (const r of SEED_RECIPES) byKey.set(r.key, r)
  for (const r of custom) byKey.set(r.key || r.id, r)
  return [...byKey.values()]
}

export function scoreRecipe(
  recipe: Recipe,
  inventory: InventoryItem[],
  prefs?: PreferenceProfile,
  favoriteIds: string[] = [],
): RankedMealOption | null {
  if (recipe.heat === 'spicy') return null
  const invIds = availableIds(inventory)
  const names = inventoryNameSet(inventory)

  const required = recipe.ingredients.filter((i) => !i.optional)
  const optional = recipe.ingredients.filter((i) => i.optional)

  const haveReq = required.filter((i) => ingredientInInventory(i, invIds, names))
  const missingRequired = required
    .filter((i) => !ingredientInInventory(i, invIds, names))
    .map((i) => i.name)
  const missingOptional = optional
    .filter((i) => !ingredientInInventory(i, invIds, names))
    .map((i) => i.name)

  // Need at least one required ingredient on hand (or leftover-driven)
  if (haveReq.length === 0 && required.length > 0) return null
  // Don't show if missing more than half of required (unless it's a user-added recipe)
  if (required.length > 0 && missingRequired.length > Math.ceil(required.length / 2) && recipe.source === 'seed') {
    return null
  }

  const coverage = required.length === 0 ? 1 : haveReq.length / required.length
  let score = recipe.priority * coverage + haveReq.length * 2 + STYLE_BIAS[recipe.style]

  const useSoonHit = haveReq.filter((ing) => {
    const id = ing.inventoryId
    if (!id) return false
    const item = inventory.find((i) => i.id === id)
    return item && (item.urgency === 'use-soon' || item.urgency === 'this-week' || item.isLeftover)
  })
  score += useSoonHit.length * 12

  if (favoriteIds.includes(recipe.id) || favoriteIds.includes(recipe.key)) score += 25
  if (prefs?.annie.dislikes.toLowerCase().includes('spicy') && recipe.heat === 'none') score += 3
  if (missingRequired.length === 0) score += 10
  else score -= missingRequired.length * 8

  const reasons: string[] = []
  if (favoriteIds.includes(recipe.id) || favoriteIds.includes(recipe.key)) reasons.push('favorite')
  if (useSoonHit.length) reasons.push('uses soon-to-spoil / leftovers')
  if (missingRequired.length) reasons.push(`need: ${missingRequired.join(', ')}`)
  else reasons.push('you have the essentials')
  if (recipe.heat === 'optional-side') reasons.push('mild for Annie; heat on the side for Drew')
  if (recipe.mealType === 'lunch') reasons.push('works as lunch')

  return {
    ...recipe,
    score,
    haveCount: haveReq.length,
    missingRequired,
    missingOptional,
    coverage,
    reasons,
    // keep ingredients; ranked option is a Recipe
  }
}

/** Reheat cook page for a leftover inventory row (works even after assign consumes it). */
export function buildLeftoverReheatRecipe(
  item: Pick<
    InventoryItem,
    'id' | 'name' | 'quantity' | 'notes' | 'urgency' | 'leftoverFromMeal' | 'leftoverFromDay'
  >,
): Recipe {
  return {
    id: `leftover-${item.id}`,
    key: `leftover-${item.id}`,
    title: `Reheat: ${item.name}`,
    notes: item.leftoverFromMeal
      ? `From ${item.leftoverFromMeal}${item.leftoverFromDay ? ` (${item.leftoverFromDay.slice(5)})` : ''}`
      : item.notes || '',
    intro: `Reheat ${item.name} until hot through.`,
    servings: item.quantity || '1–2',
    onePot: true,
    equipment: [
      { name: 'Microwave dish or skillet', purpose: 'Even reheat' },
      { name: 'Lid or plate cover', purpose: 'Trap steam' },
    ],
    ingredients: [{ name: item.name, amount: item.quantity || '1 portion', inventoryId: item.id }],
    steps: [
      {
        instruction: `Pull ${item.name} from the fridge. Transfer to a microwave-safe dish or skillet.`,
        minutes: 1,
      },
      {
        instruction: 'If dry, splash water or stock. Cover loosely.',
        minutes: 1,
        tip: 'Steam keeps leftovers from drying out.',
      },
      {
        instruction:
          'Reheat in bursts (microwave 45–60s, stir, repeat) or warm in a pan over medium, stirring.',
        minutes: 4,
        doneness: 'Steaming hot throughout — 165°F if checking.',
      },
      {
        instruction: 'Taste and plate. Chili on the side only if Drew wants it.',
        minutes: 1,
      },
    ],
    serve: 'Hot plate or lunchbox.',
    variations: ['Crisp in a skillet.', 'Quesadilla with cheese for Drew.'],
    minutes: 8,
    priority: item.urgency === 'use-soon' ? 96 : 70,
    heat: 'none',
    style: 'easy',
    mealType: 'lunch',
    source: 'leftover',
  }
}

/** Leftover inventory rows become quick cook options. */
function leftoverOptions(inventory: InventoryItem[]): RankedMealOption[] {
  return inventory
    .filter((i) => i.isLeftover || /leftover/i.test(i.name))
    .map((item) => {
      const recipe = buildLeftoverReheatRecipe(item)
      return {
        ...recipe,
        score: item.urgency === 'use-soon' ? 110 : 75,
        haveCount: 1,
        missingRequired: [] as string[],
        missingOptional: [] as string[],
        coverage: 1,
        reasons: ['leftover on hand', item.leftoverFromMeal ? `from ${item.leftoverFromMeal}` : 'logged leftover'],
        fromLeftover: true,
      }
    })
}

export function isLeftoverReheatMeal(meal: PlannedMeal): boolean {
  const id = meal.recipeId || meal.ideaKey || ''
  return id.startsWith('leftover-') || /^reheat:/i.test(meal.title)
}

export const OPTIONS_BATCH = 6

/**
 * True when every required inventory-linked ingredient is still on hand.
 * Used to drop meal cards after Manual dinner / Assign consumes those items.
 */
export function optionUsesAvailableInventory(
  option: Pick<Recipe, 'ingredients'>,
  inventory: InventoryItem[],
): boolean {
  const invIds = availableIds(inventory)
  const names = inventoryNameSet(inventory)
  const required = option.ingredients.filter((i) => !i.optional)
  if (required.length === 0) return true
  // Must still have at least one required item, and no inventory-linked required item may be gone
  let haveLinked = 0
  let linkedRequired = 0
  for (const ing of required) {
    if (ing.inventoryId) {
      linkedRequired += 1
      if (!invIds.has(ing.inventoryId)) return false
      haveLinked += 1
    } else if (ingredientInInventory(ing, invIds, names)) {
      haveLinked += 1
    }
  }
  if (linkedRequired > 0) return true
  return haveLinked > 0 || required.every((i) => ingredientInInventory(i, invIds, names))
}

export function listMealOptions(
  inventory: InventoryItem[],
  prefs?: PreferenceProfile,
  recipes: Recipe[] = [],
  favorites: string[] = [],
  opts?: { includeStretch?: boolean },
): RankedMealOption[] {
  const library = allRecipes(recipes)
  const scored = library
    .map((recipe) => {
      if (opts?.includeStretch) {
        // Stretch: temporarily treat seed recipes as custom so missing-half filter won't drop them
        return scoreRecipe({ ...recipe, source: recipe.source === 'seed' ? 'stretch' : recipe.source }, inventory, prefs, favorites)
      }
      return scoreRecipe(recipe, inventory, prefs, favorites)
    })
    .filter((x): x is RankedMealOption => !!x && x.score > 0)
    .map((opt) => {
      // restore original source label on stretch passes
      const original = library.find((r) => r.id === opt.id || r.key === opt.key)
      return original ? { ...opt, source: original.source } : opt
    })

  const leftovers = leftoverOptions(inventory)
  // Prefer leftover-specific cards; de-dupe turkey lunch if leftover card exists
  const leftoverIds = new Set(leftovers.flatMap((l) => l.ingredients.map((i) => i.inventoryId).filter(Boolean)))
  const filtered = scored.filter((s) => {
    if (s.key === 'turkey-lunch' && leftoverIds.has('turkey-stuffing')) return false
    return true
  })

  return [...leftovers, ...filtered].sort((a, b) => b.score - a.score)
}

const PROTEIN_IDS = [
  'pork-belly',
  'chicken-sausage',
  'tofu',
  'salmon',
  'ground-beef',
  'chicken-breast',
  'lamb-rolls',
  'steaks',
  'tuna',
  'spam',
  'nuggets',
  'turkey-deli',
  'turkey-stuffing',
]
const VEG_IDS = ['broccoli', 'bell-peppers', 'onions', 'romaine', 'seaweed']
const CARB_IDS = ['rice', 'spiral-pasta', 'macaroni', 'udon', 'tortillas', 'mashed-potatoes', 'bagels']

function pickRotating<T>(items: T[], round: number, offset: number): T | undefined {
  if (!items.length) return undefined
  return items[(round + offset) % items.length]
}

/** Fresh kitchen-combo meals when the library batch is exhausted — mild shared defaults. */
export function improviseMealBatch(
  inventory: InventoryItem[],
  round: number,
  excludeIds: Set<string>,
  count: number = OPTIONS_BATCH,
): RankedMealOption[] {
  const byId = new Map(inventory.map((i) => [i.id, i]))
  const proteins = PROTEIN_IDS.map((id) => byId.get(id)).filter(Boolean) as InventoryItem[]
  const vegs = VEG_IDS.map((id) => byId.get(id)).filter(Boolean) as InventoryItem[]
  const carbs = CARB_IDS.map((id) => byId.get(id)).filter(Boolean) as InventoryItem[]
  if (proteins.length === 0 && vegs.length === 0) return []

  const out: RankedMealOption[] = []
  for (let i = 0; i < count * 3 && out.length < count; i++) {
    const protein = pickRotating(proteins, round, i)
    const veg = pickRotating(vegs, round, i + 1)
    const carb = pickRotating(carbs, round, i + 2)
    if (!protein && !veg) continue

    const parts = [protein?.name, veg?.name, carb?.name].filter(Boolean)
    const key = `improv-r${round}-${[protein?.id, veg?.id, carb?.id].filter(Boolean).join('-')}-i${i}`
    const id = `recipe-${key}`
    if (excludeIds.has(id) || out.some((o) => o.id === id)) continue

    const title =
      protein && veg && carb
        ? `${protein.name} skillet with ${veg.name} + ${carb.name}`
        : protein && carb
          ? `${protein.name} over ${carb.name}`
          : protein && veg
            ? `${protein.name} & ${veg.name} pan`
            : parts.join(' + ')

    const ingredients = [protein, veg, carb]
      .filter(Boolean)
      .map((item) => ({
        name: item!.name,
        amount: item!.quantity || 'as needed',
        inventoryId: item!.id,
      }))

    const heatSide = /pork|lamb|sausage|steak/i.test(title)
    const recipe: Recipe = {
      id,
      key,
      title,
      notes: `Improvised from what’s on hand (${parts.join(', ')}). Mild for Annie; heat on the side for Drew if you want.`,
      intro: `A fresh combo built from your kitchen: ${parts.join(', ')}. Keep seasoning simple and shared-mild — soy, garlic, salt, pepper — and park chili oil or Cholula next to Drew’s plate only.`,
      servings: '2',
      onePot: true,
      equipment: [
        { name: 'Large skillet or wok', purpose: 'Cook protein and veg together' },
        { name: 'Knife + board', purpose: 'Quick prep' },
        ...(carb ? [{ name: 'Pot or rice cooker', purpose: `Cook or reheat ${carb.name}` }] : []),
      ],
      ingredients,
      steps: [
        {
          instruction: carb
            ? `Start or reheat ${carb.name} so it’s ready when the skillet is done.`
            : 'Set out plates and a serving bowl.',
          minutes: 2,
        },
        {
          instruction: protein
            ? `Prep ${protein.name}: pat dry, slice or break up as needed, and season lightly with salt (and pepper).`
            : `Chop ${veg?.name ?? 'veg'} into bite-size pieces.`,
          minutes: 4,
          tip: 'Dry surfaces brown; wet ones steam.',
        },
        {
          instruction: protein
            ? `Heat the skillet over medium-high. Cook ${protein.name} until browned and hot through.`
            : `Warm a little olive oil in the skillet; add ${veg?.name ?? 'veg'}.`,
          minutes: 7,
          doneness: protein
            ? 'Browned edges; cooked through (165°F for poultry).'
            : 'Veg bright and just tender.',
        },
        {
          instruction: veg
            ? `Add ${veg.name}${protein ? ' to the pan' : ''}. Stir until tender-crisp and coated in the pan juices. Splash soy or a pinch of salt to taste.`
            : 'Taste and adjust salt. Keep the pan mild — no chili in the shared food.',
          minutes: 5,
          why: 'Veg stays lively if you don’t cook it to mush.',
          doneness: veg ? 'Bright color, slight bite.' : undefined,
        },
        {
          instruction: carb
            ? `Plate over ${carb.name}. Optional chili oil / Cholula only on Drew’s side.`
            : 'Plate and serve. Optional heat on the side for Drew only.',
          minutes: 2,
        },
      ],
      serve: 'Shared mild plates; spicy extras stay optional and per-bowl.',
      variations: [
        'Fold in an egg if you have extras.',
        'Leftovers → lunch box tomorrow.',
        heatSide ? 'Drew: chili crisp on the side — never stirred into Annie’s portion.' : 'Add a squeeze of lemon or vinegar for brightness without heat.',
      ],
      minutes: 22,
      priority: 50 - (round % 10),
      heat: heatSide ? 'optional-side' : 'none',
      style: carb && /pasta|udon|macaroni/i.test(carb.name)
        ? 'pasta'
        : carb && /tortilla/i.test(carb.name)
          ? 'mexican'
          : protein && /pork|tofu|spam|udon|rice/i.test(title)
            ? 'asian'
            : 'easy',
      source: 'improv',
      createdAt: new Date().toISOString().slice(0, 10),
    }

    out.push({
      ...recipe,
      score: 55 - i + (protein?.urgency === 'use-soon' ? 15 : 0),
      haveCount: ingredients.length,
      missingRequired: [],
      missingOptional: [],
      coverage: 1,
      reasons: ['improvised from inventory', 'added by Refresh'],
    })
    excludeIds.add(id)
  }
  return out
}

/** Next batch to append: unused pool options first, then improvised combos. */
export function nextOptionsBatch(
  pool: RankedMealOption[],
  inventory: InventoryItem[],
  activeIds: string[],
  declinedIds: Set<string>,
  round: number,
  batchSize: number = OPTIONS_BATCH,
): { added: RankedMealOption[]; improvised: RankedMealOption[] } {
  const blocked = new Set([...activeIds, ...declinedIds])
  const fromPool = pool.filter((o) => !blocked.has(o.id)).slice(0, batchSize)
  const improvised =
    fromPool.length < batchSize
      ? improviseMealBatch(inventory, round, new Set([...blocked, ...fromPool.map((o) => o.id)]), batchSize - fromPool.length)
      : []
  return { added: [...fromPool, ...improvised], improvised }
}

function takeAvailableOptions(
  fromPool: RankedMealOption[],
  inventory: InventoryItem[],
  blocked: Set<string>,
  count: number,
): RankedMealOption[] {
  if (count <= 0) return []
  return fromPool
    .filter((o) => !blocked.has(o.id) && optionUsesAvailableInventory(o, inventory))
    .slice(0, count)
}

/**
 * Build a fresh Meal options batch from remaining free inventory.
 * Skips the currently shown cards first so Refresh visibly regenerates; wraps only when
 * the unused pool is exhausted; then stretch + improvise.
 */
export function buildRefreshBatch(input: {
  pool: RankedMealOption[]
  stretchPool: RankedMealOption[]
  inventory: InventoryItem[]
  declinedIds: Iterable<string>
  currentIds: Iterable<string>
  round: number
  batchSize?: number
}): { added: RankedMealOption[]; improvised: RankedMealOption[] } {
  const batchSize = input.batchSize ?? OPTIONS_BATCH
  const declined = new Set(input.declinedIds)
  const current = new Set(input.currentIds)
  const blocked = new Set<string>([...declined, ...current])

  let added = takeAvailableOptions(input.pool, input.inventory, blocked, batchSize)
  for (const o of added) blocked.add(o.id)

  if (added.length < batchSize) {
    // Wrap: allow previously shown (still honor declined + free inventory)
    const wrapBlocked = new Set<string>([...declined, ...added.map((o) => o.id)])
    const wrap = takeAvailableOptions(
      input.pool,
      input.inventory,
      wrapBlocked,
      batchSize - added.length,
    )
    added = [...added, ...wrap]
    for (const o of wrap) blocked.add(o.id)
  }

  if (added.length < batchSize) {
    const stretch = takeAvailableOptions(
      input.stretchPool,
      input.inventory,
      blocked,
      batchSize - added.length,
    )
    added = [...added, ...stretch]
    for (const o of stretch) blocked.add(o.id)
  }

  let improvised: RankedMealOption[] = []
  if (added.length < batchSize) {
    improvised = improviseMealBatch(
      input.inventory,
      input.round,
      blocked,
      batchSize - added.length,
    )
    added = [...added, ...improvised]
  }

  return { added, improvised }
}

export function normalizeMeal(meal: PlannedMeal): PlannedMeal {
  const inferred: SlotKind =
    meal.slotKind ??
    (meal.title === 'TBD'
      ? 'tbd'
      : /dine out/i.test(meal.title)
        ? 'dine-out'
        : 'meal')
  return {
    ...meal,
    mealType: meal.mealType ?? 'dinner',
    forWhom: meal.forWhom ?? 'both',
    cookedBy: meal.cookedBy ?? 'either',
    usesItemIds: meal.usesItemIds ?? [],
    needsShopping: meal.needsShopping ?? [],
    notes: meal.notes ?? '',
    slotKind: inferred,
    consumedItems: meal.consumedItems,
    partialItemIds: meal.partialItemIds,
    completedAt: meal.completedAt,
  }
}

/** True when the calendar / plan can open a cook page for this slot. */
export function mealHasCookPage(meal: PlannedMeal): boolean {
  if (meal.slotKind !== 'meal') return false
  // Leftover reheats: no Cook button — just reheat, no cook page
  if (isLeftoverReheatMeal(meal)) return false
  return Boolean(meal.recipeId || meal.ideaKey || (meal.steps && meal.steps.length > 0))
}

/**
 * Cook page from a planned meal — always builds real how-to from title + ingredients,
 * never vague “cook it the usual way” filler.
 */
export function recipeFromPlannedMeal(
  meal: PlannedMeal,
  inventory: InventoryItem[] = [],
): Recipe {
  const ingredients = ingredientsFromPlannedMeal(meal, inventory)
  const rebuilt = buildManualDinnerRecipe({
    title: meal.title,
    ingredients,
    notes: meal.notes?.replace(/\s*Serves 2\.\s*/gi, ' ').trim() || undefined,
    mealType: meal.mealType,
  })
  return {
    ...rebuilt,
    id: meal.recipeId || `meal-${meal.id}`,
    key: meal.ideaKey || rebuilt.key,
    forWhom: meal.forWhom,
  }
}

export function assignOptionToDay(
  option: RankedMealOption,
  day: string,
  inventory: InventoryItem[],
  extras?: Partial<PlannedMeal>,
): PlannedMeal {
  const invIds = availableIds(inventory)
  const mealType = extras?.mealType ?? option.mealType ?? 'dinner'
  const forWhom = extras?.forWhom ?? option.forWhom ?? (mealType === 'lunch' ? 'drew' : 'both')
  return normalizeMeal({
    id: extras?.id ?? `${mealType}-${day}-${option.key}-${Date.now().toString(36).slice(-4)}`,
    day,
    mealType,
    forWhom,
    cookedBy: extras?.cookedBy ?? 'either',
    title: option.title,
    notes: option.notes,
    usesItemIds: option.ingredients
      .map((i) => i.inventoryId)
      .filter((id): id is string => !!id && invIds.has(id)),
    needsShopping: [...option.missingRequired, ...option.missingOptional.map((m) => `${m} (optional)`)],
    ideaKey: option.key,
    recipeId: option.id,
    minutes: option.minutes,
    steps: stepLines(option.steps),
    ...extras,
    slotKind: extras?.slotKind ?? 'meal',
  })
}

/** Build meal + next inventory after consuming full-use ingredients. */
export function assignOptionConsuming(
  option: RankedMealOption,
  day: string,
  inventory: InventoryItem[],
  extras?: Partial<PlannedMeal>,
): { meal: PlannedMeal; inventory: InventoryItem[] } {
  const consumed = consumeInventoryForOption(inventory, option.ingredients)
  const meal = assignOptionToDay(option, day, inventory, {
    ...extras,
    usesItemIds: consumed.usesItemIds,
    consumedItems: consumed.consumedItems,
    partialItemIds: consumed.partialItemIds,
  })
  return { meal, inventory: consumed.inventory }
}

function classifyManualIngredient(name: string): 'protein' | 'veg' | 'carb' | 'dairy' | 'sauce' | 'other' {
  const n = name.toLowerCase()
  if (/pork|chicken|beef|sausage|lamb|turkey|spam|steak|bacon|ham|tofu|salmon|tuna|fish|nugget|meat|belly/.test(n)) {
    return 'protein'
  }
  if (/sauce|paste|douban|tianmian|miso|soy|oyster|mayo|mustard|ketchup|vinegar|mirin|oil|dressing/.test(n)) {
    return 'sauce'
  }
  if (
    /rice|pasta|udon|noodle|tortilla|bagel|bread|potato|mash|stuffing|macaroni|couscous|quinoa|oat/.test(
      n,
    )
  ) {
    return 'carb'
  }
  if (/broccoli|lettuce|pepper|onion|garlic|tomato|spinach|kale|carrot|celery|cucumber|zucchini|cabbage|veg|herb|basil|cilantro|ginger|fruit|apple|berry|grape|seaweed/.test(n)) {
    return 'veg'
  }
  if (/cheese|yogurt|milk|butter|cream|egg|parmesan/.test(n)) return 'dairy'
  return 'other'
}

function defaultIngredientAmount(name: string): string {
  const n = name.toLowerCase()
  if (/pork belly/.test(n)) return '1 pack, for 2'
  if (/chicken|beef|steak|pork|sausage|spam|turkey/.test(n)) return 'enough for 2'
  if (/broccoli/.test(n)) return '1 head, florets'
  if (/mash|potato/.test(n)) return '2 servings'
  if (/rice|pasta|udon|noodle|macaroni/.test(n)) return '2 servings'
  if (/onion|garlic/.test(n)) return 'to taste'
  if (/sauce|paste|soy|oil|mirin|vinegar|mayo/.test(n)) return '1–2 tbsp'
  if (/cheese|egg/.test(n)) return 'as needed'
  return 'for 2'
}

/** Thin / vague cook pages we should rebuild from title + ingredients. */
export function isThinCookRecipe(recipe: Recipe): boolean {
  const blob = [
    recipe.intro ?? '',
    ...asCookSteps(recipe.steps).map((s) => s.instruction),
  ]
    .join(' ')
    .toLowerCase()
  if (/way you usually|gather what you need|opened from the calendar|following the linked recipe/.test(blob)) {
    return true
  }
  const steps = asCookSteps(recipe.steps)
  if ((recipe.source === 'manual' || recipe.source === 'planned') && steps.length > 0 && steps.length < 4) {
    return true
  }
  if ((recipe.source === 'manual' || recipe.source === 'planned') && !(recipe.ingredients?.length > 0)) {
    return true
  }
  return false
}

/** Recover ingredient lines from a planned meal for cook-page rebuild. */
export function ingredientsFromPlannedMeal(
  meal: PlannedMeal,
  inventory: InventoryItem[] = [],
): RecipeIngredient[] {
  const byId = new Map(inventory.map((i) => [i.id, i]))
  const out: RecipeIngredient[] = []
  const seen = new Set<string>()

  const push = (name: string, amount?: string, inventoryId?: string) => {
    const key = (inventoryId || name).toLowerCase()
    if (!name.trim() || seen.has(key)) return
    seen.add(key)
    out.push({
      name: name.trim(),
      amount: amount?.trim() || defaultIngredientAmount(name),
      inventoryId,
    })
  }

  for (const row of meal.consumedItems ?? []) {
    push(row.name, row.quantity, row.id)
  }
  for (const id of meal.usesItemIds ?? []) {
    const row = byId.get(id) || (meal.consumedItems ?? []).find((i) => i.id === id)
    if (row) push(row.name, row.quantity, row.id)
  }
  for (const id of meal.partialItemIds ?? []) {
    const row = byId.get(id)
    if (row) push(row.name, row.quantity, row.id)
  }
  for (const need of meal.needsShopping ?? []) {
    const name = need.replace(/\s*\(optional\)\s*$/i, '').trim()
    if (name) push(name)
  }
  return out
}

/**
 * Rebuild a thin/missing cook page from meal title + recovered ingredients.
 * Keeps existing id/key when provided so calendar recipeId still resolves.
 */
export function enrichCookRecipe(
  recipe: Recipe,
  meal?: PlannedMeal,
  inventory: InventoryItem[] = [],
): Recipe {
  if (!isThinCookRecipe(recipe) && recipe.ingredients?.length) return recipe
  const ingredients =
    recipe.ingredients?.length > 0
      ? recipe.ingredients
      : meal
        ? ingredientsFromPlannedMeal(meal, inventory)
        : []
  const rebuilt = buildManualDinnerRecipe({
    title: recipe.title || meal?.title || 'Dinner',
    ingredients,
    notes: (meal?.notes || recipe.notes || '').replace(/\s*Serves 2\.\s*/gi, ' ').trim() || undefined,
    mealType: recipe.mealType ?? meal?.mealType,
  })
  return {
    ...rebuilt,
    id: recipe.id || rebuilt.id,
    key: recipe.key || rebuilt.key,
  }
}

/**
 * Build a GPT-depth cook page for a Manual dinner from the title + ingredients Annie entered.
 * Same shape as seed / improv recipes: intro, equipment, timed steps, tips, serve.
 */
export function buildManualDinnerRecipe(input: {
  title: string
  ingredients: RecipeIngredient[]
  notes?: string
  mealType?: MealType
}): Recipe {
  const title = input.title.trim() || 'Dinner'
  const ingredients = input.ingredients
    .map((ing) => ({
      ...ing,
      name: ing.name.trim(),
      amount: ing.amount?.trim() || defaultIngredientAmount(ing.name),
    }))
    .filter((ing) => ing.name)

  const names = ingredients.map((i) => i.name)
  const joined = names.join(', ') || 'pantry staples'
  const proteins = names.filter((n) => classifyManualIngredient(n) === 'protein')
  const vegs = names.filter((n) => classifyManualIngredient(n) === 'veg')
  const carbs = names.filter((n) => classifyManualIngredient(n) === 'carb')
  const sauces = names.filter((n) => classifyManualIngredient(n) === 'sauce')
  const leftovers = names.filter((n) => /leftover/i.test(n))
  const heatSide = /pork|lamb|sausage|steak|spam|chili|spicy|douban/i.test(`${title} ${joined}`)

  const style: MealStyle = /pasta|udon|macaroni|noodle|alfredo|marinara/i.test(`${title} ${joined}`)
    ? 'pasta'
    : /tortilla|taco|salsa|burrito/i.test(`${title} ${joined}`)
      ? 'mexican'
      : /soy|rice|udon|tofu|spam|pork|ginger|miso|dashi|douban|tianmian/i.test(`${title} ${joined}`)
        ? 'asian'
        : /sandwich|bagel|wrap/i.test(`${title} ${joined}`)
          ? 'sandwich'
          : 'easy'

  const heat: HeatLevel = heatSide ? 'optional-side' : 'none'
  const mashCarb = carbs.find((c) => /mash|potato/i.test(c))
  const riceCarb = carbs.find((c) => /rice/i.test(c) && !/mash/i.test(c))
  const noodleCarb = carbs.find((c) => /pasta|udon|noodle|macaroni/i.test(c))
  const onePot = !mashCarb && !noodleCarb && proteins.length <= 1 && vegs.length <= 2

  const equipment: RecipeEquipmentNeed[] = [
    {
      name: onePot ? 'Large skillet' : 'Skillet + side pan',
      purpose: onePot ? 'Protein + veg together' : 'Main cook; carb or mash on the side',
    },
    { name: 'Knife + board', purpose: 'Prep' },
    { name: 'Tongs or spatula', purpose: 'Flip / toss' },
  ]
  if (riceCarb) {
    equipment.push({ name: 'Rice cooker or pot', purpose: 'Rice ready when the pan finishes' })
  }
  if (noodleCarb) {
    equipment.push({ name: 'Pasta pot + colander', purpose: 'Boil noodles; save pasta water' })
  }
  if (mashCarb || leftovers.length) {
    equipment.push({
      name: 'Covered skillet or microwave dish',
      purpose: 'Reheat mash / leftovers hot through',
    })
  }

  const proteinLabel = proteins[0] ?? 'protein'
  const vegLabel = vegs.length ? vegs.join(' + ') : 'veg'
  const sauceLabel = sauces.length ? sauces.join(' + ') : ''
  const porkBelly = /pork belly|belly/i.test(proteinLabel)
  const spam = /spam/i.test(proteinLabel)

  const steps: CookStep[] = []

  // 1) Start carbs / mash first so timing lines up
  if (riceCarb) {
    steps.push({
      instruction: `Start ${riceCarb} now (cooker or pot) so it’s ready when the skillet finishes.`,
      minutes: 2,
      tip: 'Leftover rice: loosen with a splash of water when reheating.',
    })
  } else if (noodleCarb) {
    steps.push({
      instruction: `Put a pot of salted water on for ${noodleCarb}. Drop noodles when the skillet is nearly done.`,
      minutes: 3,
      tip: 'Save ½ cup pasta water before draining.',
    })
  } else if (mashCarb) {
    steps.push({
      instruction: `Scoop ${mashCarb} into a microwave-safe dish or small pan with a splash of water or milk. Cover — you’ll reheat while the protein finishes.`,
      minutes: 2,
      why: 'Mash needs gentle steam so it doesn’t dry out.',
    })
  }

  // 2) Prep
  if (proteins.length) {
    if (porkBelly) {
      steps.push({
        instruction: `Open ${proteinLabel}. Pat dry. Slice into ½-inch strips or bite pieces so it crisps evenly.`,
        minutes: 4,
        tip: 'Dry surface = better browning.',
        doneness: 'Pieces roughly the same size.',
      })
    } else if (spam) {
      steps.push({
        instruction: `Slice ${proteinLabel} into ¼-inch slabs. Pat dry.`,
        minutes: 3,
      })
    } else {
      steps.push({
        instruction: `Prep ${proteins.join(' + ')}: pat dry, slice or break up, season lightly with salt and pepper.`,
        minutes: 4,
        tip: 'Even pieces cook at the same pace.',
      })
    }
  }

  if (vegs.length) {
    steps.push({
      instruction: /broccoli/i.test(vegLabel)
        ? `Cut ${vegLabel} into even florets. Rinse and shake dry.`
        : `Chop ${vegLabel} into bite-size pieces.`,
      minutes: 3,
      tip: /broccoli/i.test(vegLabel) ? 'Similar-size florets finish together.' : undefined,
    })
  } else if (!proteins.length) {
    steps.push({
      instruction: `Set out ${joined}. Seasonings ready: salt, pepper${sauceLabel ? `, ${sauceLabel}` : ''}.`,
      minutes: 2,
    })
  }

  // 3) Cook protein
  if (proteins.length) {
    if (porkBelly) {
      steps.push({
        instruction: `Heat a dry skillet over medium. Lay ${proteinLabel} in a single layer. Let fat render and edges brown — don’t stir for the first 2–3 minutes.`,
        minutes: 8,
        doneness: 'Edges crisp and golden; meat hot through. Spoon off excess fat if the pan pools.',
        tip: 'Medium heat renders fat without burning the sugars in the glaze.',
        why: 'Crowding steams instead of crisps.',
      })
      steps.push({
        instruction: sauceLabel
          ? `Toss with ${sauceLabel} (about 1 tbsp) or a splash of soy + pinch of sugar. Coat and cook 30–60 seconds more.`
          : `Optional glaze: splash of soy + pinch of sugar or honey. Toss 30–60 seconds until shiny.`,
        minutes: 1,
        tip: 'Keep heat moderate so the glaze doesn’t scorch.',
      })
    } else if (spam) {
      steps.push({
        instruction: `Medium skillet, light oil if needed. Fry ${proteinLabel} until both sides are deep brown.`,
        minutes: 6,
        doneness: 'Crisp edges, hot center.',
      })
    } else {
      steps.push({
        instruction: `Medium-high skillet. Add ${proteinLabel} in a single layer (oil only if the pan is dry).`,
        minutes: 1,
      })
      steps.push({
        instruction: `Cook ${proteinLabel} until browned and hot through; flip or break up as needed.`,
        minutes: 7,
        doneness: /chicken|turkey|poultry/i.test(proteinLabel)
          ? 'Opaque; 165°F in the thickest piece.'
          : /pork|beef|steak|lamb|sausage/i.test(proteinLabel)
            ? 'Browned; cooked to preferred doneness.'
            : 'Hot through with browned spots.',
        tip: 'If it smokes hard, drop the heat one notch.',
      })
    }
  } else if (leftovers.length && !mashCarb) {
    steps.push({
      instruction: `Warm ${leftovers.join(' + ')} covered with a splash of water or stock (skillet or microwave), stirring once.`,
      minutes: 5,
      doneness: 'Steaming hot through (165°F if meat).',
    })
  }

  // 4) Veg
  if (vegs.length) {
    if (/broccoli/i.test(vegLabel) && proteins.length) {
      steps.push({
        instruction: `Push protein aside or lift to a plate. Add ${vegLabel} to the pan with a splash of water; cover 2 minutes to steam, then uncover and toss until bright green and tender-crisp. Season with salt${sauceLabel ? ` or a little ${sauces[0]}` : ' or soy'}.`,
        minutes: 5,
        doneness: 'Bright green with a little bite — not olive mush.',
        tip: 'Steam-then-sear keeps broccoli juicy.',
      })
    } else if (proteins.length) {
      steps.push({
        instruction: `Add ${vegLabel}. Toss 3–5 minutes until just tender. Splash water or soy if the pan is dry.`,
        minutes: 5,
        doneness: 'Bright color, slight bite.',
      })
    } else {
      steps.push({
        instruction: `Medium skillet, light oil. Cook ${vegLabel} until tender-crisp; salt to taste${sauceLabel ? `; finish with ${sauceLabel}` : ''}.`,
        minutes: 6,
        doneness: 'Seasoned and still lively.',
      })
    }
  }

  // 5) Finish carb / mash / noodles
  if (noodleCarb) {
    steps.push({
      instruction: `Boil ${noodleCarb} to al dente. Drain (save pasta water). Toss with the skillet; loosen with pasta water if tight.`,
      minutes: 10,
      doneness: 'Noodles with a little resistance; sauce clinging.',
    })
  }
  if (mashCarb) {
    steps.push({
      instruction: `Reheat ${mashCarb} covered until steaming hot (microwave ~2 min, stirring once, or low skillet). Fluff and taste salt.`,
      minutes: 3,
      doneness: 'Hot through, creamy — not dry crust.',
    })
  }
  if (riceCarb && !proteins.length && !vegs.length) {
    steps.push({
      instruction: `Finish ${riceCarb}; season and plate.`,
      minutes: 2,
    })
  }

  steps.push({
    instruction: sauceLabel
      ? `Taste. Adjust salt or another spoon of ${sauces[0]}. Kill the heat.`
      : 'Taste. Adjust salt or a splash of soy / vinegar if it needs lift. Kill the heat.',
    minutes: 1,
  })

  steps.push({
    instruction: mashCarb
      ? `Plate ${mashCarb}, top with ${proteins.length ? proteinLabel : 'the pan'} and ${vegs.length ? vegLabel : 'sides'}. Mild shared plate; chili on the side for Drew only.`
      : riceCarb
        ? `Plate over ${riceCarb}. Mild shared plate; optional heat for Drew only.`
        : heatSide
          ? 'Plate. Optional chili oil / hot sauce for Drew only — Annie stays mild.'
          : 'Plate hot. Stash extras for lunch.',
    minutes: 2,
  })

  const minutes = Math.max(
    20,
    steps.reduce((sum, s) => sum + (s.minutes ?? 3), 0),
  )

  const slug = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 48)
  const key = `manual-${slug || 'dinner'}-${Date.now().toString(36).slice(-4)}`
  const id = `recipe-${key}`

  const mainItems = ingredients.filter((i) => {
    const c = classifyManualIngredient(i.name)
    return c === 'protein' || c === 'veg' || c === 'carb' || c === 'dairy' || /leftover/i.test(i.name)
  })
  const otherItems = ingredients.filter((i) => !mainItems.includes(i))

  return {
    id,
    key,
    title,
    notes: input.notes?.trim() || `${title} · ${joined}`,
    intro: `${title} for 2 — ${joined}. Mild shared plate; heat on the side for Drew if anyone wants it.`,
    servings: '2',
    onePot,
    equipment,
    ingredients,
    ingredientGroups: [
      ...(mainItems.length
        ? [{ heading: 'Main', items: mainItems }]
        : [{ heading: 'Ingredients', items: ingredients }]),
      ...(otherItems.length && mainItems.length
        ? [{ heading: 'Sauces & extras', items: otherItems }]
        : []),
    ],
    steps,
    serve: heatSide ? 'Hot plates. Heat on the side for Drew.' : 'Serve hot. Mild for both.',
    variations: [
      mashCarb ? 'No mash? Serve over rice.' : 'Short on time? Microwave the carb while the skillet runs.',
      'Egg on top for more protein, still mild.',
      heatSide
        ? 'Drew: chili crisp / Cholula on his plate only.'
        : 'Lemon or vinegar splash for brightness without heat.',
    ],
    minutes,
    priority: 60,
    heat,
    style,
    mealType: input.mealType ?? 'dinner',
    source: 'manual',
    createdAt: new Date().toISOString().slice(0, 10),
  }
}

/**
 * Manual dinner they already know — pick kitchen ingredients (incl. leftovers),
 * deduct with the same consume / partial rules as assign, servings 2.
 * To-shop / need-to-buy lines stay on the shopping list (not deducted).
 * Pass a built recipe to attach GPT-depth cook steps.
 */
export function assignManualDinnerConsuming(
  input: {
    title: string
    day: string
    ingredients: RecipeIngredient[]
    mealType?: MealType
    forWhom?: MealFor
    cookedBy?: CookBy
    notes?: string
    minutes?: number
    recipe?: Recipe
  },
  inventory: InventoryItem[],
): { meal: PlannedMeal; inventory: InventoryItem[]; recipe: Recipe } {
  const mealType = input.mealType ?? 'dinner'
  const forWhom = input.forWhom ?? (mealType === 'lunch' ? 'drew' : 'both')
  const byId = new Map(inventory.map((i) => [i.id, i]))

  const onHandIngredients = input.ingredients.filter((ing) => {
    if (!ing.inventoryId) return false
    const row = byId.get(ing.inventoryId)
    return !!row && row.location !== 'to-shop'
  })
  const needNames = input.ingredients
    .filter((ing) => {
      if (ing.optional) return false
      if (!ing.inventoryId) return true
      return byId.get(ing.inventoryId)?.location === 'to-shop'
    })
    .map((ing) => ing.name.trim())
    .filter(Boolean)

  const recipe =
    input.recipe ??
    buildManualDinnerRecipe({
      title: input.title,
      ingredients: input.ingredients,
      notes: input.notes,
      mealType,
    })

  const consumed = consumeInventoryForOption(inventory, onHandIngredients)
  const leftoverNames = onHandIngredients
    .filter((ing) => {
      if (!ing.inventoryId) return /leftover/i.test(ing.name)
      return !!byId.get(ing.inventoryId)?.isLeftover
    })
    .map((ing) => ing.name)

  const notesParts: string[] = []
  if (input.notes?.trim()) notesParts.push(input.notes.trim())
  if (leftoverNames.length) notesParts.push(`Leftovers: ${leftoverNames.join(', ')}`)
  if (needNames.length) notesParts.push(`Need: ${needNames.join(', ')}`)

  const meal = normalizeMeal({
    id: `${mealType}-${input.day}-manual-${Date.now().toString(36).slice(-4)}`,
    day: input.day,
    mealType,
    forWhom,
    cookedBy: input.cookedBy ?? 'either',
    title: input.title.trim(),
    notes: notesParts.join(' '),
    usesItemIds: consumed.usesItemIds,
    needsShopping: [...new Set(needNames)],
    ideaKey: recipe.key,
    recipeId: recipe.id,
    minutes: input.minutes ?? recipe.minutes,
    steps: stepLines(recipe.steps),
    consumedItems: consumed.consumedItems,
    partialItemIds: consumed.partialItemIds,
    slotKind: 'meal',
  })
  return { meal, inventory: consumed.inventory, recipe }
}

/** Create a need-to-buy inventory row (to-shop location). */
export function makeNeedToBuyItem(
  name: string,
  extras?: Partial<Omit<InventoryItem, 'id' | 'name' | 'location'>>,
): Omit<InventoryItem, 'id' | 'addedAt'> & { id?: string } {
  return {
    name: name.trim(),
    location: 'to-shop',
    quantity: extras?.quantity ?? 'need',
    urgency: extras?.urgency ?? 'use-soon',
    notes: extras?.notes ?? 'Need to buy',
    isLeftover: false,
  }
}

export function makeTbdSlot(
  day: string,
  mealType: MealType = 'dinner',
  extras?: Partial<PlannedMeal>,
): PlannedMeal {
  return normalizeMeal({
    id: extras?.id ?? `tbd-${mealType}-${day}`,
    day,
    mealType,
    forWhom: 'both',
    cookedBy: 'either',
    notes: 'Day reserved — pick a meal later.',
    usesItemIds: [],
    needsShopping: [],
    ...extras,
    title: extras?.title ?? 'TBD',
    slotKind: 'tbd',
  })
}

export function makeDineOutSlot(
  day: string,
  mealType: MealType = 'dinner',
  extras?: Partial<PlannedMeal>,
): PlannedMeal {
  return normalizeMeal({
    id: extras?.id ?? `dine-${mealType}-${day}`,
    day,
    mealType,
    forWhom: extras?.forWhom ?? 'both',
    cookedBy: 'either',
    notes: extras?.notes ?? 'Eating out — no cooking tonight.',
    usesItemIds: [],
    needsShopping: [],
    ...extras,
    title: extras?.title ?? 'Dine out',
    slotKind: 'dine-out',
  })
}

export function shoppingGaps(plan: PlannedMeal[]): { name: string; forMeals: string[] }[] {
  const map = new Map<string, string[]>()
  for (const meal of plan) {
    if (meal.slotKind !== 'meal') continue
    for (const need of meal.needsShopping) {
      const key = need.trim()
      if (!key || /\(optional\)/i.test(key)) continue
      const list = map.get(key) ?? []
      list.push(meal.title)
      map.set(key, list)
    }
  }
  return [...map.entries()].map(([name, forMeals]) => ({ name, forMeals }))
}

export function mealLabel(meal: PlannedMeal): string {
  if (meal.slotKind === 'tbd') return 'TBD'
  if (meal.slotKind === 'dine-out') return 'Dine out'
  if (meal.mealType === 'lunch') {
    if (meal.forWhom === 'drew') return 'Drew’s lunch'
    if (meal.forWhom === 'annie') return 'Annie’s lunch'
    return 'Lunch'
  }
  return 'Dinner'
}

export function cookLabel(cook: CookBy): string {
  switch (cook) {
    case 'annie':
      return 'Annie cooks'
    case 'drew':
      return 'Drew cooks'
    case 'both':
      return 'Cook together'
    default:
      return 'Either cooks'
  }
}

export function slotKindLabel(kind: SlotKind): string {
  switch (kind) {
    case 'tbd':
      return 'TBD'
    case 'dine-out':
      return 'Dine out'
    default:
      return 'Cook'
  }
}

export function weekDayList(weekStart: string): string[] {
  return weekDays(weekStart)
}

function parseAmountAndName(line: string): { name: string; amount?: string; optional?: boolean } {
  const cleaned = line.replace(/^[-*•]\s+/, '').trim()
  const optional = /\(optional\)|\boptional\b/i.test(cleaned)
  const bare = cleaned.replace(/\(optional\)/gi, '').trim()
  // "1 cup soy sauce" or "Soy sauce — 1 tbsp"
  const em = bare.match(/^(.+?)\s+[—–-]\s+(.+)$/)
  if (em) return { name: em[1].trim(), amount: em[2].trim(), optional: optional || undefined }
  const lead = bare.match(
    /^(\d[\d\s\/.]*\s*(?:cups?|tbsps?|tsps?|oz|ounces?|lbs?|g|kg|cloves?|packs?|cans?|heads?|slices?)(?:\s*\([^)]*\))?)\s+(.+)$/i,
  )
  if (lead) return { name: lead[2].trim(), amount: lead[1].trim(), optional: optional || undefined }
  return { name: bare, optional: optional || undefined }
}

function enrichPastedStep(raw: string): CookStep {
  const instruction = raw.trim()
  const minutesMatch = instruction.match(/\((\d+)\s*(?:–|-|to)\s*\d+\s*min|\((\d+)\s*min|(\d+)\s*min(?:utes?)?\)/i)
  const minutes = minutesMatch
    ? Number(minutesMatch[1] || minutesMatch[2] || minutesMatch[3])
    : undefined
  const tipMatch = instruction.match(/(?:^|\.\s+)(Tip:?\s*.+)$/i)
  const whyMatch = instruction.match(/(?:^|\.\s+)(Why:?\s*.+)$/i)
  const donenessMatch = instruction.match(
    /((?:until|look for|should be|doneness)[^.]*\.)/i,
  )
  let text = instruction
  let tip: string | undefined
  let why: string | undefined
  if (tipMatch) {
    tip = tipMatch[1].replace(/^Tip:?\s*/i, '').trim()
    text = text.replace(tipMatch[0], '').trim()
  }
  if (whyMatch) {
    why = whyMatch[1].replace(/^Why:?\s*/i, '').trim()
    text = text.replace(whyMatch[0], '').trim()
  }
  return {
    instruction: text || instruction,
    minutes,
    tip,
    why,
    doneness: donenessMatch?.[1]?.trim(),
  }
}

/** Parse a pasted recipe / URL note into a deep Recipe draft. */
export function parseRecipePaste(raw: string): Recipe | null {
  let text = raw.trim()
  if (!text) return null

  text = text
    .replace(/^(add|save|here'?s)\s+(this\s+|the\s+)?recipe\s*[:\-–]?\s*/i, '')
    .trim()
  if (!text) return null

  const urlMatch = text.match(/https?:\/\/\S+/i)
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean)

  let title = lines[0]?.replace(/^#+\s*/, '') || 'Custom recipe'
  if (/^https?:/i.test(title) && lines[1]) title = lines[1]
  const inlineStep = title.match(/^(.*?)\s*(?:\.\s+)?(?=\d+[\.)]\s)/)
  if (inlineStep?.[1] && inlineStep[1].length > 2) {
    title = inlineStep[1].replace(/[.\-–:]+$/, '').trim()
  }
  if (title.length > 80) title = title.slice(0, 77) + '…'

  // Intro: prose lines before Ingredients / Steps / Equipment
  const sectionBreak = lines.findIndex((l, i) =>
    i > 0 && /^(ingredients?|steps?|directions?|method|equipment|you.?ll need|serve|variations?)\b/i.test(l),
  )
  const introLines = lines.slice(1, sectionBreak === -1 ? Math.min(lines.length, 4) : sectionBreak).filter(
    (l) => !/^\d+[\.)]\s/.test(l) && !/^https?:/i.test(l) && !/^[-*•]/.test(l),
  )
  const intro =
    introLines.join(' ').trim() ||
    `Household cook notes for ${title}. Prefer what’s already in the kitchen; keep shared plates mild and put heat on the side for Drew.`

  // Equipment block
  const equipIdx = lines.findIndex((l) => /^(equipment|you.?ll need|tools)\b/i.test(l))
  const equipment = []
  if (equipIdx >= 0) {
    for (let i = equipIdx + 1; i < lines.length; i++) {
      const l = lines[i]
      if (/^(ingredients?|steps?|directions?|method|serve|variations?)\b/i.test(l)) break
      if (!l || /^https?:/i.test(l)) continue
      const cleaned = l.replace(/^[-*•\d.\)]\s*/, '')
      const parts = cleaned.split(/\s+[—–:]\s+|\s+-\s+/)
      equipment.push({
        name: parts[0].trim(),
        purpose: parts[1]?.trim() || 'Used while cooking this recipe',
      })
    }
  }
  if (equipment.length === 0) {
    equipment.push(
      { name: 'Skillet or pot', purpose: 'Main cook vessel' },
      { name: 'Knife + cutting board', purpose: 'Prep ingredients' },
    )
  }

  // Ingredients
  const ingHeader = lines.findIndex((l) => /^ingredients?\b/i.test(l))
  let ingredients: Recipe['ingredients'] = []
  if (ingHeader >= 0) {
    for (let i = ingHeader + 1; i < lines.length; i++) {
      const l = lines[i]
      if (/^(steps?|directions?|method|equipment|serve|variations?)\b/i.test(l)) break
      if (/^https?:/i.test(l) || !l) continue
      if (/^\d+[\.)]\s/.test(l) && !/cup|tbsp|tsp|oz|lb|g\b/i.test(l)) break
      ingredients.push(parseAmountAndName(l))
    }
  }
  if (ingredients.length === 0) {
    const ingLines = lines.filter(
      (l) =>
        /(\d+\s*(cup|tbsp|tsp|oz|g|lb|clove)|—|–)/i.test(l) &&
        !/^http/i.test(l) &&
        l !== title &&
        !/^\d+[\.)]\s+[A-Z]/.test(l),
    )
    ingredients =
      ingLines.length > 0
        ? ingLines.slice(0, 16).map(parseAmountAndName)
        : [{ name: 'See recipe notes / link', optional: true }]
  }

  // Steps
  let rawSteps = lines.filter((l) => /^\d+[\).\]]\s+/.test(l) || /^step\s*\d+/i.test(l))
  if (rawSteps.length === 0) {
    const inline = text.match(/\d+[\.)]\s+[^0-9]+/g)
    if (inline?.length) rawSteps = inline.map((s) => s.trim())
  }
  const dirIdx = lines.findIndex((l) => /^(steps?|directions?|method|instructions?)\b/i.test(l))
  if (rawSteps.length === 0 && dirIdx >= 0) {
    rawSteps = lines
      .slice(dirIdx + 1)
      .filter((l) => !/^(serve|variations?|tips?|notes?)\b/i.test(l) && l.length > 8)
      .slice(0, 12)
  }

  const steps: CookStep[] =
    rawSteps.length > 0
      ? rawSteps.map((l) =>
          enrichPastedStep(l.replace(/^\d+[\).\]]\s+|^step\s*\d+:?\s*/i, '').trim()),
        )
      : asCookSteps([
          'Gather and measure ingredients from the list above.',
          'Prep veg and protein (chop, pat dry, season).',
          'Cook following the linked recipe or your notes — watch doneness, not just the clock.',
          'Taste and adjust salt. Keep Annie’s plate mild; offer chili on the side for Drew if anyone wants heat.',
          'Plate, serve, and stash leftovers for lunch if there’s extra.',
        ])

  // Serve / variations
  const serveLine = lines.find((l) => /^serve[:\s]/i.test(l))
  const serve = serveLine
    ? serveLine.replace(/^serve[:\s]+/i, '').trim()
    : 'Hot plates for two. Shared mild; optional heat on the side for Drew.'

  const varIdx = lines.findIndex((l) => /^variations?\b/i.test(l))
  const variations =
    varIdx >= 0
      ? lines
          .slice(varIdx + 1)
          .filter((l) => /^[-*•]/.test(l) || l.length > 4)
          .slice(0, 6)
          .map((l) => l.replace(/^[-*•]\s+/, ''))
      : [
          'Swap in whatever protein/veg is already in the fridge.',
          'Spicy toppings stay optional and per-bowl for Drew — never in the shared pot.',
        ]

  const servingsMatch = text.match(/serves?\s*[:\-]?\s*(\d(?:\s*[-–]\s*\d)?)/i)
  const onePot = /one[-\s]?pot|one[-\s]?pan/i.test(text)

  const minutesMatches = [...text.matchAll(/(\d+)\s*(min|minutes|minute)/gi)]
  const minutes = minutesMatches.length
    ? Math.max(...minutesMatches.map((m) => Number(m[1])))
    : Math.max(20, steps.reduce((sum, s) => sum + (s.minutes ?? 3), 0))

  const key = `custom-${title.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40)}-${Date.now().toString(36).slice(-4)}`

  return {
    id: `recipe-${key}`,
    key,
    title,
    notes: urlMatch
      ? `From Yaobert / link: ${urlMatch[0]}`
      : 'Added via Yaobert from your notes.',
    intro,
    servings: servingsMatch ? servingsMatch[1] : '2',
    onePot,
    equipment,
    ingredients,
    steps,
    serve,
    variations,
    minutes,
    priority: 60,
    heat: /spicy|chili|hot sauce|cholula/i.test(text) ? 'optional-side' : 'none',
    style: /pasta|noodle/i.test(text)
      ? 'pasta'
      : /taco|quesadilla|salsa|mexican/i.test(text)
        ? 'mexican'
        : /stir.?fry|soy|rice|tofu|ramen|udon|asian|soup|meatball/i.test(text)
          ? 'asian'
          : /sandwich|bagel/i.test(text)
            ? 'sandwich'
            : 'easy',
    source: urlMatch ? urlMatch[0] : 'yaobert',
    createdAt: new Date().toISOString().slice(0, 10),
  }
}
