import { describe, expect, it } from 'vitest'
import {
  historyEntryFromMeal,
  mealHistoryTrends,
  plannedMealFromHistory,
  sortMealHistory,
} from './history'
import type { MealHistoryEntry, PlannedMeal } from '../types'

const meal: PlannedMeal = {
  id: 'meal-1',
  day: '2026-12-08',
  mealType: 'dinner',
  forWhom: 'both',
  cookedBy: 'annie',
  title: 'Pork belly broccoli',
  notes: '',
  usesItemIds: ['pork-belly', 'broccoli'],
  needsShopping: [],
  slotKind: 'meal',
  recipeId: 'recipe-pork-broccoli',
  ideaKey: 'pork-broccoli',
  minutes: 25,
  consumedItems: [
    {
      id: 'pork-belly',
      name: 'Pork belly',
      location: 'fridge',
      quantity: '1 pack',
      urgency: 'use-soon',
      addedAt: '2026-12-01',
    },
  ],
}

describe('historyEntryFromMeal', () => {
  it('captures title, cook, and ingredient names', () => {
    const entry = historyEntryFromMeal(meal, [], '2026-12-08T20:00:00.000Z', 'hist-1')
    expect(entry.fromMealId).toBe('meal-1')
    expect(entry.title).toBe('Pork belly broccoli')
    expect(entry.cookedBy).toBe('annie')
    expect(entry.ingredients).toContain('Pork belly')
    expect(entry.recipeId).toBe('recipe-pork-broccoli')
  })
})

describe('mealHistoryTrends', () => {
  it('counts cooks and top titles', () => {
    const history: MealHistoryEntry[] = [
      {
        id: '1',
        day: '2026-12-01',
        completedAt: '2026-12-01T20:00:00Z',
        title: 'Pork belly broccoli',
        mealType: 'dinner',
        forWhom: 'both',
        cookedBy: 'annie',
        notes: '',
        slotKind: 'meal',
        ingredients: [],
        ideaKey: 'pork-broccoli',
      },
      {
        id: '2',
        day: '2026-12-02',
        completedAt: '2026-12-02T20:00:00Z',
        title: 'Pork belly broccoli',
        mealType: 'dinner',
        forWhom: 'both',
        cookedBy: 'drew',
        notes: '',
        slotKind: 'meal',
        ingredients: [],
        ideaKey: 'pork-broccoli',
      },
      {
        id: '3',
        day: '2026-12-03',
        completedAt: '2026-12-03T20:00:00Z',
        title: 'Dine out',
        mealType: 'dinner',
        forWhom: 'both',
        cookedBy: 'either',
        notes: '',
        slotKind: 'dine-out',
        ingredients: [],
      },
    ]
    const trends = mealHistoryTrends(history)
    expect(trends.total).toBe(3)
    expect(trends.byCook.annie).toBe(1)
    expect(trends.byCook.drew).toBe(1)
    expect(trends.topTitles[0]).toEqual({ title: 'Pork belly broccoli', count: 2 })
  })
})

describe('plannedMealFromHistory', () => {
  it('builds a fresh plan slot for a new day', () => {
    const entry = historyEntryFromMeal(meal, [], '2026-12-08T20:00:00.000Z', 'hist-1')
    const next = plannedMealFromHistory(entry, '2026-12-10', 'meal-2')
    expect(next.id).toBe('meal-2')
    expect(next.day).toBe('2026-12-10')
    expect(next.title).toBe(meal.title)
    expect(next.recipeId).toBe(meal.recipeId)
    expect(next.completedAt).toBeUndefined()
  })
})

describe('sortMealHistory', () => {
  it('orders newest completed first', () => {
    const sorted = sortMealHistory([
      {
        id: 'old',
        day: '2026-12-01',
        completedAt: '2026-12-01T12:00:00Z',
        title: 'A',
        mealType: 'dinner',
        forWhom: 'both',
        cookedBy: 'either',
        notes: '',
        slotKind: 'meal',
        ingredients: [],
      },
      {
        id: 'new',
        day: '2026-12-08',
        completedAt: '2026-12-08T12:00:00Z',
        title: 'B',
        mealType: 'dinner',
        forWhom: 'both',
        cookedBy: 'either',
        notes: '',
        slotKind: 'meal',
        ingredients: [],
      },
    ])
    expect(sorted.map((h) => h.id)).toEqual(['new', 'old'])
  })
})
