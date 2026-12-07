import { useEffect, useState } from 'react'
import type { PreferenceProfile, Staple } from '../types'

type Props = {
  preferences: PreferenceProfile
  staples: Staple[]
  onSavePreferences: (p: PreferenceProfile) => void
  onAddStaple: (s: Omit<Staple, 'id'>) => void
  onRemoveStaple: (id: string) => void
  onReset: () => void
}

const CATEGORIES: Staple['category'][] = ['sauce', 'seasoning', 'oil', 'grain', 'other']

export function PreferencesView({
  preferences,
  staples,
  onSavePreferences,
  onAddStaple,
  onRemoveStaple,
  onReset,
}: Props) {
  const [prefs, setPrefs] = useState(preferences)
  const [savedFlash, setSavedFlash] = useState(false)
  const [stapleName, setStapleName] = useState('')
  const [stapleCategory, setStapleCategory] = useState<Staple['category']>('seasoning')

  useEffect(() => {
    setPrefs(preferences)
  }, [preferences])

  function savePrefs(e: React.FormEvent) {
    e.preventDefault()
    onSavePreferences(prefs)
    setSavedFlash(true)
    window.setTimeout(() => setSavedFlash(false), 1600)
  }

  function addStaple(e: React.FormEvent) {
    e.preventDefault()
    if (!stapleName.trim()) return
    onAddStaple({ name: stapleName.trim(), category: stapleCategory })
    setStapleName('')
  }

  return (
    <section className="panel">
      <div className="section-head">
        <div>
          <h2>Tastes & staples</h2>
          <p>Light for v1 — dump seasonings, sauces, and household likes so plans get smarter over time.</p>
        </div>
      </div>

      <div className="prefs-grid">
        <form className="prefs-block" onSubmit={savePrefs}>
          <h3>Household tastes</h3>
          <div className="form-grid">
            <label className="field" style={{ gridColumn: '1 / -1' }}>
              What you both like
              <textarea
                value={prefs.tastes}
                onChange={(e) => setPrefs((p) => ({ ...p, tastes: e.target.value }))}
                placeholder="Weeknight stir-fries, pasta, cozy bowls, spicy..."
              />
            </label>
            <label className="field" style={{ gridColumn: '1 / -1' }}>
              Dietary notes
              <textarea
                value={prefs.dietary}
                onChange={(e) => setPrefs((p) => ({ ...p, dietary: e.target.value }))}
                placeholder="No shellfish, prefer less dairy, etc."
              />
            </label>
            <label className="field" style={{ gridColumn: '1 / -1' }}>
              Avoid
              <textarea
                value={prefs.avoid}
                onChange={(e) => setPrefs((p) => ({ ...p, avoid: e.target.value }))}
                placeholder="Ingredients or vibes to skip"
              />
            </label>
            <label className="field" style={{ gridColumn: '1 / -1' }}>
              Other notes
              <textarea
                value={prefs.notes}
                onChange={(e) => setPrefs((p) => ({ ...p, notes: e.target.value }))}
              />
            </label>
          </div>
          <div className="form-actions" style={{ marginTop: '0.75rem' }}>
            <button type="submit" className="btn btn-primary">
              {savedFlash ? 'Saved' : 'Save tastes'}
            </button>
          </div>
        </form>

        <div className="prefs-block">
          <h3>Sauces & seasonings</h3>
          <p className="stat-line">
            Start a running list of kitchen staples. Suggestions already assume basics like oil and soy.
          </p>
          <div className="staple-list">
            {staples.map((s) => (
              <span key={s.id} className="staple-pill">
                {s.name}
                <span className="stat-line">· {s.category}</span>
                <button type="button" aria-label={`Remove ${s.name}`} onClick={() => onRemoveStaple(s.id)}>
                  ×
                </button>
              </span>
            ))}
            {staples.length === 0 && <span className="stat-line">No staples yet.</span>}
          </div>

          <form className="inline-add" onSubmit={addStaple}>
            <label className="field">
              Add staple
              <input
                value={stapleName}
                onChange={(e) => setStapleName(e.target.value)}
                placeholder="Gochujang, cumin, sesame oil…"
              />
            </label>
            <label className="field">
              Category
              <select
                value={stapleCategory}
                onChange={(e) => setStapleCategory(e.target.value as Staple['category'])}
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </label>
            <button type="submit" className="btn btn-primary">
              Add
            </button>
          </form>

          <div className="danger-zone">
            <p className="stat-line">
              Need a clean slate? Reset reloads Annie’s seeded inventory and clears the week plan.
            </p>
            <button
              type="button"
              className="btn btn-danger"
              onClick={() => {
                if (window.confirm('Reset household data to the seed inventory?')) onReset()
              }}
            >
              Reset to seed data
            </button>
          </div>
        </div>
      </div>
    </section>
  )
}
