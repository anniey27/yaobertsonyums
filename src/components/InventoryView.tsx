import { useMemo, useState } from 'react'
import { daysSince, formatDayLabel } from '../lib/dates'
import { FOOD_TYPE_LABEL, FOOD_TYPES, inferFoodType, type FoodType } from '../lib/foodType'
import { reservationsByItemId } from '../lib/meals'
import {
  LOCATION_LABEL,
  LOCATIONS,
  type InventoryItem,
  type Location,
  type PlannedMeal,
  type Urgency,
} from '../types'

type Props = {
  items: InventoryItem[]
  plan?: PlannedMeal[]
  onAdd: (item: Omit<InventoryItem, 'id' | 'addedAt'>) => void
  onEdit: (id: string, patch: Partial<InventoryItem>) => void
  onRemove: (id: string) => void
}

const URGENCIES: Urgency[] = ['use-soon', 'this-week', 'fine', 'staple']

type GroupMode = 'location' | 'food'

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
  const [foodFilter, setFoodFilter] = useState<FoodType | 'all'>('all')
  const [groupMode, setGroupMode] = useState<GroupMode>('location')
  const [query, setQuery] = useState('')
  const [showForm, setShowForm] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [form, setForm] = useState(emptyForm)

  const reserved = useMemo(() => reservationsByItemId(plan), [plan])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return items
      .filter((i) => (locationFilter === 'all' ? true : i.location === locationFilter))
      .filter((i) => (urgencyFilter === 'all' ? true : i.urgency === urgencyFilter))
      .filter((i) => (foodFilter === 'all' ? true : inferFoodType(i) === foodFilter))
      .filter((i) => {
        if (!q) return true
        const hay = `${i.name} ${i.notes ?? ''} ${i.quantity} ${i.location}`.toLowerCase()
        return hay.includes(q)
      })
      .sort((a, b) => {
        const u = urgencyRank[a.urgency] - urgencyRank[b.urgency]
        if (u !== 0) return u
        return a.name.localeCompare(b.name)
      })
  }, [items, locationFilter, urgencyFilter, foodFilter, query])

  const groups = useMemo(() => {
    if (groupMode === 'food') {
      return FOOD_TYPES.map((type) => ({
        key: type,
        label: FOOD_TYPE_LABEL[type],
        items: filtered.filter((i) => inferFoodType(i) === type),
      })).filter((g) => g.items.length > 0)
    }
    return LOCATIONS.map((loc) => ({
      key: loc,
      label: LOCATION_LABEL[loc],
      items: filtered.filter((i) => i.location === loc),
    })).filter((g) => g.items.length > 0)
  }, [filtered, groupMode])

  const useSoonCount = items.filter((i) => i.urgency === 'use-soon').length
  const needCount = items.filter((i) => i.location === 'to-shop').length

  function openAdd(defaults?: Partial<typeof emptyForm>) {
    setEditingId(null)
    setForm({ ...emptyForm, ...defaults })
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

  function renderRow(item: InventoryItem) {
    const age = daysSince(item.addedAt)
    const food = inferFoodType(item)
    const isNeed = item.location === 'to-shop'
    return (
      <article
        key={item.id}
        className={`inv-row urgency-${item.urgency}${reserved.has(item.id) ? ' reserved' : ''}${isNeed ? ' need-row' : ''}`}
      >
        <div className="inv-main">
          <div className="inv-name">{item.name}</div>
          <div className="inv-meta">
            <span className={`badge badge-loc${isNeed ? ' badge-need' : ''}`}>
              {LOCATION_LABEL[item.location]}
            </span>
            {groupMode === 'location' && (
              <span className="badge badge-food">{FOOD_TYPE_LABEL[food]}</span>
            )}
            {!isNeed && <span className={`badge badge-${item.urgency}`}>{item.urgency}</span>}
            {isNeed && <span className="badge badge-need">Need</span>}
            {item.isLeftover ? <span className="badge badge-this-week">leftover</span> : null}
            {reserved.has(item.id) && (
              <span className="badge badge-reserved">
                reserved · {formatDayLabel(reserved.get(item.id)!.day).weekday}
              </span>
            )}
            <span>{item.quantity}</span>
            {!isNeed && (
              <span>
                {age === 0 ? 'added today' : age === 1 ? '1 day in' : `${age} days in`}
              </span>
            )}
            {item.leftoverFromMeal ? <span>from {item.leftoverFromMeal}</span> : null}
            {item.notes ? <span>{item.notes}</span> : null}
          </div>
        </div>
        <div className="inv-actions">
          {isNeed && (
            <button
              type="button"
              onClick={() => onEdit(item.id, { location: 'fridge', quantity: '1', notes: undefined })}
            >
              Got it
            </button>
          )}
          <button type="button" onClick={() => openEdit(item)}>
            Edit
          </button>
          <button type="button" onClick={() => onRemove(item.id)}>
            Remove
          </button>
        </div>
      </article>
    )
  }

  return (
    <section className="panel">
      <div className="section-head kitchen-head">
        <h2>
          Kitchen
          {useSoonCount > 0 ? ` · ${useSoonCount} soon` : ''}
          {needCount > 0 ? ` · ${needCount} need` : ''}
        </h2>
        <div className="kitchen-head-actions">
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() =>
              openAdd({ location: 'to-shop', quantity: 'need', urgency: 'use-soon', notes: 'Need to buy' })
            }
          >
            Need item
          </button>
          <button type="button" className="btn btn-primary" onClick={() => openAdd()}>
            Add item
          </button>
        </div>
      </div>

      <div className="kitchen-search">
        <label className="field kitchen-search-field">
          <span className="sr-only">Search kitchen</span>
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search items…"
            autoComplete="off"
          />
        </label>
      </div>

      <div className="toolbar kitchen-toolbar">
        <button
          type="button"
          className={`filter-chip ${groupMode === 'location' ? 'active' : ''}`}
          onClick={() => setGroupMode('location')}
        >
          By place
        </button>
        <button
          type="button"
          className={`filter-chip ${groupMode === 'food' ? 'active' : ''}`}
          onClick={() => setGroupMode('food')}
        >
          By food type
        </button>
        <span className="spacer" />
        {groupMode === 'location'
          ? (['all', ...LOCATIONS] as const).map((loc) => (
              <button
                key={loc}
                type="button"
                className={`filter-chip ${locationFilter === loc ? 'active' : ''}`}
                onClick={() => setLocationFilter(loc)}
              >
                {loc === 'all' ? 'All places' : LOCATION_LABEL[loc]}
              </button>
            ))
          : (['all', ...FOOD_TYPES] as const).map((type) => (
              <button
                key={type}
                type="button"
                className={`filter-chip ${foodFilter === type ? 'active' : ''}`}
                onClick={() => setFoodFilter(type)}
              >
                {type === 'all' ? 'All types' : FOOD_TYPE_LABEL[type]}
              </button>
            ))}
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
                    {LOCATION_LABEL[l]}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              Quantity
              <input
                value={form.quantity}
                onChange={(e) => setForm((f) => ({ ...f, quantity: e.target.value }))}
                placeholder={form.location === 'to-shop' ? 'need' : '1 pack'}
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
        {groups.map((group) => (
          <div key={group.key} className="inv-group">
            <h3 className="inv-group-title">{group.label}</h3>
            {group.items.map(renderRow)}
          </div>
        ))}
        {filtered.length === 0 && (
          <p className="empty-day">No items match these filters.</p>
        )}
      </div>
    </section>
  )
}
