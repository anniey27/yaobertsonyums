import { ingredientsFromPlannedMeal } from './meals'
import type {
  CookBy,
  InventoryItem,
  MealHistoryEntry,
  PlannedMeal,
} from '../types'

export function historyEntryFromMeal(
  meal: PlannedMeal,
  inventory: InventoryItem[],
  completedAt: string,
  id: string,
): MealHistoryEntry {
  const ingredients =
    meal.slotKind === 'meal'
      ? ingredientsFromPlannedMeal(meal, inventory).map((i) => i.name).filter(Boolean)
      : []

  return {
    id,
    day: meal.day,
    completedAt,
    title: meal.title,
    mealType: meal.mealType,
    forWhom: meal.forWhom,
    cookedBy: meal.cookedBy,
    notes: meal.notes ?? '',
    recipeId: meal.recipeId,
    ideaKey: meal.ideaKey,
    minutes: meal.minutes,
    slotKind: meal.slotKind,
    ingredients,
    fromMealId: meal.id,
  }
}

export type HistoryTrends = {
  total: number
  byCook: Record<CookBy, number>
  topTitles: Array<{ title: string; count: number }>
}

/** Compact counts for the History panel. */
export function mealHistoryTrends(
  history: MealHistoryEntry[],
  topN = 5,
): HistoryTrends {
  const byCook: Record<CookBy, number> = {
    annie: 0,
    drew: 0,
    both: 0,
    either: 0,
  }
  const titleCounts = new Map<string, { title: string; count: number }>()

  for (const entry of history) {
    byCook[entry.cookedBy] = (byCook[entry.cookedBy] ?? 0) + 1
    const key = entry.ideaKey || entry.title.trim().toLowerCase()
    const title = entry.title.trim() || 'Untitled'
    const prev = titleCounts.get(key)
    if (prev) titleCounts.set(key, { title: prev.title, count: prev.count + 1 })
    else titleCounts.set(key, { title, count: 1 })
  }

  const topTitles = [...titleCounts.values()]
    .sort((a, b) => b.count - a.count || a.title.localeCompare(b.title))
    .slice(0, topN)

  return { total: history.length, byCook, topTitles }
}

/** Newest first. */
export function sortMealHistory(history: MealHistoryEntry[]): MealHistoryEntry[] {
  return [...history].sort((a, b) => {
    if (a.completedAt !== b.completedAt) return a.completedAt < b.completedAt ? 1 : -1
    return a.day < b.day ? 1 : a.day > b.day ? -1 : 0
  })
}

export function plannedMealFromHistory(
  entry: MealHistoryEntry,
  day: string,
  id: string,
): PlannedMeal {
  return {
    id,
    day,
    mealType: entry.mealType,
    forWhom: entry.forWhom,
    cookedBy: entry.cookedBy,
    title: entry.title,
    notes: entry.notes,
    usesItemIds: [],
    needsShopping: [],
    ideaKey: entry.ideaKey,
    recipeId: entry.recipeId,
    slotKind: entry.slotKind,
    minutes: entry.minutes,
  }
}
