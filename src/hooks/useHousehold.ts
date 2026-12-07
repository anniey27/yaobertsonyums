import { useCallback, useEffect, useRef, useState } from 'react'
import { createSeedState } from '../data/seed'
import { mondayOf } from '../lib/dates'
import type { SyncConflict } from '../lib/merge'
import { mergeHousehold, toPayloadFromState } from '../lib/merge'
import { normalizeMeal, restoreConsumedItems } from '../lib/meals'
import { clearSession, loadSession, saveSession, type Session } from '../lib/session'
import { loadState, resetToSeed, saveState } from '../lib/storage'
import { householdExists, pullHousehold, pushHousehold } from '../lib/sync'
import { loadSyncBase, saveSyncBase } from '../lib/syncBase'
import type {
  AppState,
  EquipmentItem,
  InventoryItem,
  LeftoverLog,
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

export function useHousehold() {
  const [state, setState] = useState<AppState>(() => loadState())
  const [session, setSession] = useState<Session | null>(() => loadSession())
  const [ready, setReady] = useState(false)
  const [syncStatus, setSyncStatus] = useState<SyncStatus>('idle')
  const [syncError, setSyncError] = useState<string | null>(null)
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null)
  const [conflicts, setConflicts] = useState<SyncConflict[]>([])
  const skipNextPush = useRef(false)
  const pushTimer = useRef<number | null>(null)
  const bootDone = useRef(false)
  const pushing = useRef(false)
  const stateRef = useRef(state)
  const sessionRef = useRef(session)

  useEffect(() => {
    stateRef.current = state
  }, [state])

  useEffect(() => {
    sessionRef.current = session
  }, [session])

  useEffect(() => {
    setReady(true)
  }, [])

  useEffect(() => {
    if (!ready) return
    saveState(state)
  }, [state, ready])

  const applyRemoteMerge = useCallback((remotePayload: Parameters<typeof mergeHousehold>[1], remoteBy?: PersonId) => {
    const base = loadSyncBase()
    const localBy = sessionRef.current?.person
    const merged = mergeHousehold(stateRef.current, remotePayload, base, localBy, remoteBy)
    skipNextPush.current = true
    setState(merged.state)
    saveSyncBase(merged.basePayload)
    if (merged.conflicts.length) {
      setConflicts((prev) => {
        const byId = new Map(prev.map((c) => [c.id, c]))
        for (const c of merged.conflicts) byId.set(c.id, c)
        return [...byId.values()]
      })
    }
    return merged
  }, [])

  const pullNow = useCallback(
    async (reason: string) => {
      setSyncStatus('syncing')
      setSyncError(null)
      try {
        const remote = await pullHousehold()
        if (remote) {
          applyRemoteMerge(remote.payload, remote.envelope.updatedBy)
          setLastSyncedAt(remote.envelope.updatedAt)
        } else if (reason === 'ensure' || reason === 'boot') {
          const person = sessionRef.current?.person ?? 'annie'
          const envelope = await pushHousehold(stateRef.current, person)
          saveSyncBase(toPayloadFromState(stateRef.current))
          setLastSyncedAt(envelope.updatedAt)
        }
        setSyncStatus('ok')
        return remote
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Sync failed'
        setSyncError(msg)
        setSyncStatus(navigator.onLine === false ? 'offline' : 'error')
        throw err
      }
    },
    [applyRemoteMerge],
  )

  /** Pull → 3-way merge → push, so we don't clobber the other phone. */
  const pushNow = useCallback(
    async (person: PersonId, snapshot?: AppState) => {
      if (pushing.current) return
      pushing.current = true
      setSyncStatus('syncing')
      setSyncError(null)
      try {
        let working = snapshot ?? stateRef.current
        try {
          const remote = await pullHousehold()
          if (remote) {
            const merged = mergeHousehold(
              working,
              remote.payload,
              loadSyncBase(),
              person,
              remote.envelope.updatedBy,
            )
            working = merged.state
            skipNextPush.current = true
            setState(merged.state)
            if (merged.conflicts.length) {
              setConflicts((prev) => {
                const byId = new Map(prev.map((c) => [c.id, c]))
                for (const c of merged.conflicts) byId.set(c.id, c)
                return [...byId.values()]
              })
            }
            saveSyncBase(merged.basePayload)
          }
        } catch {
          /* push local anyway if pull fails */
        }
        const envelope = await pushHousehold(working, person)
        saveSyncBase(toPayloadFromState(working))
        setLastSyncedAt(envelope.updatedAt)
        setSyncStatus('ok')
        return envelope
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Sync failed'
        setSyncError(msg)
        setSyncStatus(navigator.onLine === false ? 'offline' : 'error')
        throw err
      } finally {
        pushing.current = false
      }
    },
    [],
  )

  const choosePerson = useCallback(
    async (person: PersonId) => {
      const next: Session = { person }
      saveSession(next)
      setSession(next)
      const exists = await householdExists()
      if (exists) {
        await pullNow('boot')
      } else {
        await pushNow(person, stateRef.current)
      }
      setState((prev) => ({
        ...prev,
        lastEditedBy: person,
        lastEditedAt: nowIso(),
      }))
    },
    [pullNow, pushNow],
  )

  const setPerson = useCallback((person: PersonId) => {
    const next = { person }
    saveSession(next)
    setSession(next)
  }, [])

  const clearPerson = useCallback(() => {
    clearSession()
    setSession(null)
  }, [])

  const dismissConflicts = useCallback(() => setConflicts([]), [])

  const takeRemoteConflict = useCallback((conflict: SyncConflict) => {
    setState((prev) => {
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
        case 'weekStart':
          next.weekStart = conflict.remoteValue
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
  }, [])

  useEffect(() => {
    if (!ready) return
    let cancelled = false

    ;(async () => {
      try {
        if (!bootDone.current) {
          bootDone.current = true
          await pullNow(sessionRef.current ? 'boot' : 'ensure')
        }
      } catch {
        /* keep local */
      }
    })()

    if (!session) return

    const poll = window.setInterval(() => {
      if (cancelled || document.visibilityState === 'hidden') return
      pullNow('poll').catch(() => undefined)
    }, 20_000)

    const onFocus = () => {
      pullNow('focus').catch(() => undefined)
    }
    window.addEventListener('focus', onFocus)
    document.addEventListener('visibilitychange', onFocus)

    return () => {
      cancelled = true
      window.clearInterval(poll)
      window.removeEventListener('focus', onFocus)
      document.removeEventListener('visibilitychange', onFocus)
    }
  }, [ready, session, pullNow])

  useEffect(() => {
    if (!ready || !session) return
    if (skipNextPush.current) {
      skipNextPush.current = false
      return
    }
    if (pushTimer.current) window.clearTimeout(pushTimer.current)
    pushTimer.current = window.setTimeout(() => {
      const s = sessionRef.current
      if (!s) return
      pushNow(s.person).catch(() => undefined)
    }, 900)
    return () => {
      if (pushTimer.current) window.clearTimeout(pushTimer.current)
    }
  }, [state, ready, session, pushNow])

  function update(partial: Partial<AppState> | ((prev: AppState) => AppState)) {
    setState((prev) => {
      const person = sessionRef.current?.person
      const next = typeof partial === 'function' ? partial(prev) : { ...prev, ...partial }
      if (!person) return next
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
    update((prev) => {
      const others = prev.weekPlan.filter((m) => m.id !== normalized.id)
      const replaced = others.filter(
        (m) =>
          m.day === normalized.day &&
          m.mealType === normalized.mealType &&
          m.forWhom === normalized.forWhom &&
          m.slotKind === normalized.slotKind,
      )
      const filtered = others.filter((m) => !replaced.some((r) => r.id === m.id))

      // Free anything the replaced slot had taken, then apply this meal’s consumption.
      let inventory = replaced.reduce((inv, old) => restoreConsumedItems(inv, old), prev.inventory)
      if (normalized.slotKind === 'meal') {
        const drop = new Set((normalized.consumedItems ?? []).map((i) => i.id))
        inventory = inventory.filter((i) => !drop.has(i.id))
        const partial = new Set(normalized.partialItemIds ?? [])
        if (partial.size) {
          inventory = inventory.map((i) => {
            if (!partial.has(i.id)) return i
            const tag = '[partial use planned]'
            if (i.notes?.includes(tag)) return i
            return { ...i, notes: i.notes ? `${i.notes} ${tag}` : tag }
          })
        }
      }

      return {
        ...prev,
        inventory,
        weekPlan: [...filtered, normalized].sort((a, b) => {
          const day = a.day.localeCompare(b.day)
          if (day !== 0) return day
          if (a.mealType === b.mealType) return a.forWhom.localeCompare(b.forWhom)
          return a.mealType === 'lunch' ? -1 : 1
        }),
      }
    })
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

  function shiftWeek(deltaWeeks: number) {
    update((prev) => {
      const [y, m, d] = prev.weekStart.split('-').map(Number)
      const date = new Date(y, m - 1, d)
      date.setDate(date.getDate() + deltaWeeks * 7)
      const weekStart = mondayOf(date)
      // Keep assigned meals — days are absolute ISO dates, so arrowing weeks must not wipe them
      return { ...prev, weekStart }
    })
  }

  /** Snap the visible week to the Monday that contains today. */
  function goToCurrentWeek() {
    update((prev) => {
      const weekStart = mondayOf(new Date())
      if (prev.weekStart === weekStart) return prev
      return { ...prev, weekStart }
    })
  }

  function reset() {
    skipNextPush.current = true
    const fresh = resetToSeed()
    setState(fresh)
    const s = sessionRef.current
    if (s) {
      window.setTimeout(() => {
        pushNow(s.person, fresh).catch(() => undefined)
      }, 0)
    }
  }

  function syncNow() {
    const s = sessionRef.current
    pullNow('manual')
      .then(() => (s ? pushNow(s.person) : undefined))
      .catch(() => undefined)
  }

  return {
    state: state ?? createSeedState(),
    ready,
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
    shiftWeek,
    goToCurrentWeek,
    reset,
  }
}
