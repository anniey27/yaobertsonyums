import type { AppState, PersonId, Recipe } from '../types'
import { toPayloadFromState } from './merge'
import { SYNC_BASE, SYNC_KEY, YUMS_HOUSEHOLD_ID } from './syncConfig'

export type SyncEnvelope = {
  v: 1
  updatedAt: string
  updatedBy: PersonId
  /** AES-GCM ciphertext (base64) of SyncPayload JSON */
  iv: string
  ct: string
}

/** What we sync across phones — seed recipes stay local to keep the blob small. */
export type SyncPayload = {
  inventory: AppState['inventory']
  preferences: AppState['preferences']
  staples: AppState['staples']
  equipment: AppState['equipment']
  /** Custom / Yaobert recipes only */
  customRecipes: Recipe[]
  favorites: AppState['favorites']
  leftovers: AppState['leftovers']
  weekPlan: AppState['weekPlan']
  mealHistory: AppState['mealHistory']
  weekStart: AppState['weekStart']
  seedVersion: AppState['seedVersion']
  lastEditedBy?: PersonId
  lastEditedAt?: string
}

/** Fixed cloud path for Annie & Drew’s one shared kitchen. */
export const HOUSEHOLD_PATH = `households/${YUMS_HOUSEHOLD_ID}`

function bytesToB64(bytes: Uint8Array): string {
  let s = ''
  bytes.forEach((b) => {
    s += String.fromCharCode(b)
  })
  return btoa(s)
}

function b64ToBytes(b64: string): Uint8Array {
  const s = atob(b64)
  const out = new Uint8Array(s.length)
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i)
  return out
}

async function deriveKey(): Promise<CryptoKey> {
  const material = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(`yums-household:${YUMS_HOUSEHOLD_ID}`),
    'PBKDF2',
    false,
    ['deriveKey'],
  )
  return crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: new TextEncoder().encode('yaobertsonyums-v1'),
      iterations: 120_000,
      hash: 'SHA-256',
    },
    material,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  )
}

export function toSyncPayload(state: AppState): SyncPayload {
  return toPayloadFromState(state)
}

export { mergeHousehold, stateFromPayload } from './merge'
export type { SyncConflict, MergeResult } from './merge'

export async function encryptPayload(
  payload: SyncPayload,
  updatedBy: PersonId,
): Promise<SyncEnvelope> {
  const key = await deriveKey()
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const plain = new TextEncoder().encode(JSON.stringify(payload))
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, plain))
  return {
    v: 1,
    updatedAt: new Date().toISOString(),
    updatedBy,
    iv: bytesToB64(iv),
    ct: bytesToB64(ct),
  }
}

export async function decryptEnvelope(envelope: SyncEnvelope): Promise<SyncPayload> {
  const key = await deriveKey()
  const iv = Uint8Array.from(b64ToBytes(envelope.iv))
  const ct = Uint8Array.from(b64ToBytes(envelope.ct))
  const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, ct)
  return JSON.parse(new TextDecoder().decode(plain)) as SyncPayload
}

async function mantleFetch(path: string, init?: RequestInit): Promise<Response> {
  return fetch(`${SYNC_BASE}/${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      'X-Mantle-Key': SYNC_KEY,
      ...(init?.headers ?? {}),
    },
  })
}

export async function pullHousehold(): Promise<{ envelope: SyncEnvelope; payload: SyncPayload } | null> {
  const res = await mantleFetch(HOUSEHOLD_PATH)
  if (res.status === 404) return null
  if (!res.ok) throw new Error(`Sync pull failed (${res.status})`)
  const envelope = (await res.json()) as SyncEnvelope
  if (!envelope?.ct || !envelope?.iv) return null
  const payload = await decryptEnvelope(envelope)
  return { envelope, payload }
}

/** Returns the exact payload uploaded, so the caller can record it as the new sync base. */
export async function pushHousehold(
  state: AppState,
  updatedBy: PersonId,
): Promise<{ envelope: SyncEnvelope; payload: SyncPayload }> {
  const payload = toSyncPayload({
    ...state,
    lastEditedBy: updatedBy,
    lastEditedAt: new Date().toISOString(),
  })
  const envelope = await encryptPayload(payload, updatedBy)
  const res = await mantleFetch(HOUSEHOLD_PATH, {
    method: 'POST',
    body: JSON.stringify(envelope),
  })
  if (!res.ok) {
    const text = await res.text().catch(() => '')
    throw new Error(`Sync push failed (${res.status})${text ? `: ${text}` : ''}`)
  }
  return { envelope, payload }
}
