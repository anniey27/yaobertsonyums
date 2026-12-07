import { useEffect, useState } from 'react'
import type { SyncStatus } from '../hooks/useHousehold'
import type { EquipmentItem, PersonId, PreferenceProfile, Staple, StapleCategory } from '../types'

type Props = {
  preferences: PreferenceProfile
  staples: Staple[]
  equipment: EquipmentItem[]
  person: PersonId
  householdCode: string
  syncStatus: SyncStatus
  syncError: string | null
  lastSyncedAt: string | null
  onSetPerson: (p: PersonId) => void
  onSyncNow: () => void
  onLeaveHousehold: () => void
  onSavePreferences: (p: PreferenceProfile) => void
  onAddStaple: (s: Omit<Staple, 'id'>) => void
  onRemoveStaple: (id: string) => void
  onAddEquipment: (e: Omit<EquipmentItem, 'id'>) => void
  onRemoveEquipment: (id: string) => void
  onReset: () => void
}

const CATEGORIES: StapleCategory[] = [
  'sauce',
  'seasoning',
  'oil',
  'sweetener',
  'stock',
  'condiment',
  'other',
]

export function PreferencesView({
  preferences,
  staples,
  equipment,
  person,
  householdCode,
  syncStatus,
  syncError,
  lastSyncedAt,
  onSetPerson,
  onSyncNow,
  onLeaveHousehold,
  onSavePreferences,
  onAddStaple,
  onRemoveStaple,
  onAddEquipment,
  onRemoveEquipment,
  onReset,
}: Props) {
  const [prefs, setPrefs] = useState(preferences)
  const [savedFlash, setSavedFlash] = useState(false)
  const [stapleName, setStapleName] = useState('')
  const [stapleCategory, setStapleCategory] = useState<StapleCategory>('seasoning')
  const [equipName, setEquipName] = useState('')
  const [stapleFilter, setStapleFilter] = useState<StapleCategory | 'all'>('all')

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

  function addEquip(e: React.FormEvent) {
    e.preventDefault()
    if (!equipName.trim()) return
    onAddEquipment({ name: equipName.trim() })
    setEquipName('')
  }

  const filteredStaples =
    stapleFilter === 'all' ? staples : staples.filter((s) => s.category === stapleFilter)

  return (
    <section className="panel">
      <div className="section-head">
        <div>
          <h2>Annie, Drew & the pantry</h2>
          <p>
            How you both eat, the sauces you already own, and gear on the shelf — reference only, not
            a daily checklist.
          </p>
        </div>
      </div>

      <div className="prefs-block sync-block">
        <h3>Household sync</h3>
        <p className="stat-line">
          Both phones share inventory, plan, favorites, and leftovers when they use the same code.
          This phone is signed in as <strong>{person === 'annie' ? 'Annie' : 'Drew'}</strong>.
        </p>
        <div className="person-picker compact" role="group" aria-label="Who is using this phone">
          <button
            type="button"
            className={person === 'annie' ? 'person-chip active' : 'person-chip'}
            onClick={() => onSetPerson('annie')}
          >
            Annie
          </button>
          <button
            type="button"
            className={person === 'drew' ? 'person-chip active' : 'person-chip'}
            onClick={() => onSetPerson('drew')}
          >
            Drew
          </button>
        </div>
        <p className="household-code-line">
          Shared code: <code className="household-code">{householdCode}</code>
        </p>
        <p className="stat-line">
          Sync:{' '}
          {syncStatus === 'syncing'
            ? 'updating…'
            : syncStatus === 'ok'
              ? 'up to date'
              : syncStatus === 'offline'
                ? 'offline — using this phone’s copy'
                : syncStatus === 'error'
                  ? 'couldn’t reach sync'
                  : 'ready'}
          {lastSyncedAt ? ` · last cloud edit ${new Date(lastSyncedAt).toLocaleString()}` : ''}
        </p>
        {syncError && <p className="gate-error">{syncError}</p>}
        <div className="option-actions sync-actions">
          <button type="button" className="btn btn-primary" onClick={onSyncNow}>
            Sync now
          </button>
          <button
            type="button"
            className="btn"
            onClick={() => {
              if (
                window.confirm(
                  'Leave this household on this phone? Data stays in the cloud for the other phone.',
                )
              ) {
                onLeaveHousehold()
              }
            }}
          >
            Leave household
          </button>
        </div>
      </div>

      <div className="prefs-grid">
        <div className="prefs-block person-grid">
          <h3>Annie & Drew</h3>
          <div className="people-cards">
            <div className="person-card">
              <h4>{prefs.annie.name}</h4>
              <p className="stat-line">{prefs.annie.background}</p>
              <label className="field">
                Likes
                <textarea
                  value={prefs.annie.likes}
                  onChange={(e) =>
                    setPrefs((p) => ({ ...p, annie: { ...p.annie, likes: e.target.value } }))
                  }
                />
              </label>
              <label className="field">
                Dislikes
                <textarea
                  value={prefs.annie.dislikes}
                  onChange={(e) =>
                    setPrefs((p) => ({ ...p, annie: { ...p.annie, dislikes: e.target.value } }))
                  }
                />
              </label>
              <label className="field">
                Notes
                <textarea
                  value={prefs.annie.notes}
                  onChange={(e) =>
                    setPrefs((p) => ({ ...p, annie: { ...p.annie, notes: e.target.value } }))
                  }
                />
              </label>
            </div>
            <div className="person-card">
              <h4>{prefs.drew.name}</h4>
              <p className="stat-line">{prefs.drew.background}</p>
              <label className="field">
                Likes
                <textarea
                  value={prefs.drew.likes}
                  onChange={(e) =>
                    setPrefs((p) => ({ ...p, drew: { ...p.drew, likes: e.target.value } }))
                  }
                />
              </label>
              <label className="field">
                Dislikes
                <textarea
                  value={prefs.drew.dislikes}
                  onChange={(e) =>
                    setPrefs((p) => ({ ...p, drew: { ...p.drew, dislikes: e.target.value } }))
                  }
                />
              </label>
              <label className="field">
                Notes
                <textarea
                  value={prefs.drew.notes}
                  onChange={(e) =>
                    setPrefs((p) => ({ ...p, drew: { ...p.drew, notes: e.target.value } }))
                  }
                />
              </label>
            </div>
          </div>

          <form onSubmit={savePrefs} style={{ marginTop: '1rem' }}>
            <div className="form-grid">
              <label className="field" style={{ gridColumn: '1 / -1' }}>
                Shared cooking style
                <textarea
                  value={prefs.shared}
                  onChange={(e) => setPrefs((p) => ({ ...p, shared: e.target.value }))}
                />
              </label>
              <label className="field" style={{ gridColumn: '1 / -1' }}>
                Avoid (especially for shared dinners)
                <textarea
                  value={prefs.avoid}
                  onChange={(e) => setPrefs((p) => ({ ...p, avoid: e.target.value }))}
                />
              </label>
              <label className="field" style={{ gridColumn: '1 / -1' }}>
                Dietary notes
                <textarea
                  value={prefs.dietary}
                  onChange={(e) => setPrefs((p) => ({ ...p, dietary: e.target.value }))}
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
        </div>

        <div className="prefs-block">
          <h3>Sauces & seasonings</h3>
          <p className="stat-line">{staples.length} staples seeded — filter or add more anytime.</p>
          <div className="toolbar" style={{ marginTop: '0.5rem' }}>
            <button
              type="button"
              className={`filter-chip ${stapleFilter === 'all' ? 'active' : ''}`}
              onClick={() => setStapleFilter('all')}
            >
              All
            </button>
            {CATEGORIES.map((c) => (
              <button
                key={c}
                type="button"
                className={`filter-chip ${stapleFilter === c ? 'active' : ''}`}
                onClick={() => setStapleFilter(c)}
              >
                {c}
              </button>
            ))}
          </div>
          <div className="staple-list">
            {filteredStaples.map((s) => (
              <span key={s.id} className="staple-pill" title={s.notes}>
                {s.name}
                <span className="stat-line">· {s.category}</span>
                <button type="button" aria-label={`Remove ${s.name}`} onClick={() => onRemoveStaple(s.id)}>
                  ×
                </button>
              </span>
            ))}
          </div>

          <form className="inline-add" onSubmit={addStaple}>
            <label className="field">
              Add staple
              <input
                value={stapleName}
                onChange={(e) => setStapleName(e.target.value)}
                placeholder="Gochujang, cumin…"
              />
            </label>
            <label className="field">
              Category
              <select
                value={stapleCategory}
                onChange={(e) => setStapleCategory(e.target.value as StapleCategory)}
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
        </div>

        <div className="prefs-block">
          <h3>Gear we have</h3>
          <p className="stat-line">
            Just a household inventory ({equipment.length}) — rice cooker, air fryer, musubi shaper…
            We assume you’ll grab whatever you need; no “pick utensils for tonight.”
          </p>
          <div className="staple-list">
            {equipment.map((e) => (
              <span key={e.id} className="staple-pill">
                {e.name}
                <button type="button" aria-label={`Remove ${e.name}`} onClick={() => onRemoveEquipment(e.id)}>
                  ×
                </button>
              </span>
            ))}
          </div>
          <form className="inline-add" onSubmit={addEquip}>
            <label className="field">
              Add gear
              <input
                value={equipName}
                onChange={(e) => setEquipName(e.target.value)}
                placeholder="Instant Pot, wok…"
              />
            </label>
            <button type="submit" className="btn btn-primary">
              Add
            </button>
          </form>

          <div className="danger-zone">
            <p className="stat-line">
              Reset reloads seeded inventory, Annie/Drew prefs, staples, equipment, and clears the week
              plan.
            </p>
            <button
              type="button"
              className="btn btn-danger"
              onClick={() => {
                if (window.confirm('Reset household data to the latest seed?')) onReset()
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
