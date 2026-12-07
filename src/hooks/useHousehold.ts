import { useCallback, useEffect, useRef, useState } from 'react'
import { createSeedState } from '../data/seed'
import { mondayOf } from '../lib/dates'
import { normalizeMeal } from '../lib/meals'
import { clearSession, loadSession, saveSession, type Session } from '../lib/session'
import { loadState, resetToSeed, saveState } from '../lib/storage'
import {
  householdExists,
  mergeSyncPayload,
  pullHousehold,
  pushHousehold,
} from '../lib/sync'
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

export type SyncStatus = 'idle' | 'syncing' | 'ok' | 'error' | 'offline'

export function useHousehold() {
  const [state, setState] = useState<AppState>(() => loadState())
  const [session, setSession] = useState<Session | null>(() => loadSession())
  const [ready, setReady] = useState(false)
  const [syncStatus, setSyncStatus] = useState<SyncStatus>('idle')
  const [syncError, setSyncError] = useState<string | null>(null)
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null)
  const skipNextPush = useRef(false)
  const pushTimer = useRef<number | null>(null)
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

  const pullNow = useCallback(async (code: string, reason: string) => {
    setSyncStatus('syncing')
    setSyncError(null)
    try {
      const remote = await pullHousehold(code)
      if (remote) {
        skipNextPush.current = true
        setState((prev) => mergeSyncPayload(prev, remote.payload))
        setLastSyncedAt(remote.envelope.updatedAt)
      } else if (reason === 'join') {
        throw new Error('No household found for that code. Check with Annie/Drew, or create one.')
      }
      setSyncStatus('ok')
      return remote
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Sync failed'
      setSyncError(msg)
      setSyncStatus(navigator.onLine === false ? 'offline' : 'error')
      throw err
    }
  }, [])

  const pushNow = useCallback(async (code: string, person: PersonId, snapshot?: AppState) => {
    setSyncStatus('syncing')
    setSyncError(null)
    try {
      const envelope = await pushHousehold(code, snapshot ?? stateRef.current, person)
      setLastSyncedAt(envelope.updatedAt)
      setSyncStatus('ok')
      return envelope
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Sync failed'
      setSyncError(msg)
      setSyncStatus(navigator.onLine === false ? 'offline' : 'error')
      throw err
    }
  }, [])

  const joinHousehold = useCallback(
    async (input: { person: PersonId; householdCode: string; mode: 'create' | 'join' }) => {
      const code = input.householdCode.trim().toUpperCase()
      if (input.mode === 'join') {
        await pullNow(code, 'join')
      } else {
        const exists = await householdExists(code)
        if (exists) {
          // Creating with an existing code → join instead
          await pullNow(code, 'join')
        } else {
          // First phone: push current (seed or local) state as the shared notebook
          await pushNow(code, input.person, stateRef.current)
        }
      }
      const next: Session = { person: input.person, householdCode: code }
      saveSession(next)
      setSession(next)
      setState((prev) => ({
        ...prev,
        lastEditedBy: input.person,
        lastEditedAt: new Date().toISOString(),
      }))
    },
    [pullNow, pushNow],
  )

  const setPerson = useCallback((person: PersonId) => {
    setSession((prev) => {
      if (!prev) return prev
      const next = { ...prev, person }
      saveSession(next)
      return next
    })
  }, [])

  const leaveHousehold = useCallback(() => {
    clearSession()
    setSession(null)
    setSyncStatus('idle')
    setLastSyncedAt(null)
  }, [])

  // Initial pull + polling while signed into a household
  useEffect(() => {
    if (!ready || !session) return
    let cancelled = false
    ;(async () => {
      try {
        await pullNow(session.householdCode, 'boot')
      } catch {
        /* keep local; status already set */
      }
    })()

    const poll = window.setInterval(() => {
      if (cancelled || document.visibilityState === 'hidden') return
      pullNow(session.householdCode, 'poll').catch(() => undefined)
    }, 20_000)

    const onFocus = () => {
      pullNow(session.householdCode, 'focus').catch(() => undefined)
    }
    window.addEventListener('focus', onFocus)
    document.addEventListener('visibilitychange', onFocus)

    return () => {
      cancelled = true
      window.clearInterval(poll)
      window.removeEventListener('focus', onFocus)
      document.removeEventListener('visibilitychange', onFocus)
    }
  }, [ready, session?.householdCode, pullNow])

  // Debounced push after local edits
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
      pushNow(s.householdCode, s.person).catch(() => undefined)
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
        lastEditedAt: new Date().toISOString(),
      }
    })
  }

  function addItem(item: Omit<InventoryItem, 'id' | 'addedAt'> & { id?: string }) {
    const next: InventoryItem = {
      id: item.id ?? uid('item'),
      addedAt: new Date().toISOString().slice(0, 10),
      name: item.name,
      location: item.location,
      quantity: item.quantity,
      urgency: item.urgency,
      notes: item.notes,
      isLeftover: item.isLeftover,
      leftoverFromMeal: item.leftoverFromMeal,
      leftoverFromDay: item.leftoverFromDay,
    }
    update((prev) => ({ ...prev, inventory: [next, ...prev.inventory] }))
    return next
  }

  function addItems(items: Array<Omit<InventoryItem, 'id' | 'addedAt'> & { id?: string }>) {
    const stamped = items.map((item) => ({
      id: item.id ?? uid('item'),
      addedAt: new Date().toISOString().slice(0, 10),
      name: item.name,
      location: item.location,
      quantity: item.quantity,
      urgency: item.urgency,
      notes: item.notes,
      isLeftover: item.isLeftover,
      leftoverFromMeal: item.leftoverFromMeal,
      leftoverFromDay: item.leftoverFromDay,
    }))
    update((prev) => ({ ...prev, inventory: [...stamped, ...prev.inventory] }))
  }

  function editItem(id: string, patch: Partial<InventoryItem>) {
    update((prev) => ({
      ...prev,
      inventory: prev.inventory.map((i) => (i.id === id ? { ...i, ...patch } : i)),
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
    const next: Staple = { id: staple.id ?? uid('staple'), ...staple }
    update((prev) => ({ ...prev, staples: [...prev.staples, next] }))
  }

  function removeStaple(id: string) {
    update((prev) => ({
      ...prev,
      staples: prev.staples.filter((s) => s.id !== id),
    }))
  }

  function addEquipment(item: Omit<EquipmentItem, 'id'> & { id?: string }) {
    const next: EquipmentItem = { id: item.id ?? uid('equip'), name: item.name, notes: item.notes }
    update((prev) => ({ ...prev, equipment: [...prev.equipment, next] }))
  }

  function removeEquipment(id: string) {
    update((prev) => ({
      ...prev,
      equipment: prev.equipment.filter((e) => e.id !== id),
    }))
  }

  function addRecipe(recipe: Recipe) {
    update((prev) => ({
      ...prev,
      recipes: [recipe, ...prev.recipes.filter((r) => r.key !== recipe.key && r.id !== recipe.id)],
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
    const inventoryItem: InventoryItem = {
      id: uid('leftover'),
      name: input.name.startsWith('Leftover') ? input.name : `Leftover ${input.name}`,
      location: 'fridge',
      quantity: input.quantity ?? 'leftovers',
      urgency: 'use-soon',
      notes: input.notes,
      addedAt: new Date().toISOString().slice(0, 10),
      isLeftover: true,
      leftoverFromMeal: input.fromMealTitle,
      leftoverFromDay: input.fromDay,
    }
    const log: LeftoverLog = {
      id: uid('lo'),
      name: input.name,
      fromMealTitle: input.fromMealTitle,
      fromDay: input.fromDay,
      quantity: input.quantity ?? 'leftovers',
      notes: input.notes,
      inventoryItemId: inventoryItem.id,
      createdAt: inventoryItem.addedAt,
      suggestedFor: input.suggestedFor ?? 'either',
    }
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
    const normalized = normalizeMeal({
      ...meal,
      assignedBy: meal.assignedBy ?? person,
    })
    update((prev) => {
      const others = prev.weekPlan.filter((m) => m.id !== normalized.id)
      const filtered = others.filter(
        (m) =>
          !(
            m.day === normalized.day &&
            m.mealType === normalized.mealType &&
            m.forWhom === normalized.forWhom &&
            m.slotKind === normalized.slotKind
          ),
      )
      return {
        ...prev,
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
    update((prev) => ({
      ...prev,
      weekPlan: prev.weekPlan.filter((m) => m.id !== id),
    }))
  }

  function shiftWeek(deltaWeeks: number) {
    update((prev) => {
      const [y, m, d] = prev.weekStart.split('-').map(Number)
      const date = new Date(y, m - 1, d)
      date.setDate(date.getDate() + deltaWeeks * 7)
      const weekStart = mondayOf(date)
      return { ...prev, weekStart, weekPlan: [] }
    })
  }

  function reset() {
    skipNextPush.current = true
    const fresh = resetToSeed()
    setState(fresh)
    const s = sessionRef.current
    if (s) {
      window.setTimeout(() => {
        pushNow(s.householdCode, s.person, fresh).catch(() => undefined)
      }, 0)
    }
  }

  function syncNow() {
    const s = sessionRef.current
    if (!s) return
    pullNow(s.householdCode, 'manual')
      .then(() => pushNow(s.householdCode, s.person))
      .catch(() => undefined)
  }

  return {
    state: state ?? createSeedState(),
    ready,
    session,
    syncStatus,
    syncError,
    lastSyncedAt,
    joinHousehold,
    setPerson,
    leaveHousehold,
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
    reset,
  }
}
