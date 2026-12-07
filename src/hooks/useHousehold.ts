import { useEffect, useState } from 'react'
import { createSeedState } from '../data/seed'
import { mondayOf } from '../lib/dates'
import { suggestWeek } from '../lib/meals'
import { loadState, resetToSeed, saveState } from '../lib/storage'
import type {
  AppState,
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

  function update( partial: Partial<AppState> | ((prev: AppState) => AppState)) {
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

  function setMeal(meal: PlannedMeal) {
    update((prev) => {
      const others = prev.weekPlan.filter((m) => m.day !== meal.day)
      return { ...prev, weekPlan: [...others, meal].sort((a, b) => a.day.localeCompare(b.day)) }
    })
  }

  function clearMeal(day: string) {
    update((prev) => ({
      ...prev,
      weekPlan: prev.weekPlan.filter((m) => m.day !== day),
    }))
  }

  function generateWeek(replaceAll = true) {
    update((prev) => {
      const weekStart = prev.weekStart || mondayOf(new Date())
      const existing = replaceAll ? [] : prev.weekPlan
      const weekPlan = suggestWeek(prev.inventory, weekStart, existing)
      return { ...prev, weekStart, weekPlan }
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

  function ensureWeekStart() {
    if (!state.weekStart) {
      update({ weekStart: mondayOf(new Date()) })
    }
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
    setMeal,
    clearMeal,
    generateWeek,
    shiftWeek,
    reset,
    ensureWeekStart,
  }
}
