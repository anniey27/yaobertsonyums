import { useCallback, useEffect, useRef, useState } from 'react'
import { mondayOf } from '../lib/dates'
import type { SyncConflict } from '../lib/merge'
import {
  hasUnsyncedChanges,
  mergeHousehold,
  payloadFingerprint,
  toPayloadFromState,
} from '../lib/merge'
import { historyEntryFromMeal } from '../lib/history'
import { normalizeMeal, placeMealInPlan, restoreConsumedItems } from '../lib/meals'
import { clearSession, loadSession, saveSession, type Session } from '../lib/session'
import { hasSavedState, loadState, resetToSeed, saveState } from '../lib/storage'
import { pullHousehold, pushHousehold, type SyncPayload } from '../lib/sync'
import { loadSyncBase, saveSyncBase } from '../lib/syncBase'
import type {
  AppState,
  EquipmentItem,
  InventoryItem,
  LeftoverLog,
  MealHistoryEntry,
  MealType,
  PersonId,
  PlannedMeal,
  PreferenceProfile,
  Recipe,
  Staple,
} from '../types'

function uid(prefix: string): string {
  return `${prefix}-${Math.random().toString(36).slice(2, 9)}`
}

function nowIso(): string {
  return new Date().toISOString()
}

export type SyncStatus = 'idle' | 'syncing' | 'ok' | 'error' | 'offline'

/** Wait this long after the last edit before pushing. */
const PUSH_DEBOUNCE_MS = 900
const POLL_MS = 20_000

/**
 * Local state plus the sync base. A brand-new phone starts from seed data, so the seed is what it
 * and the household have in common: saving it as the base right away means edits made before the
 * first successful sync (say, an offline first launch) merge in instead of being replaced.
 */
function loadInitial(): { state: AppState; base: SyncPayload | null } {
  const freshInstall = !hasSavedState()
  const state = loadState()
  let base = loadSyncBase()
  if (!base && freshInstall) {
    base = toPayloadFromState(state)
    saveSyncBase(base)
  }
  return { state, base }
}

export function useHousehold() {
  const [initial] = useState(loadInitial)
  const [state, setState] = useState<AppState>(initial.state)
  const [session, setSession] = useState<Session | null>(() => loadSession())
  const [syncStatus, setSyncStatus] = useState<SyncStatus>('idle')
  const [syncError, setSyncError] = useState<string | null>(null)
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null)
  const [conflicts, setConflicts] = useState<SyncConflict[]>([])

  // The refs are the source of truth for sync code that resumes after a network await.
  // commit() updates stateRef synchronously, so a merge always builds on the newest edits
  // instead of a snapshot taken before the request went out.
  const stateRef = useRef(state)
  const sessionRef = useRef(session)
  /** The server payload as of this phone's last pull or push — the 3-way merge base. */
  const baseRef = useRef<SyncPayload | null>(initial.base)
  const bootDone = useRef(false)
  const syncing = useRef(false)
  const syncAgain = useRef(false)

  useEffect(() => {
    saveState(state)
  }, [state])

  const commit = useCallback((next: AppState | ((prev: AppState) => AppState)) => {
    const value = typeof next === 'function' ? next(stateRef.current) : next
    if (value === stateRef.current) return
    stateRef.current = value
    setState(value)
  }, [])

  const setBase = useCallback((payload: SyncPayload) => {
    baseRef.current = payload
    saveSyncBase(payload)
  }, [])

  const addConflicts = useCallback((found: SyncConflict[]) => {
    if (!found.length) return
    setConflicts((prev) => {
      const byId = new Map(prev.map((c) => [c.id, c]))
      for (const c of found) byId.set(c.id, c)
      return [...byId.values()]
    })
  }, [])

  /** One round: pull → merge into the latest local state → push if this phone has unsynced edits. */
  const syncOnce = useCallback(async () => {
    // A failed pull throws here, so we never push blind over the other phone's changes.
    const remote = await pullHousehold()
    if (remote) {
      const before = stateRef.current
      const merged = mergeHousehold(
        before,
        remote.payload,
        baseRef.current,
        sessionRef.current?.person,
        remote.envelope.updatedBy,
      )
      // Most polls bring nothing new; skip the re-render (and localStorage write) when so.
      if (
        payloadFingerprint(toPayloadFromState(merged.state)) !==
        payloadFingerprint(toPayloadFromState(before))
      ) {
        commit(merged.state)
      }
      setBase(merged.basePayload)
      addConflicts(merged.conflicts)
      setLastSyncedAt(remote.envelope.updatedAt)
    }

    // Nothing in the cloud yet: seed it from this phone, even before anyone is picked.
    const person = sessionRef.current?.person ?? (remote ? undefined : 'annie')
    if (!person) return
    const base = baseRef.current
    if (remote && base && !hasUnsyncedChanges(stateRef.current, base)) return

    const pushed = await pushHousehold(stateRef.current, person)
    setBase(pushed.payload)
    setLastSyncedAt(pushed.envelope.updatedAt)
  }, [commit, setBase, addConflicts])

  /**
   * Run sync rounds one at a time. A request that arrives mid-round queues one more round, so an
   * edit made while a request is in flight still goes out.
   */
  const sync = useCallback(async () => {
    if (syncing.current) {
      syncAgain.current = true
      return
    }
    syncing.current = true
    setSyncStatus('syncing')
    setSyncError(null)
    try {
      do {
        syncAgain.current = false
        await syncOnce()
      } while (syncAgain.current)
      setSyncStatus('ok')
    } catch (err) {
      setSyncError(err instanceof Error ? err.message : 'Sync failed')
      setSyncStatus(navigator.onLine === false ? 'offline' : 'error')
    } finally {
      syncing.current = false
    }
  }, [syncOnce])

  const setPerson = useCallback((person: PersonId) => {
    const next = { person }
    saveSession(next)
    sessionRef.current = next
    setSession(next)
  }, [])

  const choosePerson = useCallback(
    async (person: PersonId) => {
      setPerson(person)
      await sync()
    },
    [setPerson, sync],
  )

  const clearPerson = useCallback(() => {
    clearSession()
    sessionRef.current = null
    setSession(null)
  }, [])

  const dismissConflicts = useCallback(() => setConflicts([]), [])

  const takeRemoteConflict = useCallback(
    (conflict: SyncConflict) => {
      commit((prev) => {
        const next = { ...prev }
        const apply = <T extends { id: string }>(list: T[], patch: (item: T) => T): T[] =>
          list.map((item) => (item.id === conflict.itemId ? patch(item) : item))

        switch (conflict.collection) {
          case 'inventory':
            next.inventory = apply(prev.inventory, (item) => ({
              ...item,
              [conflict.field]: conflict.remoteValue,
              updatedBy: conflict.remoteBy,
              updatedAt: nowIso(),
            })) as InventoryItem[]
            break
          case 'leftovers':
            next.leftovers = apply(prev.leftovers, (item) => ({
              ...item,
              [conflict.field]: conflict.remoteValue,
              updatedBy: conflict.remoteBy,
              updatedAt: nowIso(),
            })) as LeftoverLog[]
            break
          case 'weekPlan':
            next.weekPlan = apply(prev.weekPlan, (item) => ({
              ...item,
              [conflict.field]:
                conflict.field === 'usesItemIds' || conflict.field === 'needsShopping' || conflict.field === 'steps'
                  ? JSON.parse(conflict.remoteValue || '[]')
                  : conflict.remoteValue,
              updatedBy: conflict.remoteBy,
              updatedAt: nowIso(),
            })) as PlannedMeal[]
            break
          case 'mealHistory':
            next.mealHistory = apply(prev.mealHistory ?? [], (item) => ({
              ...item,
              [conflict.field]:
                conflict.field === 'ingredients'
                  ? JSON.parse(conflict.remoteValue || '[]')
                  : conflict.remoteValue,
              updatedBy: conflict.remoteBy,
              updatedAt: nowIso(),
            })) as MealHistoryEntry[]
            break
          case 'staples':
            next.staples = apply(prev.staples, (item) => ({
              ...item,
              [conflict.field]: conflict.remoteValue,
              updatedBy: conflict.remoteBy,
              updatedAt: nowIso(),
            })) as Staple[]
            break
          case 'equipment':
            next.equipment = apply(prev.equipment, (item) => ({
              ...item,
              [conflict.field]: conflict.remoteValue,
              updatedBy: conflict.remoteBy,
              updatedAt: nowIso(),
            })) as EquipmentItem[]
            break
          case 'preferences': {
            if (conflict.itemId === 'annie' || conflict.itemId === 'drew') {
              next.preferences = {
                ...prev.preferences,
                [conflict.itemId]: {
                  ...prev.preferences[conflict.itemId as 'annie' | 'drew'],
                  [conflict.field]: conflict.remoteValue,
                },
              }
            } else {
              next.preferences = {
                ...prev.preferences,
                [conflict.field]: conflict.remoteValue,
              }
            }
            break
          }
          default:
            break
        }
        next.lastEditedBy = sessionRef.current?.person
        next.lastEditedAt = nowIso()
        return next
      })
      setConflicts((prev) => prev.filter((c) => c.id !== conflict.id))
    },
    [commit],
  )

  // First sync on launch, then poll while visible and sync on focus / when the app is hidden
  // (hiding flushes pending edits before the phone suspends the page).
  useEffect(() => {
    if (!bootDone.current) {
      bootDone.current = true
      void sync()
    }
    if (!session) return

    const poll = window.setInterval(() => {
      if (document.visibilityState === 'hidden') return
      void sync()
    }, POLL_MS)

    const onFocus = () => {
      void sync()
    }
    window.addEventListener('focus', onFocus)
    document.addEventListener('visibilitychange', onFocus)

    return () => {
      window.clearInterval(poll)
      window.removeEventListener('focus', onFocus)
      document.removeEventListener('visibilitychange', onFocus)
    }
  }, [session, sync])

  // Push shortly after local edits. "Unsynced" is measured against the server base, so a merge
  // that only pulled in the other phone's changes doesn't trigger a push, and an edit that a pull
  // landed on top of still does.
  useEffect(() => {
    if (!session) return
    const base = baseRef.current
    if (!base || !hasUnsyncedChanges(state, base)) return
    const timer = window.setTimeout(() => {
      void sync()
    }, PUSH_DEBOUNCE_MS)
    return () => window.clearTimeout(timer)
  }, [state, session, sync])

  function update(partial: Partial<AppState> | ((prev: AppState) => AppState)) {
    commit((prev) => {
      const person = sessionRef.current?.person
      const next = typeof partial === 'function' ? partial(prev) : { ...prev, ...partial }
      if (!person || next === prev) return next
      return {
        ...next,
        lastEditedBy: person,
        lastEditedAt: nowIso(),
      }
    })
  }

  function stamp<T extends object>(item: T): T & { updatedBy?: PersonId; updatedAt?: string } {
    const person = sessionRef.current?.person
    if (!person) return item
    return { ...item, updatedBy: person, updatedAt: nowIso() }
  }

  function addItem(item: Omit<InventoryItem, 'id' | 'addedAt'> & { id?: string }) {
    const next = stamp({
      id: item.id ?? uid('item'),
      addedAt: nowIso().slice(0, 10),
      name: item.name,
      location: item.location,
      quantity: item.quantity,
      urgency: item.urgency,
      notes: item.notes,
      isLeftover: item.isLeftover,
      leftoverFromMeal: item.leftoverFromMeal,
      leftoverFromDay: item.leftoverFromDay,
    })
    update((prev) => ({ ...prev, inventory: [next, ...prev.inventory] }))
    return next
  }

  function addItems(items: Array<Omit<InventoryItem, 'id' | 'addedAt'> & { id?: string }>) {
    const stamped = items.map((item) =>
      stamp({
        id: item.id ?? uid('item'),
        addedAt: nowIso().slice(0, 10),
        name: item.name,
        location: item.location,
        quantity: item.quantity,
        urgency: item.urgency,
        notes: item.notes,
        isLeftover: item.isLeftover,
        leftoverFromMeal: item.leftoverFromMeal,
        leftoverFromDay: item.leftoverFromDay,
      }),
    )
    update((prev) => ({ ...prev, inventory: [...stamped, ...prev.inventory] }))
  }

  function editItem(id: string, patch: Partial<InventoryItem>) {
    update((prev) => ({
      ...prev,
      inventory: prev.inventory.map((i) => (i.id === id ? stamp({ ...i, ...patch }) : i)),
    }))
  }

  function removeItem(id: string) {
    update((prev) => ({
      ...prev,
      inventory: prev.inventory.filter((i) => i.id !== id),
      leftovers: prev.leftovers.filter((l) => l.inventoryItemId !== id),
    }))
  }

  function setPreferences(preferences: PreferenceProfile) {
    update({ preferences })
  }

  function addStaple(staple: Omit<Staple, 'id'> & { id?: string }) {
    const next = stamp({ id: staple.id ?? uid('staple'), ...staple })
    update((prev) => ({ ...prev, staples: [...prev.staples, next] }))
  }

  function removeStaple(id: string) {
    update((prev) => ({
      ...prev,
      staples: prev.staples.filter((s) => s.id !== id),
    }))
  }

  function addEquipment(item: Omit<EquipmentItem, 'id'> & { id?: string }) {
    const next = stamp({ id: item.id ?? uid('equip'), name: item.name, notes: item.notes })
    update((prev) => ({ ...prev, equipment: [...prev.equipment, next] }))
  }

  function removeEquipment(id: string) {
    update((prev) => ({
      ...prev,
      equipment: prev.equipment.filter((e) => e.id !== id),
    }))
  }

  function addRecipe(recipe: Recipe) {
    const stamped = stamp(recipe)
    update((prev) => ({
      ...prev,
      recipes: [stamped, ...prev.recipes.filter((r) => r.key !== recipe.key && r.id !== recipe.id)],
    }))
  }

  function toggleFavorite(recipeId: string) {
    update((prev) => {
      const has = prev.favorites.includes(recipeId)
      return {
        ...prev,
        favorites: has ? prev.favorites.filter((id) => id !== recipeId) : [...prev.favorites, recipeId],
      }
    })
  }

  function logLeftover(input: {
    name: string
    fromMealTitle?: string
    fromDay?: string
    quantity?: string
    notes?: string
    suggestedFor?: MealType | 'either'
  }) {
    const inventoryItem = stamp({
      id: uid('leftover'),
      name: input.name.startsWith('Leftover') ? input.name : `Leftover ${input.name}`,
      location: 'fridge' as const,
      quantity: input.quantity ?? 'leftovers',
      urgency: 'use-soon' as const,
      notes: input.notes,
      addedAt: nowIso().slice(0, 10),
      isLeftover: true,
      leftoverFromMeal: input.fromMealTitle,
      leftoverFromDay: input.fromDay,
    })
    const log = stamp({
      id: uid('lo'),
      name: input.name,
      fromMealTitle: input.fromMealTitle,
      fromDay: input.fromDay,
      quantity: input.quantity ?? 'leftovers',
      notes: input.notes,
      inventoryItemId: inventoryItem.id,
      createdAt: inventoryItem.addedAt,
      suggestedFor: input.suggestedFor ?? 'either',
    })
    update((prev) => ({
      ...prev,
      inventory: [inventoryItem, ...prev.inventory],
      leftovers: [log, ...prev.leftovers],
    }))
    return log
  }

  function removeLeftover(id: string) {
    update((prev) => {
      const lo = prev.leftovers.find((l) => l.id === id)
      return {
        ...prev,
        leftovers: prev.leftovers.filter((l) => l.id !== id),
        inventory: lo?.inventoryItemId
          ? prev.inventory.filter((i) => i.id !== lo.inventoryItemId)
          : prev.inventory,
      }
    })
  }

  function setMeal(meal: PlannedMeal) {
    const person = sessionRef.current?.person
    const normalized = stamp(
      normalizeMeal({
        ...meal,
        assignedBy: meal.assignedBy ?? person,
      }),
    )
    update((prev) => ({
      ...prev,
      ...placeMealInPlan(prev.inventory, prev.weekPlan, normalized),
    }))
  }

  function clearMeal(id: string) {
    update((prev) => {
      const meal = prev.weekPlan.find((m) => m.id === id)
      const inventory = meal ? restoreConsumedItems(prev.inventory, meal) : prev.inventory
      return {
        ...prev,
        inventory,
        weekPlan: prev.weekPlan.filter((m) => m.id !== id),
      }
    })
  }

  /** Mark a calendar meal done → append to history (idempotent per meal id). */
  function completeMeal(id: string) {
    update((prev) => {
      const meal = prev.weekPlan.find((m) => m.id === id)
      if (!meal) return prev
      if (meal.completedAt) return prev
      if ((prev.mealHistory ?? []).some((h) => h.fromMealId === id)) {
        return {
          ...prev,
          weekPlan: prev.weekPlan.map((m) =>
            m.id === id ? stamp({ ...m, completedAt: m.completedAt || nowIso() }) : m,
          ),
        }
      }
      const completedAt = nowIso()
      const entry = stamp(historyEntryFromMeal(meal, prev.inventory, completedAt, uid('hist')))
      return {
        ...prev,
        weekPlan: prev.weekPlan.map((m) =>
          m.id === id ? stamp({ ...m, completedAt }) : m,
        ),
        mealHistory: [entry, ...(prev.mealHistory ?? [])],
      }
    })
  }

  function removeHistoryEntry(id: string) {
    update((prev) => ({
      ...prev,
      mealHistory: (prev.mealHistory ?? []).filter((h) => h.id !== id),
    }))
  }

  // The visible week is this phone's own view: it isn't stamped as a household edit or synced.
  function shiftWeek(deltaWeeks: number) {
    commit((prev) => {
      const [y, m, d] = prev.weekStart.split('-').map(Number)
      const date = new Date(y, m - 1, d)
      date.setDate(date.getDate() + deltaWeeks * 7)
      // Keep assigned meals — days are absolute ISO dates, so arrowing weeks must not wipe them
      return { ...prev, weekStart: mondayOf(date) }
    })
  }

  /** Snap the visible week to the Monday that contains today. */
  function goToCurrentWeek() {
    commit((prev) => {
      const weekStart = mondayOf(new Date())
      if (prev.weekStart === weekStart) return prev
      return { ...prev, weekStart }
    })
  }

  /** Back to seed data. The merge sends it out as ordinary local edits on the next sync. */
  function reset() {
    commit(resetToSeed())
  }

  function syncNow() {
    void sync()
  }

  return {
    state,
    session,
    syncStatus,
    syncError,
    lastSyncedAt,
    conflicts,
    dismissConflicts,
    takeRemoteConflict,
    choosePerson,
    setPerson,
    clearPerson,
    syncNow,
    addItem,
    addItems,
    editItem,
    removeItem,
    setPreferences,
    addStaple,
    removeStaple,
    addEquipment,
    removeEquipment,
    addRecipe,
    toggleFavorite,
    logLeftover,
    removeLeftover,
    setMeal,
    clearMeal,
    completeMeal,
    removeHistoryEntry,
    shiftWeek,
    goToCurrentWeek,
    reset,
  }
}
