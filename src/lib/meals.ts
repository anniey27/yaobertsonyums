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

/** Leftover inventory rows become quick cook options. */
function leftoverOptions(inventory: InventoryItem[]): RankedMealOption[] {
  return inventory
    .filter((i) => i.isLeftover || /leftover/i.test(i.name))
    .map((item) => {
      const recipe: Recipe = {
        id: `leftover-${item.id}`,
        key: `leftover-${item.id}`,
        title: `Reheat: ${item.name}`,
        notes: item.leftoverFromMeal
          ? `Leftover from ${item.leftoverFromMeal}${item.leftoverFromDay ? ` (${item.leftoverFromDay.slice(5)})` : ''}.`
          : item.notes || 'Logged leftover — easy lunch or lazy dinner.',
        intro: item.leftoverFromMeal
          ? `This is ${item.name} left from ${item.leftoverFromMeal}. Reheat until properly hot — leftovers deserve a real plate, not a cold fridge bite.`
          : `Logged leftover: ${item.name}. Reheat carefully so it’s hot all the way through, then eat as lunch or a lazy dinner.`,
        servings: item.quantity || '1–2',
        onePot: true,
        equipment: [
          { name: 'Microwave-safe dish or skillet', purpose: 'Even reheat without drying out' },
          { name: 'Lid or plate cover', purpose: 'Trap steam so food stays moist' },
        ],
        ingredients: [{ name: item.name, amount: item.quantity || '1 portion', inventoryId: item.id }],
        steps: [
          {
            instruction: 'Pull the leftover from the fridge and transfer to a microwave-safe dish or skillet.',
            minutes: 1,
          },
          {
            instruction: 'If it looks dry, add a tiny splash of water or stock. Cover loosely.',
            minutes: 1,
            why: 'Steam brings leftovers back to life instead of turning them into jerky.',
          },
          {
            instruction: 'Reheat in bursts (microwave 45–60s, stir, repeat) or warm in a pan over medium, stirring.',
            minutes: 4,
            doneness: 'Steaming hot throughout — 165°F if you’re checking.',
          },
          {
            instruction: 'Taste. Eat as lunch or easy dinner. Keep any chili on the side if Annie’s sharing.',
            minutes: 1,
          },
        ],
        serve: 'Hot plate or packed lunch.',
        variations: ['Crisp in a skillet for better texture.', 'Fold into a quesadilla with cheese for Drew.'],
        minutes: 8,
        priority: item.urgency === 'use-soon' ? 96 : 70,
        heat: 'none',
        style: 'easy',
        mealType: 'lunch',
        source: 'leftover',
      }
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
  }
}

/** True when the calendar / plan can open a cook page for this slot. */
export function mealHasCookPage(meal: PlannedMeal): boolean {
  if (meal.slotKind !== 'meal') return false
  return Boolean(meal.recipeId || meal.ideaKey || (meal.steps && meal.steps.length > 0))
}

/**
 * Fallback cook page from a planned meal when the recipe library entry is missing
 * (sync lag, cleared custom recipes, etc.).
 */
export function recipeFromPlannedMeal(meal: PlannedMeal): Recipe {
  const steps = asCookSteps(
    meal.steps?.length
      ? meal.steps
      : [
          'Gather what you need for this meal.',
          `Cook ${meal.title} the way you usually do — watch doneness, not just the clock.`,
          'Taste and adjust salt. Keep Annie’s plate mild; heat on the side for Drew if wanted.',
          'Plate and serve.',
        ],
  )
  return {
    id: meal.recipeId || `meal-${meal.id}`,
    key: meal.ideaKey || meal.id,
    title: meal.title,
    notes: meal.notes || '',
    intro:
      meal.notes?.trim() ||
      `Assigned cook page for ${meal.title}. Opened from the calendar.`,
    servings: '2',
    equipment: [
      { name: 'Skillet or pot', purpose: 'Main cook' },
      { name: 'Cutting board + knife', purpose: 'Prep' },
    ],
    ingredients: [],
    steps,
    serve: 'Hot plates for two. Shared mild; optional heat on the side for Drew.',
    variations: ['Use leftovers for lunch tomorrow if there’s extra.'],
    minutes: meal.minutes ?? Math.max(15, steps.length * 4),
    priority: 50,
    heat: 'none',
    style: 'easy',
    mealType: meal.mealType,
    forWhom: meal.forWhom,
    source: 'planned',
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

function classifyManualIngredient(name: string): 'protein' | 'veg' | 'carb' | 'dairy' | 'other' {
  const n = name.toLowerCase()
  if (/leftover|mash|stuffing/.test(n)) return 'other'
  if (/pork|chicken|beef|sausage|lamb|turkey|spam|steak|bacon|ham|tofu|salmon|tuna|fish|nugget|meat/.test(n)) {
    return 'protein'
  }
  if (/rice|pasta|udon|noodle|tortilla|bagel|bread|potato|macaroni|couscous|quinoa|oat/.test(n)) {
    return 'carb'
  }
  if (/broccoli|lettuce|pepper|onion|garlic|tomato|spinach|kale|carrot|celery|cucumber|zucchini|cabbage|veg|herb|basil|cilantro|ginger|fruit|apple|berry|grape/.test(n)) {
    return 'veg'
  }
  if (/cheese|yogurt|milk|butter|cream|egg|parmesan/.test(n)) return 'dairy'
  return 'other'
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
  const title = input.title.trim()
  const ingredients = input.ingredients
    .map((ing) => ({
      ...ing,
      name: ing.name.trim(),
      amount: ing.amount?.trim() || undefined,
    }))
    .filter((ing) => ing.name)

  const names = ingredients.map((i) => i.name)
  const joined = names.join(', ') || 'what you listed'
  const proteins = names.filter((n) => classifyManualIngredient(n) === 'protein')
  const vegs = names.filter((n) => classifyManualIngredient(n) === 'veg')
  const carbs = names.filter((n) => classifyManualIngredient(n) === 'carb')
  const leftovers = names.filter((n) => /leftover/i.test(n))
  const heatSide = /pork|lamb|sausage|steak|spam|chili|spicy/i.test(`${title} ${joined}`)

  const style: MealStyle = /pasta|udon|macaroni|noodle|alfredo|marinara/i.test(`${title} ${joined}`)
    ? 'pasta'
    : /tortilla|taco|salsa|burrito/i.test(`${title} ${joined}`)
      ? 'mexican'
      : /soy|rice|udon|tofu|spam|pork|ginger|miso|dashi/i.test(`${title} ${joined}`)
        ? 'asian'
        : /sandwich|bagel|wrap/i.test(`${title} ${joined}`)
          ? 'sandwich'
          : 'easy'

  const heat: HeatLevel = heatSide ? 'optional-side' : 'none'
  const onePot = leftovers.length > 0 || (proteins.length <= 1 && vegs.length <= 2 && carbs.length <= 1)

  const equipment: RecipeEquipmentNeed[] = [
    {
      name: onePot ? 'Large skillet or sauté pan' : 'Skillet + side pot',
      purpose: onePot
        ? 'Cook protein and veg in one pan'
        : 'Main cook in the skillet; carbs or sauce on the side',
    },
    { name: 'Chef’s knife + board', purpose: 'Prep ingredients cleanly' },
    { name: 'Tongs or spatula', purpose: 'Flip and toss without crowding the pan' },
  ]
  if (carbs.some((c) => /rice/i.test(c))) {
    equipment.push({ name: 'Rice cooker or pot with lid', purpose: 'Start rice before the skillet' })
  }
  if (carbs.some((c) => /pasta|udon|noodle|macaroni/i.test(c))) {
    equipment.push({ name: 'Pasta pot + colander', purpose: 'Boil noodles; save a splash of water' })
  }
  if (leftovers.length) {
    equipment.push({
      name: 'Microwave-safe dish or covered skillet',
      purpose: 'Reheat leftovers evenly until hot through',
    })
  }

  const proteinLabel = proteins[0] ?? 'protein'
  const vegLabel = vegs.length ? vegs.join(' + ') : 'veg'
  const carbLabel = carbs[0]

  const steps: CookStep[] = []
  if (carbLabel && /rice/i.test(carbLabel)) {
    steps.push({
      instruction: `Start ${carbLabel} in the cooker (or reheat leftover rice) so it’s ready when the pan is done.`,
      minutes: 2,
      tip: 'Cold leftover rice is fine — loosen with a splash of water when reheating.',
    })
  } else if (carbLabel && /pasta|udon|noodle|macaroni/i.test(carbLabel)) {
    steps.push({
      instruction: `Bring a pot of salted water to a boil for ${carbLabel}. You’ll drop the noodles when the skillet is almost ready.`,
      minutes: 3,
      tip: 'Save ½ cup pasta water before draining — it loosens sauce without thinning flavor.',
    })
  } else if (leftovers.length) {
    steps.push({
      instruction: `Pull ${leftovers.join(' + ')} from the fridge and set out a skillet or microwave dish.`,
      minutes: 2,
      why: 'Cold leftovers need a real reheat — not a lukewarm fridge bite.',
    })
  } else {
    steps.push({
      instruction: 'Clear the board, set out plates, and gather salt, pepper, and any sauce you want on the side.',
      minutes: 2,
    })
  }

  steps.push({
    instruction: proteins.length
      ? `Prep ${proteins.join(' + ')}: pat dry if needed, slice or break up, and season lightly with salt (and pepper).`
      : `Chop ${vegLabel} into even bite-size pieces so everything cooks at the same pace.`,
    minutes: 4,
    tip: 'Dry surfaces brown; wet ones steam.',
    why: 'Even pieces mean you aren’t waiting on one stubborn chunk.',
  })

  if (vegs.length && proteins.length) {
    steps.push({
      instruction: `Prep ${vegLabel} while the pan heats — florets, slices, or strips ready to go.`,
      minutes: 3,
    })
  }

  if (proteins.length) {
    steps.push({
      instruction: `Heat the skillet over medium-high until a drop of water skitters. Add ${proteinLabel} in a single layer (a little oil only if the pan looks dry).`,
      minutes: 1,
    })
    steps.push({
      instruction: `Cook ${proteinLabel} without fussing too much until browned and hot through, then flip or break up as needed.`,
      minutes: 7,
      doneness: /chicken|turkey|poultry/i.test(proteinLabel)
        ? 'Opaque and 165°F in the thickest piece.'
        : /pork|beef|steak|lamb|sausage/i.test(proteinLabel)
          ? 'Browned edges; cooked to your preferred doneness.'
          : 'Hot through with browned spots.',
      tip: 'If it smokes hard, nudge the heat down a notch — still hot, just not scorched.',
    })
  } else if (leftovers.length) {
    steps.push({
      instruction: `Warm ${leftovers.join(' + ')} in a covered skillet with a splash of water or stock, or microwave in short bursts, stirring once.`,
      minutes: 5,
      doneness: 'Steaming hot all the way through (165°F if it has meat).',
      tip: 'Steam brings leftovers back to life instead of drying them out.',
    })
  } else {
    steps.push({
      instruction: `Warm a little oil in the skillet over medium heat. Add ${vegLabel}.`,
      minutes: 1,
    })
  }

  if (vegs.length) {
    steps.push({
      instruction: proteins.length
        ? `Add ${vegLabel} to the pan. Toss until bright and just tender, 3–5 minutes. Splash soy, a pinch of salt, or a spoon of water if the pan is dry.`
        : `Cook ${vegLabel} until tender-crisp and seasoned. Taste and adjust salt.`,
      minutes: 5,
      doneness: 'Bright color with a little bite — not olive-drab mush.',
      why: 'Keeping veg lively keeps the plate feeling fresh next to richer bits.',
    })
  }

  if (carbLabel && /pasta|udon|noodle|macaroni/i.test(carbLabel)) {
    steps.push({
      instruction: `Boil ${carbLabel} until al dente. Drain (save pasta water), then toss with the skillet contents, loosening with a splash of pasta water if needed.`,
      minutes: 10,
      doneness: 'Noodles with a little resistance; sauce clinging, not pooling.',
    })
  }

  steps.push({
    instruction: 'Taste the pan. Adjust salt or a splash of acidity (soy, lemon, vinegar) if it needs lift. Kill the heat.',
    minutes: 1,
  })

  steps.push({
    instruction: carbLabel && /rice/i.test(carbLabel)
      ? `Plate over ${carbLabel}. Keep the shared food mild — optional chili oil / Cholula only on Drew’s side.`
      : heatSide
        ? 'Plate and serve. Optional chili oil / hot sauce in a tiny dish for Drew only — Annie’s plate stays mild.'
        : 'Plate and serve while it’s hot. Leftovers make an easy lunch tomorrow.',
    minutes: 2,
    tip: leftovers.length
      ? 'Leftovers deserve a real plate — don’t eat from the fridge container.'
      : 'If there’s extra, stash it labeled for lunch.',
  })

  const minutes = Math.max(
    18,
    steps.reduce((sum, s) => sum + (s.minutes ?? 3), 0),
  )

  const slug = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 48)
  const key = `manual-${slug || 'dinner'}-${Date.now().toString(36).slice(-4)}`
  const id = `recipe-${key}`

  const mainItems = ingredients.filter((i) => classifyManualIngredient(i.name) !== 'other' || /leftover/i.test(i.name))
  const otherItems = ingredients.filter((i) => !mainItems.includes(i))

  return {
    id,
    key,
    title,
    notes:
      input.notes?.trim() ||
      `Manual dinner built from ${joined}. Mild shared plate; heat optional on the side for Drew.`,
    intro: `You already know this one — here’s a full cook page so the timing stays clear. Working with ${joined}. Keep seasoning shared-mild (salt, pepper, soy, garlic); park chili oil or Cholula next to Drew’s plate only if anyone wants heat.`,
    servings: '2',
    onePot,
    equipment,
    ingredients,
    ingredientGroups: [
      ...(mainItems.length
        ? [{ heading: 'Main', items: mainItems }]
        : [{ heading: 'Ingredients', items: ingredients }]),
      ...(otherItems.length && mainItems.length
        ? [{ heading: 'Also using', items: otherItems }]
        : []),
    ],
    steps,
    serve: heatSide
      ? 'Hot plates, shared table, separate heat.'
      : 'Serve hot. Mild for both.',
    variations: [
      'Short on time? Use leftover rice or a microwave reheat for the carb.',
      'Fold in an egg if you want more protein without spice.',
      heatSide
        ? 'Drew: chili crisp or Cholula on the side — never stirred into Annie’s portion.'
        : 'Add a squeeze of lemon or a splash of vinegar for brightness without heat.',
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

  const notesParts = [
    input.notes?.trim() || recipe.notes,
    'Serves 2.',
  ]
  if (leftoverNames.length) {
    notesParts.push(`Using leftovers: ${leftoverNames.join(', ')}.`)
  }
  if (needNames.length) {
    notesParts.push(`Need to buy: ${needNames.join(', ')}.`)
  }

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
