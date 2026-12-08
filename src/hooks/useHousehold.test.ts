// @vitest-environment happy-dom
import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createSeedState } from '../data/seed'
import { toPayloadFromState } from '../lib/merge'
import { pullHousehold, pushHousehold, type SyncEnvelope, type SyncPayload } from '../lib/sync'
import { saveSyncBase } from '../lib/syncBase'
import type { AppState, PersonId } from '../types'
import { useHousehold } from './useHousehold'

// Never touch the real household: the cloud is an in-memory stand-in.
vi.mock('../lib/sync', () => ({
  pullHousehold: vi.fn(),
  pushHousehold: vi.fn(),
}))

const pull = vi.mocked(pullHousehold)
const push = vi.mocked(pushHousehold)

function envelope(updatedBy: PersonId): SyncEnvelope {
  return { v: 1, updatedAt: '2026-12-07T12:00:00Z', updatedBy, iv: '', ct: '' }
}

function deferred<T>() {
  let resolve!: (value: T) => void
  let reject!: (err: unknown) => void
  const promise = new Promise<T>((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

const tofu = { name: 'tofu', location: 'fridge', quantity: '1 block', urgency: 'fine' } as const
const kimchi = { name: 'kimchi', location: 'fridge', quantity: '1 jar', urgency: 'fine' } as const

const names = (s: AppState) => s.inventory.map((i) => i.name)
const pushedNames = (call: number) => names(push.mock.calls[call][0])

let server: SyncPayload

beforeEach(() => {
  vi.useFakeTimers()
  localStorage.clear()
  // Annie's phone, already in sync with the cloud.
  localStorage.setItem('yums-session-v2', JSON.stringify({ person: 'annie' }))
  server = toPayloadFromState(createSeedState())
  saveSyncBase(server)

  pull.mockReset()
  push.mockReset()
  pull.mockImplementation(async () => ({ envelope: envelope('drew'), payload: server }))
  push.mockImplementation(async (state, person) => {
    server = toPayloadFromState(state)
    return { envelope: envelope(person), payload: server }
  })
})

afterEach(() => {
  vi.useRealTimers()
})

async function settle(ms = 0) {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms)
  })
}

describe('useHousehold sync', () => {
  it('keeps and pushes an edit made while a pull is in flight', async () => {
    const { result } = renderHook(() => useHousehold())
    await settle() // boot sync: nothing to push

    act(() => {
      result.current.addItem(tofu)
    })
    const slowPull = deferred<Awaited<ReturnType<typeof pullHousehold>>>()
    pull.mockImplementationOnce(() => slowPull.promise)
    await settle(900) // debounce fires; the pull is now hanging

    act(() => {
      result.current.addItem(kimchi)
    })
    slowPull.resolve({ envelope: envelope('drew'), payload: server })
    await settle(900)

    expect(names(result.current.state)).toEqual(expect.arrayContaining(['tofu', 'kimchi']))
    expect(pushedNames(push.mock.calls.length - 1)).toEqual(
      expect.arrayContaining(['tofu', 'kimchi']),
    )
  })

  it('keeps and pushes an edit when a pull lands before its push', async () => {
    const { result } = renderHook(() => useHousehold())
    await settle()

    act(() => {
      result.current.addItem(tofu)
    })
    // Switching back to the app pulls before the 900ms push debounce runs out.
    act(() => {
      window.dispatchEvent(new Event('focus'))
    })
    await settle(900)
    act(() => {
      result.current.addItem(kimchi)
    })
    await settle(900)

    expect(names(result.current.state)).toEqual(expect.arrayContaining(['tofu', 'kimchi']))
    expect(server.inventory.map((i) => i.name)).toEqual(expect.arrayContaining(['tofu', 'kimchi']))
  })

  it('pushes an edit made while a push is in flight once that push lands', async () => {
    const { result } = renderHook(() => useHousehold())
    await settle()

    const slowPush = deferred<Awaited<ReturnType<typeof pushHousehold>>>()
    push.mockImplementationOnce((state, person) => {
      server = toPayloadFromState(state)
      return slowPush.promise.then(() => ({ envelope: envelope(person), payload: server }))
    })
    act(() => {
      result.current.addItem(tofu)
    })
    await settle(900) // first push is hanging

    act(() => {
      result.current.addItem(kimchi)
    })
    await settle(900) // second request queues behind the first
    slowPush.resolve(undefined as never)
    await settle()

    expect(push).toHaveBeenCalledTimes(2)
    expect(pushedNames(1)).toEqual(expect.arrayContaining(['tofu', 'kimchi']))
  })

  it('does not push when the pull fails', async () => {
    const { result } = renderHook(() => useHousehold())
    await settle()

    pull.mockRejectedValueOnce(new Error('Sync pull failed (500)'))
    act(() => {
      result.current.addItem(tofu)
    })
    await settle(900)

    expect(push).not.toHaveBeenCalled()
    expect(result.current.syncStatus).toBe('error')
    expect(names(result.current.state)).toContain('tofu')
  })

  it("takes in the other phone's edits without pushing them back", async () => {
    const remoteState = createSeedState()
    remoteState.favorites = ['recipe-pork-broccoli']
    server = toPayloadFromState(remoteState)

    const { result } = renderHook(() => useHousehold())
    await settle(900)

    expect(result.current.state.favorites).toEqual(['recipe-pork-broccoli'])
    expect(push).not.toHaveBeenCalled()
  })

  it('keeps edits a brand-new phone makes before its first successful sync', async () => {
    // Fresh install: no saved state and no sync base. The household has moved on from the seed.
    localStorage.removeItem('yums-sync-base-v1')
    const household = createSeedState()
    household.inventory = [
      // An id the seed doesn't use, so it's clearly the household's own addition.
      { id: 'item-mochi', name: 'mochi', location: 'fridge', quantity: '1', urgency: 'fine', addedAt: '2026-12-01' },
      ...household.inventory,
    ]
    household.favorites = ['recipe-pork-broccoli']
    server = toPayloadFromState(household)

    // Offline on first launch: the boot sync fails, but the app is usable.
    pull.mockRejectedValueOnce(new TypeError('Failed to fetch'))
    const { result } = renderHook(() => useHousehold())
    await settle()
    act(() => {
      result.current.addItem(tofu)
    })
    // Back online: switching to the app pulls the household.
    act(() => {
      window.dispatchEvent(new Event('focus'))
    })
    await settle(900)

    expect(names(result.current.state)).toEqual(expect.arrayContaining(['tofu', 'mochi']))
    expect(result.current.state.favorites).toEqual(['recipe-pork-broccoli'])
    expect(server.inventory.map((i) => i.name)).toEqual(expect.arrayContaining(['tofu', 'mochi']))
  })

  it('keeps the visible week on this phone', async () => {
    const { result } = renderHook(() => useHousehold())
    await settle()
    const before = result.current.state.weekStart

    act(() => {
      result.current.shiftWeek(1)
    })
    await settle(900)

    expect(result.current.state.weekStart).not.toBe(before)
    expect(push).not.toHaveBeenCalled()
  })
})
