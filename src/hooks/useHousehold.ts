import { useEffect, useState } from 'react'
import { createSeedState } from '../data/seed'
import { mondayOf } from '../lib/dates'
import { normalizeMeal } from '../lib/meals'
import { loadState, resetToSeed, saveState } from '../lib/storage'
import type {
  AppState,
  EquipmentItem,
  InventoryItem,
  LeftoverLog,
  MealType,
  PlannedMeal,
  PreferenceProfile,
  Recipe,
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
    const normalized = normalizeMeal(meal)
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
    setState(resetToSeed())
  }

  return {
    state: state ?? createSeedState(),
    ready,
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
