import { createSeedState, SEED_VERSION } from '../data/seed'
import type { AppState } from '../types'

const KEY = 'yums-household-v1'

export function loadState(): AppState {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return createSeedState()
    const parsed = JSON.parse(raw) as AppState
    if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.inventory)) {
      return createSeedState()
    }
    // Re-seed inventory if seed version bumped and user hasn't customized yet
    if ((parsed.seedVersion ?? 0) < SEED_VERSION && parsed.inventory.length === 0) {
      return createSeedState()
    }
    return {
      ...createSeedState(),
      ...parsed,
      preferences: { ...createSeedState().preferences, ...parsed.preferences },
    }
  } catch {
    return createSeedState()
  }
}

export function saveState(state: AppState): void {
  localStorage.setItem(KEY, JSON.stringify(state))
}

export function resetToSeed(): AppState {
  const fresh = createSeedState()
  saveState(fresh)
  return fresh
}
