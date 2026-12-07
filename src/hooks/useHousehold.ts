import { useEffect, useState } from 'react'
import { createSeedState } from '../data/seed'
import { mondayOf } from '../lib/dates'
import { normalizeMeal, suggestTurkeyLunch, suggestWeek } from '../lib/meals'
import { loadState, resetToSeed, saveState } from '../lib/storage'
import type {
  AppState,
  EquipmentItem,
  InventoryItem,
  PlannedMeal,
  PreferenceProfile,
  Staple,
} from '../types'

function uid(prefix: string): string {
  return `${prefix}-${Math.random().toString(36).slice(2, 9)}`
}

export function useHousehold() {
  const [state, setState] = useState<AppState>(() => loadState())
  const [ready, setReady] = useState(false)

  useEffect(() => {
    setReady(true)
  }, [])

  useEffect(() => {
    if (!ready) return
    saveState(state)
  }, [state, ready])

  function update(partial: Partial<AppState> | ((prev: AppState) => AppState)) {
    setState((prev) => (typeof partial === 'function' ? partial(prev) : { ...prev, ...partial }))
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
    }
    update((prev) => ({ ...prev, inventory: [next, ...prev.inventory] }))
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

  function setMeal(meal: PlannedMeal) {
    const normalized = normalizeMeal(meal)
    update((prev) => {
      const others = prev.weekPlan.filter((m) => m.id !== normalized.id)
      // Also replace same day+type+person slot if id differs
      const filtered = others.filter(
        (m) =>
          !(
            m.day === normalized.day &&
            m.mealType === normalized.mealType &&
            m.forWhom === normalized.forWhom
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

  function generateWeek(replaceAll = true) {
    update((prev) => {
      const weekStart = prev.weekStart || mondayOf(new Date())
      const lunches = prev.weekPlan.filter((m) => (m.mealType ?? 'dinner') === 'lunch')
      const existingDinners = replaceAll
        ? []
        : prev.weekPlan.filter((m) => (m.mealType ?? 'dinner') === 'dinner')
      const dinners = suggestWeek(prev.inventory, weekStart, existingDinners)
      let weekPlan = [...dinners, ...lunches]
      const turkeyLunch = suggestTurkeyLunch(prev.inventory, weekStart, weekPlan)
      if (turkeyLunch) weekPlan = [...weekPlan, turkeyLunch]
      return { ...prev, weekStart, weekPlan }
    })
  }

  function addDrewTurkeyLunch() {
    update((prev) => {
      const lunch = suggestTurkeyLunch(prev.inventory, prev.weekStart, prev.weekPlan)
      if (!lunch) return prev
      return { ...prev, weekPlan: [...prev.weekPlan, lunch] }
    })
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
    setState(resetToSeed())
  }

  return {
    state: state ?? createSeedState(),
    ready,
    addItem,
    editItem,
    removeItem,
    setPreferences,
    addStaple,
    removeStaple,
    addEquipment,
    removeEquipment,
    setMeal,
    clearMeal,
    generateWeek,
    addDrewTurkeyLunch,
    shiftWeek,
    reset,
  }
}
