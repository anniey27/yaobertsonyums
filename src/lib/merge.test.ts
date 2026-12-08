import { describe, expect, it } from 'vitest'
import { SEED_PREFERENCES } from '../data/seed'
import type { AppState, InventoryItem } from '../types'
import { hasUnsyncedChanges, mergeHousehold, toPayloadFromState } from './merge'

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

function makeState(overrides: Partial<AppState> = {}): AppState {
  return {
    inventory: [item('eggs'), item('rice', { location: 'pantry' })],
    preferences: structuredClone(SEED_PREFERENCES),
    staples: [],
    equipment: [],
    recipes: [],
    favorites: [],
    leftovers: [],
    weekPlan: [],
    mealHistory: [],
    weekStart: '2026-12-07',
    seedVersion: 7,
    ...overrides,
  }
}

const payload = toPayloadFromState
const find = (s: AppState, id: string) => s.inventory.find((i) => i.id === id)
const ids = (s: AppState) => s.inventory.map((i) => i.id).sort()

describe('mergeHousehold', () => {
  it('keeps an unpushed local edit across repeated pulls', () => {
    const server = payload(makeState())
    const local = makeState({
      inventory: [item('eggs', { quantity: '6' }), item('rice', { location: 'pantry' })],
    })

    const first = mergeHousehold(local, server, server, 'annie', 'drew')
    expect(find(first.state, 'eggs')?.quantity).toBe('6')
    // The new base is what the server has, not the merged state.
    expect(first.basePayload).toBe(server)

    const second = mergeHousehold(first.state, server, first.basePayload, 'annie', 'drew')
    expect(find(second.state, 'eggs')?.quantity).toBe('6')
    expect(hasUnsyncedChanges(second.state, second.basePayload)).toBe(true)

    // Why it matters: with the merged state as the base, the server's old value wins.
    const withMergedBase = mergeHousehold(first.state, server, payload(first.state))
    expect(find(withMergedBase.state, 'eggs')?.quantity).toBe('1')
  })

  it("takes the other phone's edits when this phone changed nothing", () => {
    const base = payload(makeState())
    const remote = payload(
      makeState({ inventory: [item('eggs', { quantity: '12' }), item('rice', { location: 'pantry' })] }),
    )

    const merged = mergeHousehold(makeState(), remote, base)

    expect(find(merged.state, 'eggs')?.quantity).toBe('12')
    expect(merged.conflicts).toEqual([])
    expect(hasUnsyncedChanges(merged.state, merged.basePayload)).toBe(false)
  })

  it('combines edits to different fields of the same item', () => {
    const base = payload(makeState())
    const local = makeState({
      inventory: [item('eggs', { quantity: '6' }), item('rice', { location: 'pantry' })],
    })
    const remote = payload(
      makeState({ inventory: [item('eggs', { location: 'freezer' }), item('rice', { location: 'pantry' })] }),
    )

    const merged = mergeHousehold(local, remote, base)

    expect(find(merged.state, 'eggs')).toMatchObject({ quantity: '6', location: 'freezer' })
    expect(merged.conflicts).toEqual([])
  })

  it('keeps the local value on a same-field clash, reports it, and notes the other value', () => {
    const base = payload(makeState())
    const local = makeState({
      inventory: [item('eggs', { quantity: '6', updatedBy: 'annie' }), item('rice', { location: 'pantry' })],
    })
    const remote = payload(
      makeState({
        inventory: [item('eggs', { quantity: '2', updatedBy: 'drew' }), item('rice', { location: 'pantry' })],
      }),
    )

    const merged = mergeHousehold(local, remote, base, 'annie', 'drew')

    const eggs = find(merged.state, 'eggs')
    expect(eggs?.quantity).toBe('6')
    expect(eggs?.notes).toContain('[Also Drew: quantity=2]')
    expect(merged.conflicts).toHaveLength(1)
    expect(merged.conflicts[0]).toMatchObject({
      collection: 'inventory',
      itemId: 'eggs',
      field: 'quantity',
      localValue: '6',
      remoteValue: '2',
      remoteBy: 'drew',
    })
  })

  it('honors deletes and additions from either phone', () => {
    const base = payload(makeState({ inventory: [item('eggs'), item('rice'), item('milk')] }))
    // This phone deleted rice and added tofu; the other phone deleted milk and added kimchi.
    const local = makeState({ inventory: [item('tofu'), item('eggs'), item('milk')] })
    const remote = payload(makeState({ inventory: [item('eggs'), item('rice'), item('kimchi')] }))

    const merged = mergeHousehold(local, remote, base)

    expect(ids(merged.state)).toEqual(['eggs', 'kimchi', 'tofu'])
  })

  it('joins the household on first sync instead of keeping stale seed data', () => {
    // A fresh phone has seed data; the household has since edited eggs, deleted rice, added milk.
    const fresh = makeState()
    const remote = payload(
      makeState({
        inventory: [item('eggs', { quantity: '12' }), item('milk')],
        weekStart: '2026-11-30',
      }),
    )

    const merged = mergeHousehold(fresh, remote, null, 'drew', 'annie')

    expect(ids(merged.state)).toEqual(['eggs', 'milk'])
    expect(find(merged.state, 'eggs')?.quantity).toBe('12')
    expect(merged.conflicts).toEqual([])
    expect(merged.basePayload).toBe(remote)
    expect(merged.state.weekStart).toBe('2026-12-07')
    expect(hasUnsyncedChanges(merged.state, merged.basePayload)).toBe(false)
  })

  it('never takes the visible week from the other phone', () => {
    const base = payload(makeState({ weekStart: '2026-11-30' }))
    const local = makeState({ weekStart: '2026-12-07' })
    const remote = payload(makeState({ weekStart: '2026-12-14' }))

    const merged = mergeHousehold(local, remote, base)

    expect(merged.state.weekStart).toBe('2026-12-07')
    expect(merged.conflicts).toEqual([])
  })

  it('ignores key order when deciding whether an item changed', () => {
    const eggs = item('eggs')
    const reordered = Object.fromEntries(Object.entries(eggs).reverse()) as InventoryItem
    const base = payload(makeState({ inventory: [eggs] }))
    const remote = payload(makeState({ inventory: [reordered] }))
    // Deleted here, untouched (just serialized differently) there → stays deleted.
    const local = makeState({ inventory: [] })

    const merged = mergeHousehold(local, remote, base)

    expect(merged.state.inventory).toEqual([])
  })

  it('unions meal history entries from both phones', () => {
    const entryA = {
      id: 'hist-a',
      day: '2026-12-01',
      completedAt: '2026-12-01T20:00:00Z',
      title: 'Pork',
      mealType: 'dinner' as const,
      forWhom: 'both' as const,
      cookedBy: 'annie' as const,
      notes: '',
      slotKind: 'meal' as const,
      ingredients: ['pork'],
    }
    const entryB = {
      ...entryA,
      id: 'hist-b',
      day: '2026-12-02',
      completedAt: '2026-12-02T20:00:00Z',
      title: 'Rice',
      cookedBy: 'drew' as const,
      ingredients: ['rice'],
    }
    const base = payload(makeState({ mealHistory: [] }))
    const local = makeState({ mealHistory: [entryA] })
    const remote = payload(makeState({ mealHistory: [entryB] }))
    const merged = mergeHousehold(local, remote, base, 'annie', 'drew')
    expect(merged.state.mealHistory.map((h) => h.id).sort()).toEqual(['hist-a', 'hist-b'])
  })

  it('merges favorite adds and removes from both phones', () => {
    const base = payload(makeState({ favorites: ['a', 'b'] }))
    const local = makeState({ favorites: ['a', 'b', 'c'] })
    const remote = payload(makeState({ favorites: ['a'] }))

    const merged = mergeHousehold(local, remote, base)

    expect([...merged.state.favorites].sort()).toEqual(['a', 'c'])
  })
})

describe('hasUnsyncedChanges', () => {
  it('ignores list order, edit stamps and the visible week', () => {
    const state = makeState({ lastEditedAt: '2026-12-07T10:00:00Z', weekStart: '2026-12-14' })
    const base = payload(
      makeState({
        inventory: [...makeState().inventory].reverse(),
        lastEditedAt: '2026-12-01T09:00:00Z',
      }),
    )

    expect(hasUnsyncedChanges(state, base)).toBe(false)
  })

  it('sees a shared edit', () => {
    const base = payload(makeState())
    const state = makeState({ favorites: ['recipe-pork-broccoli'] })

    expect(hasUnsyncedChanges(state, base)).toBe(true)
  })
})
