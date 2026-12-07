import type { PersonId } from '../types'

export type Session = {
  person: PersonId
  householdCode: string
}

const KEY = 'yums-session-v1'

export function loadSession(): Session | null {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Session
    if (
      !parsed ||
      (parsed.person !== 'annie' && parsed.person !== 'drew') ||
      typeof parsed.householdCode !== 'string' ||
      parsed.householdCode.trim().length < 4
    ) {
      return null
    }
    return {
      person: parsed.person,
      householdCode: parsed.householdCode.trim().toUpperCase(),
    }
  } catch {
    return null
  }
}

export function saveSession(session: Session): void {
  localStorage.setItem(
    KEY,
    JSON.stringify({
      person: session.person,
      householdCode: session.householdCode.trim().toUpperCase(),
    }),
  )
}

export function clearSession(): void {
  localStorage.removeItem(KEY)
}

/** Memorable shared code — no ambiguous 0/O/1/I. */
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'

export function generateHouseholdCode(): string {
  const bytes = new Uint8Array(6)
  crypto.getRandomValues(bytes)
  let out = ''
  for (const b of bytes) out += CODE_ALPHABET[b % CODE_ALPHABET.length]
  return out
}
