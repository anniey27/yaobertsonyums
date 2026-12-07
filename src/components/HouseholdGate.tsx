import { useState } from 'react'
import type { PersonId } from '../types'

type Props = {
  onChoosePerson: (person: PersonId) => Promise<void> | void
}

/** First-open person picker only — kitchen sync is always the shared Yums notebook. */
export function HouseholdGate({ onChoosePerson }: Props) {
  const [person, setPerson] = useState<PersonId | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!person) {
      setError('Pick who’s using this phone.')
      return
    }
    setBusy(true)
    setError(null)
    try {
      await onChoosePerson(person)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not open the kitchen.')
      setBusy(false)
    }
  }

  return (
    <div className="gate-shell">
      <section className="gate-card">
        <p className="gate-kicker">Yums</p>
        <h1>Who’s cooking?</h1>
        <p className="gate-lede">
          Annie & Drew share one kitchen notebook. Pick who’s on this phone so favorites and assigns
          know who did them — everything else already syncs for both of you.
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

        <form className="gate-form" onSubmit={submit}>
          {error && <p className="gate-error">{error}</p>}
          <button type="submit" className="btn btn-primary gate-submit" disabled={busy || !person}>
            {busy ? 'Opening…' : 'Open kitchen'}
          </button>
        </form>

        <p className="gate-hint">You can switch Annie ↔ Drew anytime from the header or Us tab.</p>
      </section>
    </div>
  )
}
