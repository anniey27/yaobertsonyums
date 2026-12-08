import { SEED_RECIPES } from '../data/recipes'
import type {
  AppState,
  EquipmentItem,
  InventoryItem,
  LeftoverLog,
  MealHistoryEntry,
  PersonId,
  PlannedMeal,
  PreferenceProfile,
  Recipe,
  Staple,
} from '../types'
import type { SyncPayload } from './sync'

export type SyncConflict = {
  id: string
  collection:
    | 'inventory'
    | 'weekPlan'
    | 'leftovers'
    | 'staples'
    | 'equipment'
    | 'recipes'
    | 'preferences'
    | 'favorites'
    | 'mealHistory'
  itemId: string
  label: string
  field: string
  localValue: string
  remoteValue: string
  localBy?: PersonId
  remoteBy?: PersonId
}

export type MergeResult = {
  state: AppState
  conflicts: SyncConflict[]
  /**
   * The new sync base: the server payload this merge took in. Not the merged state — local
   * edits that haven't been pushed yet must keep looking like local changes on the next merge,
   * or they get reverted to the server's older value.
   */
  basePayload: SyncPayload
}

/** Same data → same JSON, whatever order the object keys were written in. */
function canonical(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonical)
  if (value && typeof value === 'object') {
    const obj = value as Record<string, unknown>
    return Object.fromEntries(
      Object.keys(obj)
        .filter((k) => obj[k] !== undefined)
        .sort()
        .map((k) => [k, canonical(obj[k])]),
    )
  }
  return value
}

function stableString(value: unknown): string {
  if (value === undefined || value === null) return ''
  if (typeof value === 'string') return value
  return JSON.stringify(canonical(value))
}

function sameValue(a: unknown, b: unknown): boolean {
  return stableString(a) === stableString(b)
}

function personLabel(p?: PersonId): string {
  if (p === 'annie') return 'Annie'
  if (p === 'drew') return 'Drew'
  return 'Someone'
}

type RowMeta = { updatedBy?: PersonId; updatedAt?: string }

function mergeField<T>(
  base: T | undefined,
  local: T | undefined,
  remote: T | undefined,
): { value: T | undefined; conflict: boolean } {
  const localChanged = !sameValue(local, base)
  const remoteChanged = !sameValue(remote, base)
  if (localChanged && remoteChanged && !sameValue(local, remote)) {
    return { value: local, conflict: true }
  }
  if (remoteChanged && !localChanged) return { value: remote, conflict: false }
  if (localChanged) return { value: local, conflict: false }
  return { value: local ?? remote ?? base, conflict: false }
}

function appendConflictNote(
  notes: string | undefined,
  field: string,
  remoteValue: string,
  remoteBy?: PersonId,
): string {
  const tag = `[Also ${personLabel(remoteBy)}: ${field}=${remoteValue}]`
  if (!notes) return tag
  if (notes.includes(tag)) return notes
  return `${notes} ${tag}`.trim()
}

function mergeById<T extends { id: string } & RowMeta>(
  baseList: T[],
  localList: T[],
  remoteList: T[],
  collection: SyncConflict['collection'],
  labelOf: (item: T) => string,
  fields: Array<keyof T & string>,
  localBy?: PersonId,
  remoteBy?: PersonId,
): { items: T[]; conflicts: SyncConflict[] } {
  const baseMap = new Map(baseList.map((i) => [i.id, i]))
  const localMap = new Map(localList.map((i) => [i.id, i]))
  const remoteMap = new Map(remoteList.map((i) => [i.id, i]))
  const ids = new Set([...baseMap.keys(), ...localMap.keys(), ...remoteMap.keys()])
  const items: T[] = []
  const conflicts: SyncConflict[] = []

  for (const id of ids) {
    const base = baseMap.get(id)
    const local = localMap.get(id)
    const remote = remoteMap.get(id)

    // Deleted on one side, unchanged on the other → honor delete
    if (!local && remote) {
      if (!base || !sameValue(remote, base)) items.push(remote)
      // else: local deleted matching base, remote still base → stay deleted
      continue
    }
    if (local && !remote) {
      if (!base || !sameValue(local, base)) items.push(local)
      continue
    }
    if (!local && !remote) continue

    // Both present
    const localItem = local!
    const remoteItem = remote!
    if (sameValue(localItem, remoteItem)) {
      items.push(localItem)
      continue
    }

    const merged = { ...localItem } as T
    const pendingNotes: Array<{ field: string; remoteValue: string; remoteBy?: PersonId }> = []

    for (const field of fields) {
      const result = mergeField(base?.[field], localItem[field], remoteItem[field])
      if (result.conflict) {
        conflicts.push({
          id: `${collection}:${id}:${field}`,
          collection,
          itemId: id,
          label: labelOf(localItem),
          field,
          localValue: stableString(localItem[field]),
          remoteValue: stableString(remoteItem[field]),
          localBy: localItem.updatedBy ?? localBy,
          remoteBy: remoteItem.updatedBy ?? remoteBy,
        })
        // Keep local field value; queue a note so both stay visible after all fields merge
        pendingNotes.push({
          field,
          remoteValue: stableString(remoteItem[field]),
          remoteBy: remoteItem.updatedBy ?? remoteBy,
        })
      } else if (result.value !== undefined) {
        ;(merged as Record<string, unknown>)[field] = result.value
      }
    }

    if (pendingNotes.length) {
      let notes = (merged as T & { notes?: string }).notes
      for (const n of pendingNotes) {
        notes = appendConflictNote(notes, n.field, n.remoteValue, n.remoteBy)
      }
      ;(merged as T & { notes?: string }).notes = notes
    }

    // Prefer newer updatedAt / keep both editors visible
    const localAt = localItem.updatedAt ?? ''
    const remoteAt = remoteItem.updatedAt ?? ''
    if (remoteAt > localAt) {
      merged.updatedAt = remoteItem.updatedAt
      merged.updatedBy = remoteItem.updatedBy ?? remoteBy
    } else {
      merged.updatedAt = localItem.updatedAt ?? remoteItem.updatedAt
      merged.updatedBy = localItem.updatedBy ?? localBy ?? remoteItem.updatedBy
    }
    if (pendingNotes.length && !merged.updatedBy) merged.updatedBy = localBy

    items.push(merged)
  }

  return { items, conflicts }
}

function mergeFavorites(base: string[], local: string[], remote: string[]): string[] {
  // Set-union is safe — favorites are additive toggles; removals still win if one side matches base removal
  const baseSet = new Set(base)
  const localSet = new Set(local)
  const remoteSet = new Set(remote)
  const all = new Set([...local, ...remote])
  const out: string[] = []
  for (const id of all) {
    const inBase = baseSet.has(id)
    const inLocal = localSet.has(id)
    const inRemote = remoteSet.has(id)
    if (inLocal && inRemote) {
      out.push(id)
      continue
    }
    if (inLocal && !inRemote) {
      // remote removed or never had; if base had it and remote doesn't → remote removed
      if (inBase && !inRemote) continue
      out.push(id)
      continue
    }
    if (!inLocal && inRemote) {
      if (inBase && !inLocal) continue
      out.push(id)
    }
  }
  return out
}

function mergePreferences(
  base: PreferenceProfile | undefined,
  local: PreferenceProfile,
  remote: PreferenceProfile,
  localBy?: PersonId,
  remoteBy?: PersonId,
): { preferences: PreferenceProfile; conflicts: SyncConflict[] } {
  const conflicts: SyncConflict[] = []
  const b = base ?? local

  function mergePerson(
    key: 'annie' | 'drew',
  ): PreferenceProfile['annie'] {
    const bp = b[key]
    const lp = local[key]
    const rp = remote[key]
    const fields: Array<keyof PreferenceProfile['annie']> = [
      'name',
      'background',
      'likes',
      'dislikes',
      'notes',
    ]
    const out = { ...lp }
    for (const field of fields) {
      const result = mergeField(bp?.[field], lp[field], rp[field])
      if (result.conflict) {
        conflicts.push({
          id: `preferences:${key}:${field}`,
          collection: 'preferences',
          itemId: key,
          label: key === 'annie' ? 'Annie prefs' : 'Drew prefs',
          field,
          localValue: String(lp[field] ?? ''),
          remoteValue: String(rp[field] ?? ''),
          localBy,
          remoteBy,
        })
        out.notes = appendConflictNote(out.notes, field, String(rp[field] ?? ''), remoteBy)
      } else {
        out[field] = (result.value ?? lp[field]) as string
      }
    }
    return out
  }

  const topFields: Array<keyof Pick<PreferenceProfile, 'shared' | 'dietary' | 'avoid' | 'notes'>> = [
    'shared',
    'dietary',
    'avoid',
    'notes',
  ]
  const preferences: PreferenceProfile = {
    annie: mergePerson('annie'),
    drew: mergePerson('drew'),
    shared: local.shared,
    dietary: local.dietary,
    avoid: local.avoid,
    notes: local.notes,
  }
  for (const field of topFields) {
    const result = mergeField(b[field], local[field], remote[field])
    if (result.conflict) {
      conflicts.push({
        id: `preferences:root:${field}`,
        collection: 'preferences',
        itemId: 'root',
        label: 'Shared prefs',
        field,
        localValue: String(local[field] ?? ''),
        remoteValue: String(remote[field] ?? ''),
        localBy,
        remoteBy,
      })
      preferences.notes = appendConflictNote(
        preferences.notes,
        field,
        String(remote[field] ?? ''),
        remoteBy,
      )
    } else {
      preferences[field] = (result.value ?? local[field]) as string
    }
  }
  return { preferences, conflicts }
}

export function toPayloadFromState(state: AppState): SyncPayload {
  return {
    inventory: state.inventory,
    preferences: state.preferences,
    staples: state.staples,
    equipment: state.equipment,
    customRecipes: state.recipes.filter((r) => r.source && r.source !== 'seed'),
    favorites: state.favorites,
    leftovers: state.leftovers,
    weekPlan: state.weekPlan,
    mealHistory: state.mealHistory ?? [],
    weekStart: state.weekStart,
    seedVersion: state.seedVersion,
    lastEditedBy: state.lastEditedBy,
    lastEditedAt: state.lastEditedAt,
  }
}

export function stateFromPayload(local: AppState, payload: SyncPayload): AppState {
  const byKey = new Map(SEED_RECIPES.map((r) => [r.key, structuredClone(r)]))
  for (const r of payload.customRecipes ?? []) byKey.set(r.key || r.id, r)
  return {
    ...local,
    inventory: payload.inventory ?? local.inventory,
    preferences: payload.preferences ?? local.preferences,
    staples: payload.staples ?? local.staples,
    equipment: payload.equipment ?? local.equipment,
    recipes: [...byKey.values()],
    favorites: payload.favorites ?? local.favorites,
    leftovers: payload.leftovers ?? local.leftovers,
    weekPlan: payload.weekPlan ?? local.weekPlan,
    mealHistory: payload.mealHistory ?? local.mealHistory ?? [],
    weekStart: payload.weekStart || local.weekStart,
    seedVersion: payload.seedVersion ?? local.seedVersion,
    lastEditedBy: payload.lastEditedBy ?? local.lastEditedBy,
    lastEditedAt: payload.lastEditedAt ?? local.lastEditedAt,
  }
}

function sortedById<T extends { id: string }>(items: T[] | undefined): T[] {
  return [...(items ?? [])].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
}

/**
 * What the household shares, in a form that ignores list order and key order. Leaves out
 * lastEditedBy/At (stamped on every push) and weekStart (each phone's own view).
 */
export function payloadFingerprint(payload: SyncPayload): string {
  return stableString({
    inventory: sortedById(payload.inventory),
    preferences: payload.preferences,
    staples: sortedById(payload.staples),
    equipment: sortedById(payload.equipment),
    customRecipes: sortedById(payload.customRecipes),
    favorites: [...(payload.favorites ?? [])].sort(),
    leftovers: sortedById(payload.leftovers),
    weekPlan: sortedById(payload.weekPlan),
    mealHistory: sortedById(payload.mealHistory),
    seedVersion: payload.seedVersion,
  })
}

/** True when this phone has shared changes the server (as of `base`) doesn't have yet. */
export function hasUnsyncedChanges(state: AppState, base: SyncPayload): boolean {
  return payloadFingerprint(toPayloadFromState(state)) !== payloadFingerprint(base)
}

/**
 * 3-way merge: base = server payload as of this phone's last sync, local = this phone,
 * remote = cloud now. Union new items; field-level merge; conflicts keep local + note remote + who.
 */
export function mergeHousehold(
  local: AppState,
  remotePayload: SyncPayload,
  basePayload: SyncPayload | null,
  localBy?: PersonId,
  remoteBy?: PersonId,
): MergeResult {
  if (!basePayload) {
    // No base at all: an install from before sync existed that has never synced. (New installs
    // save their seed data as the base, so their early edits merge normally.) There's nothing to
    // tell which side changed what, so join the household as-is.
    const joined = stateFromPayload(local, remotePayload)
    return {
      state: {
        ...joined,
        weekStart: local.weekStart,
        seedVersion: Math.max(local.seedVersion, remotePayload.seedVersion ?? local.seedVersion),
      },
      conflicts: [],
      basePayload: remotePayload,
    }
  }

  const base = basePayload
  const remoteState = stateFromPayload(local, remotePayload)
  const conflicts: SyncConflict[] = []

  const inv = mergeById<InventoryItem>(
    base.inventory ?? [],
    local.inventory,
    remoteState.inventory,
    'inventory',
    (i) => i.name,
    ['name', 'location', 'quantity', 'urgency', 'notes', 'isLeftover', 'leftoverFromMeal', 'leftoverFromDay', 'addedAt'],
    localBy,
    remoteBy ?? remotePayload.lastEditedBy,
  )
  conflicts.push(...inv.conflicts)

  const leftovers = mergeById<LeftoverLog>(
    base.leftovers ?? [],
    local.leftovers,
    remoteState.leftovers,
    'leftovers',
    (i) => i.name,
    ['name', 'fromMealTitle', 'fromDay', 'quantity', 'notes', 'inventoryItemId', 'createdAt', 'suggestedFor'],
    localBy,
    remoteBy ?? remotePayload.lastEditedBy,
  )
  conflicts.push(...leftovers.conflicts)

  const plan = mergeById<PlannedMeal>(
    base.weekPlan ?? [],
    local.weekPlan,
    remoteState.weekPlan,
    'weekPlan',
    (i) => `${i.day} ${i.title}`,
    [
      'day',
      'mealType',
      'forWhom',
      'cookedBy',
      'title',
      'notes',
      'usesItemIds',
      'needsShopping',
      'ideaKey',
      'recipeId',
      'slotKind',
      'minutes',
      'steps',
      'assignedBy',
      'consumedItems',
      'partialItemIds',
      'completedAt',
    ],
    localBy,
    remoteBy ?? remotePayload.lastEditedBy,
  )
  conflicts.push(...plan.conflicts)

  const history = mergeById<MealHistoryEntry>(
    base.mealHistory ?? [],
    local.mealHistory ?? [],
    remoteState.mealHistory ?? [],
    'mealHistory',
    (i) => `${i.day} ${i.title}`,
    [
      'day',
      'completedAt',
      'title',
      'mealType',
      'forWhom',
      'cookedBy',
      'notes',
      'recipeId',
      'ideaKey',
      'minutes',
      'slotKind',
      'ingredients',
      'fromMealId',
    ],
    localBy,
    remoteBy ?? remotePayload.lastEditedBy,
  )
  conflicts.push(...history.conflicts)

  const staples = mergeById<Staple>(
    base.staples ?? [],
    local.staples,
    remoteState.staples,
    'staples',
    (i) => i.name,
    ['name', 'category', 'notes'],
    localBy,
    remoteBy ?? remotePayload.lastEditedBy,
  )
  conflicts.push(...staples.conflicts)

  const equipment = mergeById<EquipmentItem>(
    base.equipment ?? [],
    local.equipment,
    remoteState.equipment,
    'equipment',
    (i) => i.name,
    ['name', 'notes'],
    localBy,
    remoteBy ?? remotePayload.lastEditedBy,
  )
  conflicts.push(...equipment.conflicts)

  const customBase = base.customRecipes ?? []
  const customLocal = local.recipes.filter((r) => r.source && r.source !== 'seed')
  const customRemote = remotePayload.customRecipes ?? []
  const recipesMerge = mergeById<Recipe & RowMeta>(
    customBase as Array<Recipe & RowMeta>,
    customLocal as Array<Recipe & RowMeta>,
    customRemote as Array<Recipe & RowMeta>,
    'recipes',
    (i) => i.title,
    [
      'title',
      'notes',
      'intro',
      'servings',
      'minutes',
      'priority',
      'heat',
      'style',
      'mealType',
      'forWhom',
      'source',
      'steps',
      'ingredients',
      'ingredientGroups',
      'equipment',
      'serve',
      'variations',
    ],
    localBy,
    remoteBy ?? remotePayload.lastEditedBy,
  )
  conflicts.push(...recipesMerge.conflicts)

  const byKey = new Map(SEED_RECIPES.map((r) => [r.key, structuredClone(r)]))
  for (const r of recipesMerge.items) byKey.set(r.key || r.id, r)

  const prefs = mergePreferences(
    base.preferences,
    local.preferences,
    remoteState.preferences,
    localBy,
    remoteBy ?? remotePayload.lastEditedBy,
  )
  conflicts.push(...prefs.conflicts)

  const favorites = mergeFavorites(base.favorites ?? [], local.favorites, remoteState.favorites)

  const lastEditedAt =
    (local.lastEditedAt ?? '') >= (remotePayload.lastEditedAt ?? '')
      ? local.lastEditedAt
      : remotePayload.lastEditedAt
  const lastEditedBy =
    (local.lastEditedAt ?? '') >= (remotePayload.lastEditedAt ?? '')
      ? local.lastEditedBy ?? localBy
      : remotePayload.lastEditedBy

  const state: AppState = {
    ...local,
    inventory: inv.items,
    leftovers: leftovers.items,
    weekPlan: plan.items,
    mealHistory: history.items,
    staples: staples.items,
    equipment: equipment.items,
    recipes: [...byKey.values()],
    preferences: prefs.preferences,
    favorites,
    // Which week you're looking at is per phone — never taken from the other phone.
    weekStart: local.weekStart,
    seedVersion: Math.max(local.seedVersion, remotePayload.seedVersion ?? local.seedVersion),
    lastEditedBy,
    lastEditedAt,
  }

  return {
    state,
    conflicts,
    basePayload: remotePayload,
  }
}
