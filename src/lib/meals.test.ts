import { describe, expect, it } from 'vitest'
import type { InventoryItem, PlannedMeal } from '../types'
import { makeDineOutSlot, makeTbdSlot, normalizeMeal, placeMealInPlan } from './meals'

function item(id: string, extra: Partial<InventoryItem> = {}): InventoryItem {
  return {
    id,
    name: id,
    location: 'fridge',
    quantity: '1',
    urgency: 'fine',
    addedAt: '2026-12-01',
    ...extra,
  }
}

const DAY = '2026-12-08'
const eggs = item('eggs')

function cookedDinner(): PlannedMeal {
  return normalizeMeal({
    id: 'dinner-1',
    day: DAY,
    mealType: 'dinner',
    forWhom: 'both',
    cookedBy: 'either',
    title: 'Egg fried rice',
    notes: '',
    usesItemIds: ['eggs', 'rice'],
    needsShopping: [],
    slotKind: 'meal',
    consumedItems: [eggs],
    partialItemIds: ['rice'],
  })
}

describe('placeMealInPlan', () => {
  it('lets Dine out replace a cooked dinner and gives its ingredients back', () => {
    // Eggs were used up by the dinner; rice was partly used and tagged.
    const inventory = [item('rice', { notes: '[partial use planned]' })]

    const next = placeMealInPlan(inventory, [cookedDinner()], makeDineOutSlot(DAY))

    expect(next.weekPlan.map((m) => m.slotKind)).toEqual(['dine-out'])
    expect(next.inventory.map((i) => i.id).sort()).toEqual(['eggs', 'rice'])
    expect(next.inventory.find((i) => i.id === 'rice')?.notes).toBeUndefined()
  })

  it('lets TBD replace a cooked dinner', () => {
    const next = placeMealInPlan([], [cookedDinner()], makeTbdSlot(DAY))

    expect(next.weekPlan.map((m) => m.slotKind)).toEqual(['tbd'])
  })

  it('leaves other slots on the same day alone', () => {
    const drewLunch = normalizeMeal({
      ...cookedDinner(),
      id: 'lunch-1',
      mealType: 'lunch',
      forWhom: 'drew',
      consumedItems: [],
      partialItemIds: [],
    })

    const next = placeMealInPlan([], [drewLunch, cookedDinner()], makeDineOutSlot(DAY))

    expect(next.weekPlan.map((m) => m.id)).toEqual(['lunch-1', `dine-dinner-${DAY}`])
  })
})
