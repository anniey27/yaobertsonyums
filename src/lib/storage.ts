import {
  createSeedState,
  SEED_EQUIPMENT,
  SEED_INVENTORY,
  SEED_PREFERENCES,
  SEED_STAPLES,
  SEED_VERSION,
} from '../data/seed'
import { SEED_RECIPES } from '../data/recipes'
import { normalizeMeal } from './meals'
import type { AppState, PlannedMeal } from '../types'

const KEY = 'yums-household-v1'

function migrate(parsed: AppState): AppState {
  const base = createSeedState()
  const version = parsed.seedVersion ?? 0

  const inventoryById = new Map((parsed.inventory ?? []).map((i) => [i.id, i]))
  for (const seedItem of SEED_INVENTORY) {
    if (!inventoryById.has(seedItem.id)) {
      inventoryById.set(seedItem.id, { ...seedItem })
    } else {
      const existing = inventoryById.get(seedItem.id)!
      // backfill leftover flags from seed when upgrading
      if (seedItem.isLeftover && !existing.isLeftover) {
        inventoryById.set(seedItem.id, {
          ...existing,
          isLeftover: true,
          leftoverFromMeal: existing.leftoverFromMeal ?? seedItem.leftoverFromMeal,
        })
      }
    }
  }

  let staples = parsed.staples ?? []
  let equipment = parsed.equipment ?? []
  let preferences = parsed.preferences
  let recipes = parsed.recipes ?? []
  let favorites = parsed.favorites ?? []
  let leftovers = parsed.leftovers ?? []
  const mealHistory = parsed.mealHistory ?? []

  if (version < SEED_VERSION) {
    const stapleIds = new Set(SEED_STAPLES.map((s) => s.id))
    const extras = staples.filter(
      (s) => !stapleIds.has(s.id) && !SEED_STAPLES.some((x) => x.name === s.name),
    )
    staples = [...SEED_STAPLES.map((s) => ({ ...s })), ...extras]

    const equipIds = new Set(SEED_EQUIPMENT.map((e) => e.id))
    const extraEquip = (equipment ?? []).filter((e) => !equipIds.has(e.id))
    equipment = [...SEED_EQUIPMENT.map((e) => ({ ...e })), ...extraEquip]

    const legacy = preferences as AppState['preferences'] & { tastes?: string; annie?: AppState['preferences']['annie'] }
    if (!legacy?.annie?.name) {
      preferences = {
        ...SEED_PREFERENCES,
        dietary: legacy?.dietary ?? SEED_PREFERENCES.dietary,
        avoid: legacy?.avoid || SEED_PREFERENCES.avoid,
        notes: legacy?.notes || SEED_PREFERENCES.notes,
        shared: legacy?.tastes || legacy?.shared || SEED_PREFERENCES.shared,
      }
    } else {
      preferences = {
        ...SEED_PREFERENCES,
        ...legacy,
        annie: { ...SEED_PREFERENCES.annie, ...legacy.annie },
        drew: { ...SEED_PREFERENCES.drew, ...(legacy as AppState['preferences']).drew },
      }
    }

    // Merge seed recipes; keep custom/yaobert ones
    const byKey = new Map(SEED_RECIPES.map((r) => [r.key, { ...r }]))
    for (const r of recipes) {
      if (r.source && r.source !== 'seed') byKey.set(r.key || r.id, r)
      else if (!byKey.has(r.key)) byKey.set(r.key || r.id, r)
    }
    recipes = [...byKey.values()]

    if (!leftovers.length) leftovers = base.leftovers
  }

  const weekPlan: PlannedMeal[] = (parsed.weekPlan ?? []).map((m) => normalizeMeal(m))

  return {
    ...base,
    ...parsed,
    inventory: [...inventoryById.values()],
    staples,
    equipment: equipment ?? base.equipment,
    preferences: preferences ?? base.preferences,
    recipes: recipes.length ? recipes : base.recipes,
    favorites,
    leftovers: leftovers.length ? leftovers : base.leftovers,
    weekPlan,
    mealHistory,
    weekStart: parsed.weekStart || base.weekStart,
    seedVersion: SEED_VERSION,
    lastEditedBy: parsed.lastEditedBy,
    lastEditedAt: parsed.lastEditedAt,
  }
}

export function loadState(): AppState {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return createSeedState()
    const parsed = JSON.parse(raw) as AppState
    if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.inventory)) {
      return createSeedState()
    }
    const migrated = migrate(parsed)
    if ((parsed.seedVersion ?? 0) < SEED_VERSION) saveState(migrated)
    return migrated
  } catch {
    return createSeedState()
  }
}

/** False on a brand-new install (or after site data is cleared). */
export function hasSavedState(): boolean {
  try {
    return localStorage.getItem(KEY) !== null
  } catch {
    return false
  }
}

export function saveState(state: AppState): void {
  localStorage.setItem(KEY, JSON.stringify(state))
}

export function resetToSeed(): AppState {
  const fresh = createSeedState()
  saveState(fresh)
  return fresh
}
