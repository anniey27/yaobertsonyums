import { describe, expect, it } from 'vitest'
import type { InventoryItem, PlannedMeal } from '../types'
import {
  buildRefreshBatch,
  listMealOptions,
  makeDineOutSlot,
  makeTbdSlot,
  normalizeMeal,
  placeMealInPlan,
  type RankedMealOption,
} from './meals'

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

describe('buildRefreshBatch', () => {
  const inventory: InventoryItem[] = [
    item('pork-belly', { name: "Trader Joe's pork belly (precooked)", urgency: 'use-soon' }),
    item('broccoli', { name: 'Broccoli', urgency: 'use-soon' }),
    item('rice', { name: 'Cooked rice', location: 'fridge' }),
    item('chicken-sausage', { name: "Trader Joe's chicken sausage", urgency: 'this-week' }),
    item('bell-peppers', { name: 'Bell peppers' }),
    item('tofu', { name: 'Tofu' }),
    item('spiral-pasta', { name: 'Spiral pasta', location: 'pantry' }),
  ]

  it('skips currently shown options so Refresh changes the list', () => {
    const pool = listMealOptions(inventory)
    expect(pool.length).toBeGreaterThan(3)

    const firstIds = pool.slice(0, 3).map((o) => o.id)
    const { added } = buildRefreshBatch({
      pool,
      stretchPool: pool,
      inventory,
      declinedIds: [],
      currentIds: firstIds,
      round: 1,
      batchSize: 3,
    })

    expect(added.length).toBeGreaterThan(0)
    expect(added.every((o) => !firstIds.includes(o.id))).toBe(true)
  })

  it('does not suggest meals that need depleted inventory', () => {
    const pool = listMealOptions(inventory)
    const porkOption = pool.find((o) =>
      o.ingredients.some((i) => i.inventoryId === 'pork-belly'),
    )
    expect(porkOption).toBeTruthy()

    const withoutPork = inventory.filter((i) => i.id !== 'pork-belly')
    const freePool = listMealOptions(withoutPork)
    const { added } = buildRefreshBatch({
      pool: freePool,
      stretchPool: freePool,
      inventory: withoutPork,
      declinedIds: [],
      currentIds: [],
      round: 1,
      batchSize: 6,
    })

    expect(
      added.every(
        (o) => !o.ingredients.some((i) => i.inventoryId === 'pork-belly' && !i.optional),
      ),
    ).toBe(true)
  })

  it('wraps to earlier options when the unused pool is exhausted', () => {
    const stub = (id: string, invId: string): RankedMealOption =>
      ({
        id,
        key: id,
        title: id,
        notes: '',
        ingredients: [{ name: invId, inventoryId: invId }],
        steps: [],
        minutes: 20,
        priority: 1,
        heat: 'none',
        style: 'easy',
        score: 10,
        haveCount: 1,
        missingRequired: [],
        missingOptional: [],
        coverage: 1,
        reasons: [],
      }) as RankedMealOption

    const tiny = [stub('a', 'tofu'), stub('b', 'rice')]
    const { added, improvised } = buildRefreshBatch({
      pool: tiny,
      stretchPool: tiny,
      inventory,
      declinedIds: [],
      currentIds: ['a'],
      round: 2,
      batchSize: 2,
    })

    expect(improvised).toEqual([])
    expect(added.map((o) => o.id).sort()).toEqual(['a', 'b'])
  })
})
