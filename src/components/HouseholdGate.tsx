import { useState } from 'react'
import type { PersonId } from '../types'

type Props = {
  onChoosePerson: (person: PersonId) => Promise<void> | void
}

/** First-open person picker — kitchen is always the shared Yums notebook. */
export function HouseholdGate({ onChoosePerson }: Props) {
  const [busy, setBusy] = useState<PersonId | null>(null)
  const [error, setError] = useState<string | null>(null)

  async function pick(person: PersonId) {
    setBusy(person)
    setError(null)
    try {
      await onChoosePerson(person)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not open the kitchen.')
      setBusy(null)
    }
  }

  return (
    <div className="gate-shell">
      <section className="gate-card">
        <p className="gate-kicker">Yums</p>
        <h1>Who’s here?</h1>

        <div className="person-picker gate-person" role="group" aria-label="Who is using this phone">
          <button
            type="button"
            className="person-chip annie large"
            disabled={busy !== null}
            onClick={() => pick('annie')}
          >
            {busy === 'annie' ? 'Opening…' : 'Annie'}
          </button>
          <button
            type="button"
            className="person-chip drew large"
            disabled={busy !== null}
            onClick={() => pick('drew')}
          >
            {busy === 'drew' ? 'Opening…' : 'Drew'}
          </button>
        </div>

        {error && <p className="gate-error">{error}</p>}
      </section>
    </div>
  )
}
