import { useState } from 'react'
import { generateHouseholdCode } from '../lib/session'
import type { PersonId } from '../types'

type Props = {
  onJoin: (input: { person: PersonId; householdCode: string; mode: 'create' | 'join' }) => Promise<void>
}

export function HouseholdGate({ onJoin }: Props) {
  const [mode, setMode] = useState<'create' | 'join'>('create')
  const [person, setPerson] = useState<PersonId | null>(null)
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!person) {
      setError('Pick who’s using this phone.')
      return
    }
    const householdCode = (mode === 'create' ? code || generateHouseholdCode() : code)
      .trim()
      .toUpperCase()
    if (householdCode.length < 4) {
      setError('Household code needs at least 4 characters.')
      return
    }
    setBusy(true)
    setError(null)
    try {
      await onJoin({ person, householdCode, mode })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not connect household.')
      setBusy(false)
    }
  }

  return (
    <div className="gate-shell">
      <section className="gate-card">
        <p className="gate-kicker">Yums</p>
        <h1>Shared kitchen</h1>
        <p className="gate-lede">
          One household notebook for Annie & Drew. Pick who’s on this phone, then create or join with
          a short shared code.
        </p>

        <div className="person-picker" role="group" aria-label="Who is using this phone">
          <button
            type="button"
            className={person === 'annie' ? 'person-chip active' : 'person-chip'}
            onClick={() => setPerson('annie')}
          >
            Annie
          </button>
          <button
            type="button"
            className={person === 'drew' ? 'person-chip active' : 'person-chip'}
            onClick={() => setPerson('drew')}
          >
            Drew
          </button>
        </div>

        <div className="gate-mode-tabs" role="tablist" aria-label="Household">
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'create'}
            className={mode === 'create' ? 'active' : ''}
            onClick={() => setMode('create')}
          >
            Create household
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'join'}
            className={mode === 'join' ? 'active' : ''}
            onClick={() => setMode('join')}
          >
            Join with code
          </button>
        </div>

        <form className="gate-form" onSubmit={submit}>
          {mode === 'join' ? (
            <label>
              Household code
              <input
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase())}
                placeholder="e.g. KITCHEN"
                autoCapitalize="characters"
                autoCorrect="off"
                spellCheck={false}
                required
              />
            </label>
          ) : (
            <label>
              Household code <span className="optional">(optional — we’ll make one)</span>
              <input
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase())}
                placeholder="Leave blank to generate"
                autoCapitalize="characters"
                autoCorrect="off"
                spellCheck={false}
              />
            </label>
          )}

          {error && <p className="gate-error">{error}</p>}

          <button type="submit" className="btn btn-primary gate-submit" disabled={busy || !person}>
            {busy ? 'Connecting…' : mode === 'create' ? 'Start shared kitchen' : 'Join household'}
          </button>
        </form>

        <p className="gate-hint">
          Share the same code on both phones. Favorites, plan, inventory, and leftovers sync
          automatically. You can switch Annie ↔ Drew anytime from the header or Us tab.
        </p>
      </section>
    </div>
  )
}
