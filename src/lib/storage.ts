import {
  createSeedState,
  SEED_EQUIPMENT,
  SEED_INVENTORY,
  SEED_PREFERENCES,
  SEED_STAPLES,
  SEED_VERSION,
} from '../data/seed'
import { normalizeMeal } from './meals'
import type { AppState, PlannedMeal } from '../types'

const KEY = 'yums-household-v1'

function migrate(parsed: AppState): AppState {
  const base = createSeedState()
  const version = parsed.seedVersion ?? 0

  const inventoryById = new Map((parsed.inventory ?? []).map((i) => [i.id, i]))
  // Merge any new seed inventory items (e.g. turkey & stuffing) without wiping edits
  for (const seedItem of SEED_INVENTORY) {
    if (!inventoryById.has(seedItem.id)) {
      inventoryById.set(seedItem.id, { ...seedItem })
    }
  }

  let staples = parsed.staples ?? []
  let equipment = parsed.equipment ?? []
  let preferences = parsed.preferences

  if (version < SEED_VERSION) {
    // Refresh staples / equipment catalogs from seed; keep any extras the user added
    const stapleIds = new Set(SEED_STAPLES.map((s) => s.id))
    const extras = staples.filter((s) => !stapleIds.has(s.id) && !SEED_STAPLES.some((x) => x.name === s.name))
    staples = [...SEED_STAPLES.map((s) => ({ ...s })), ...extras]

    const equipIds = new Set(SEED_EQUIPMENT.map((e) => e.id))
    const extraEquip = (equipment ?? []).filter((e) => !equipIds.has(e.id))
    equipment = [...SEED_EQUIPMENT.map((e) => ({ ...e })), ...extraEquip]

    // Upgrade prefs shape if still flat / empty
    const legacy = preferences as AppState['preferences'] & {
      tastes?: string
      annie?: AppState['preferences']['annie']
    }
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
        drew: { ...SEED_PREFERENCES.drew, ...legacy.drew },
      }
    }
  }

  const weekPlan: PlannedMeal[] = (parsed.weekPlan ?? []).map((m) => normalizeMeal(m))

  return {
    ...base,
    ...parsed,
    inventory: [...inventoryById.values()],
    staples,
    equipment: equipment ?? base.equipment,
    preferences: preferences ?? base.preferences,
    weekPlan,
    weekStart: parsed.weekStart || base.weekStart,
    seedVersion: SEED_VERSION,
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
    // Persist migration so seedVersion sticks
    if ((parsed.seedVersion ?? 0) < SEED_VERSION) {
      saveState(migrated)
    }
    return migrated
  } catch {
    return createSeedState()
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
