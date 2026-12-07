import type { PersonId } from '../types'

export type Session = {
  person: PersonId
}

const KEY = 'yums-session-v2'
const LEGACY_KEY = 'yums-session-v1'

export function loadSession(): Session | null {
  try {
    const raw = localStorage.getItem(KEY) ?? localStorage.getItem(LEGACY_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as { person?: string }
    if (parsed?.person !== 'annie' && parsed?.person !== 'drew') return null
    const session: Session = { person: parsed.person }
    // Migrate legacy household-code sessions → person-only
    saveSession(session)
    localStorage.removeItem(LEGACY_KEY)
    return session
  } catch {
    return null
  }
}

export function saveSession(session: Session): void {
  localStorage.setItem(KEY, JSON.stringify({ person: session.person }))
}

export function clearSession(): void {
  localStorage.removeItem(KEY)
  localStorage.removeItem(LEGACY_KEY)
}
