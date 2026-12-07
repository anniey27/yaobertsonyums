import type { SyncPayload } from './sync'

const BASE_KEY = 'yums-sync-base-v1'

export function loadSyncBase(): SyncPayload | null {
  try {
    const raw = localStorage.getItem(BASE_KEY)
    if (!raw) return null
    return JSON.parse(raw) as SyncPayload
  } catch {
    return null
  }
}

export function saveSyncBase(payload: SyncPayload): void {
  localStorage.setItem(BASE_KEY, JSON.stringify(payload))
}
