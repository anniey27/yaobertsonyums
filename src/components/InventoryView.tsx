import { useMemo, useState } from 'react'
import { daysSince, formatDayLabel } from '../lib/dates'
import { reservationsByItemId } from '../lib/meals'
import type { InventoryItem, Location, PlannedMeal, Urgency } from '../types'

type Props = {
  items: InventoryItem[]
  plan?: PlannedMeal[]
  onAdd: (item: Omit<InventoryItem, 'id' | 'addedAt'>) => void
  onEdit: (id: string, patch: Partial<InventoryItem>) => void
  onRemove: (id: string) => void
}

const LOCATIONS: Location[] = ['fridge', 'freezer', 'pantry']
const URGENCIES: Urgency[] = ['use-soon', 'this-week', 'fine', 'staple']

const emptyForm = {
  name: '',
  location: 'fridge' as Location,
  quantity: '',
  urgency: 'fine' as Urgency,
  notes: '',
}

const urgencyRank: Record<Urgency, number> = {
  'use-soon': 0,
  'this-week': 1,
  fine: 2,
  staple: 3,
}

export function InventoryView({ items, plan = [], onAdd, onEdit, onRemove }: Props) {
  const [locationFilter, setLocationFilter] = useState<Location | 'all'>('all')
  const [urgencyFilter, setUrgencyFilter] = useState<Urgency | 'all'>('all')
  const [showForm, setShowForm] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [form, setForm] = useState(emptyForm)

  const reserved = useMemo(() => reservationsByItemId(plan), [plan])

  const filtered = useMemo(() => {
    return items
      .filter((i) => (locationFilter === 'all' ? true : i.location === locationFilter))
      .filter((i) => (urgencyFilter === 'all' ? true : i.urgency === urgencyFilter))
      .sort((a, b) => {
        const u = urgencyRank[a.urgency] - urgencyRank[b.urgency]
        if (u !== 0) return u
        return a.name.localeCompare(b.name)
      })
  }, [items, locationFilter, urgencyFilter])

  const useSoonCount = items.filter((i) => i.urgency === 'use-soon').length

  function openAdd() {
    setEditingId(null)
    setForm(emptyForm)
    setShowForm(true)
  }

  function openEdit(item: InventoryItem) {
    setEditingId(item.id)
    setForm({
      name: item.name,
      location: item.location,
      quantity: item.quantity,
      urgency: item.urgency,
      notes: item.notes ?? '',
    })
    setShowForm(true)
  }

  function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!form.name.trim()) return
    const payload = {
      name: form.name.trim(),
      location: form.location,
      quantity: form.quantity.trim() || '1',
      urgency: form.urgency,
      notes: form.notes.trim() || undefined,
    }
    if (editingId) onEdit(editingId, payload)
    else onAdd(payload)
    setShowForm(false)
    setEditingId(null)
    setForm(emptyForm)
  }

  return (
    <section className="panel">
      <div className="section-head">
        <h2>Kitchen{useSoonCount > 0 ? ` · ${useSoonCount} soon` : ''}</h2>
      </div>

      <div className="toolbar">
        {(['all', ...LOCATIONS] as const).map((loc) => (
          <button
            key={loc}
            type="button"
            className={`filter-chip ${locationFilter === loc ? 'active' : ''}`}
            onClick={() => setLocationFilter(loc)}
          >
            {loc === 'all' ? 'All places' : loc}
          </button>
        ))}
        <span className="spacer" />
        {(['all', ...URGENCIES] as const).map((u) => (
          <button
            key={u}
            type="button"
            className={`filter-chip ${urgencyFilter === u ? 'active' : ''}`}
            onClick={() => setUrgencyFilter(u)}
          >
            {u === 'all' ? 'Any urgency' : u}
          </button>
        ))}
        <button type="button" className="btn btn-primary" onClick={openAdd}>
          Add item
        </button>
      </div>

      {showForm && (
        <form className="form-sheet" onSubmit={submit}>
          <h3>{editingId ? 'Edit item' : 'Add to inventory'}</h3>
          <div className="form-grid">
            <label className="field" style={{ gridColumn: '1 / -1' }}>
              Name
              <input
                value={form.name}
                onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                placeholder="e.g. Broccoli"
                autoFocus
                required
              />
            </label>
            <label className="field">
              Location
              <select
                value={form.location}
                onChange={(e) => setForm((f) => ({ ...f, location: e.target.value as Location }))}
              >
                {LOCATIONS.map((l) => (
                  <option key={l} value={l}>
                    {l}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              Quantity
              <input
                value={form.quantity}
                onChange={(e) => setForm((f) => ({ ...f, quantity: e.target.value }))}
                placeholder="1 pack"
              />
            </label>
            <label className="field">
              Urgency
              <select
                value={form.urgency}
                onChange={(e) => setForm((f) => ({ ...f, urgency: e.target.value as Urgency }))}
              >
                {URGENCIES.map((u) => (
                  <option key={u} value={u}>
                    {u}
                  </option>
                ))}
              </select>
            </label>
            <label className="field" style={{ gridColumn: '1 / -1' }}>
              Notes <span className="hint">(optional)</span>
              <input
                value={form.notes}
                onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
                placeholder="Opened, brand, etc."
              />
            </label>
          </div>
          <div className="form-actions">
            <button type="submit" className="btn btn-primary">
              {editingId ? 'Save' : 'Add'}
            </button>
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => {
                setShowForm(false)
                setEditingId(null)
              }}
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      <p className="stat-line">
        Showing {filtered.length} of {items.length} items
      </p>

      <div className="inventory-list">
        {filtered.map((item) => {
          const age = daysSince(item.addedAt)
          return (
            <article
              key={item.id}
              className={`inv-row urgency-${item.urgency}${reserved.has(item.id) ? ' reserved' : ''}`}
            >
              <div className="inv-main">
                <div className="inv-name">{item.name}</div>
                <div className="inv-meta">
                  <span className="badge badge-loc">{item.location}</span>
                  <span className={`badge badge-${item.urgency}`}>{item.urgency}</span>
                  {item.isLeftover ? <span className="badge badge-this-week">leftover</span> : null}
                  {reserved.has(item.id) && (
                    <span className="badge badge-reserved">
                      reserved · {formatDayLabel(reserved.get(item.id)!.day).weekday}
                    </span>
                  )}
                  <span>{item.quantity}</span>
                  <span>
                    {age === 0 ? 'added today' : age === 1 ? '1 day in' : `${age} days in`}
                  </span>
                  {item.leftoverFromMeal ? <span>from {item.leftoverFromMeal}</span> : null}
                  {item.notes ? <span>{item.notes}</span> : null}
                </div>
              </div>
              <div className="inv-actions">
                <button type="button" onClick={() => openEdit(item)}>
                  Edit
                </button>
                <button type="button" onClick={() => onRemove(item.id)}>
                  Remove
                </button>
              </div>
            </article>
          )
        })}
        {filtered.length === 0 && (
          <p className="empty-day">No items match these filters.</p>
        )}
      </div>
    </section>
  )
}
