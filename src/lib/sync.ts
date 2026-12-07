import { SEED_RECIPES } from '../data/recipes'
import type { AppState, PersonId, Recipe } from '../types'
import { SYNC_BASE, SYNC_KEY } from './syncConfig'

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
  weekStart: AppState['weekStart']
  seedVersion: AppState['seedVersion']
  lastEditedBy?: PersonId
  lastEditedAt?: string
}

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

async function sha256Hex(text: string): Promise<string> {
  const data = new TextEncoder().encode(text)
  const digest = await crypto.subtle.digest('SHA-256', data)
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

async function deriveKey(householdCode: string): Promise<CryptoKey> {
  const material = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(`yums-household:${householdCode.trim().toUpperCase()}`),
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

export async function householdPath(householdCode: string): Promise<string> {
  const hash = await sha256Hex(`yums:${householdCode.trim().toUpperCase()}`)
  return `households/${hash.slice(0, 24)}`
}

export function toSyncPayload(state: AppState): SyncPayload {
  const customRecipes = state.recipes.filter((r) => r.source && r.source !== 'seed')
  return {
    inventory: state.inventory,
    preferences: state.preferences,
    staples: state.staples,
    equipment: state.equipment,
    customRecipes,
    favorites: state.favorites,
    leftovers: state.leftovers,
    weekPlan: state.weekPlan,
    weekStart: state.weekStart,
    seedVersion: state.seedVersion,
    lastEditedBy: state.lastEditedBy,
    lastEditedAt: state.lastEditedAt,
  }
}

export function mergeSyncPayload(local: AppState, payload: SyncPayload): AppState {
  const byKey = new Map(SEED_RECIPES.map((r) => [r.key, structuredClone(r)]))
  for (const r of payload.customRecipes ?? []) {
    byKey.set(r.key || r.id, r)
  }
  // Keep any local-only custom recipes that somehow weren't on the remote yet
  for (const r of local.recipes) {
    if (r.source && r.source !== 'seed' && !byKey.has(r.key) && !byKey.has(r.id)) {
      byKey.set(r.key || r.id, r)
    }
  }
  return {
    ...local,
    inventory: payload.inventory ?? local.inventory,
    preferences: payload.preferences ?? local.preferences,
    staples: payload.staples ?? local.staples,
    equipment: payload.equipment ?? local.equipment,
    recipes: [...byKey.values()],
    favorites: payload.favorites ?? local.favorites,
    leftovers: payload.leftovers ?? local.leftovers,
    weekPlan: payload.weekPlan ?? local.weekPlan,
    weekStart: payload.weekStart || local.weekStart,
    seedVersion: payload.seedVersion ?? local.seedVersion,
    lastEditedBy: payload.lastEditedBy ?? local.lastEditedBy,
    lastEditedAt: payload.lastEditedAt ?? local.lastEditedAt,
  }
}

export async function encryptPayload(
  householdCode: string,
  payload: SyncPayload,
  updatedBy: PersonId,
): Promise<SyncEnvelope> {
  const key = await deriveKey(householdCode)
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

export async function decryptEnvelope(
  householdCode: string,
  envelope: SyncEnvelope,
): Promise<SyncPayload> {
  const key = await deriveKey(householdCode)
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

export async function pullHousehold(
  householdCode: string,
): Promise<{ envelope: SyncEnvelope; payload: SyncPayload } | null> {
  const path = await householdPath(householdCode)
  const res = await mantleFetch(path)
  if (res.status === 404) return null
  if (!res.ok) throw new Error(`Sync pull failed (${res.status})`)
  const envelope = (await res.json()) as SyncEnvelope
  if (!envelope?.ct || !envelope?.iv) return null
  const payload = await decryptEnvelope(householdCode, envelope)
  return { envelope, payload }
}

export async function pushHousehold(
  householdCode: string,
  state: AppState,
  updatedBy: PersonId,
): Promise<SyncEnvelope> {
  const payload = toSyncPayload({
    ...state,
    lastEditedBy: updatedBy,
    lastEditedAt: new Date().toISOString(),
  })
  const envelope = await encryptPayload(householdCode, payload, updatedBy)
  const path = await householdPath(householdCode)
  const res = await mantleFetch(path, {
    method: 'POST',
    body: JSON.stringify(envelope),
  })
  if (!res.ok) {
    const text = await res.text().catch(() => '')
    throw new Error(`Sync push failed (${res.status})${text ? `: ${text}` : ''}`)
  }
  return envelope
}

export async function householdExists(householdCode: string): Promise<boolean> {
  const path = await householdPath(householdCode)
  const res = await mantleFetch(path)
  return res.ok
}
