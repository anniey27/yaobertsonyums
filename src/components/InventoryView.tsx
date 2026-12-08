import { useEffect, useMemo, useRef, useState } from 'react'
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

const URGENCY_LABEL: Record<Urgency, string> = {
  'use-soon': 'Use soon',
  'this-week': 'This week',
  fine: 'Fine',
  staple: 'Staple',
}

/** How the kitchen list is organized — one clear layer at a time. */
type GroupLayer = 'place' | 'food' | 'urgency'

const GROUP_LAYERS: { id: GroupLayer; label: string }[] = [
  { id: 'place', label: 'By place' },
  { id: 'food', label: 'By food type' },
  { id: 'urgency', label: 'By urgency' },
]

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

type InvGroup = {
  key: string
  label: string
  items: InventoryItem[]
}

export function InventoryView({ items, plan = [], onAdd, onEdit, onRemove }: Props) {
  const [groupLayer, setGroupLayer] = useState<GroupLayer>('place')
  const [locationFilter, setLocationFilter] = useState<Location | 'all'>('all')
  const [urgencyFilter, setUrgencyFilter] = useState<Urgency | 'all'>('all')
  const [foodFilter, setFoodFilter] = useState<FoodType | 'all'>('all')
  const [query, setQuery] = useState('')
  const [showForm, setShowForm] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [formKind, setFormKind] = useState<'add' | 'need' | 'edit'>('add')
  const [form, setForm] = useState(emptyForm)
  const formRef = useRef<HTMLFormElement>(null)

  const reserved = useMemo(() => reservationsByItemId(plan), [plan])

  useEffect(() => {
    if (!showForm) return
    const id = window.requestAnimationFrame(() => {
      formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    })
    return () => window.cancelAnimationFrame(id)
  }, [showForm, formKind, editingId])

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

  const groups = useMemo((): InvGroup[] => {
    if (groupLayer === 'food') {
      return FOOD_TYPES.map((type) => ({
        key: type,
        label: FOOD_TYPE_LABEL[type],
        items: filtered.filter((i) => inferFoodType(i) === type),
      })).filter((g) => g.items.length > 0)
    }
    if (groupLayer === 'urgency') {
      return URGENCIES.map((u) => ({
        key: u,
        label: URGENCY_LABEL[u],
        items: filtered.filter((i) => i.urgency === u),
      })).filter((g) => g.items.length > 0)
    }
    return LOCATIONS.map((loc) => ({
      key: loc,
      label: LOCATION_LABEL[loc],
      items: filtered.filter((i) => i.location === loc),
    })).filter((g) => g.items.length > 0)
  }, [filtered, groupLayer])

  const useSoonCount = items.filter((i) => i.urgency === 'use-soon').length
  const needCount = items.filter((i) => i.location === 'to-shop').length
  const activeLayer = GROUP_LAYERS.find((l) => l.id === groupLayer)!

  function switchLayer(next: GroupLayer) {
    setGroupLayer(next)
    // Reset within-layer filters when switching organization so the new layer reads cleanly
    setLocationFilter('all')
    setFoodFilter('all')
    setUrgencyFilter('all')
  }

  function openAdd(defaults?: Partial<typeof emptyForm>, kind: 'add' | 'need' = 'add') {
    setEditingId(null)
    setFormKind(kind)
    setForm({ ...emptyForm, ...defaults })
    setShowForm(true)
  }

  function openEdit(item: InventoryItem) {
    setEditingId(item.id)
    setFormKind('edit')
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
    setFormKind('add')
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
            {groupLayer !== 'place' && (
              <span className={`badge badge-loc${isNeed ? ' badge-need' : ''}`}>
                {LOCATION_LABEL[item.location]}
              </span>
            )}
            {groupLayer !== 'food' && (
              <span className="badge badge-food">{FOOD_TYPE_LABEL[food]}</span>
            )}
            {groupLayer !== 'urgency' && !isNeed && (
              <span className={`badge badge-${item.urgency}`}>{URGENCY_LABEL[item.urgency]}</span>
            )}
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
            className="btn btn-need"
            onClick={() =>
              openAdd(
                { location: 'to-shop', quantity: 'need', urgency: 'use-soon', notes: 'Need to buy' },
                'need',
              )
            }
          >
            Need item
          </button>
          <button type="button" className="btn btn-primary" onClick={() => openAdd(undefined, 'add')}>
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

      <div className="kitchen-layers" role="group" aria-label="Group kitchen by">
        <p className="kitchen-layers-label">Group</p>
        <div className="kitchen-layer-switch">
          {GROUP_LAYERS.map((layer) => (
            <button
              key={layer.id}
              type="button"
              className={`kitchen-layer-btn${groupLayer === layer.id ? ' active' : ''}`}
              aria-pressed={groupLayer === layer.id}
              onClick={() => switchLayer(layer.id)}
            >
              <span className="kitchen-layer-title">{layer.label}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="toolbar kitchen-narrow-toolbar" aria-label={`Narrow ${activeLayer.label}`}>
        {groupLayer === 'place' &&
          (['all', ...LOCATIONS] as const).map((loc) => (
            <button
              key={loc}
              type="button"
              className={`filter-chip ${locationFilter === loc ? 'active' : ''}`}
              onClick={() => setLocationFilter(loc)}
            >
              {loc === 'all' ? 'All places' : LOCATION_LABEL[loc]}
            </button>
          ))}
        {groupLayer === 'food' &&
          (['all', ...FOOD_TYPES] as const).map((type) => (
            <button
              key={type}
              type="button"
              className={`filter-chip ${foodFilter === type ? 'active' : ''}`}
              onClick={() => setFoodFilter(type)}
            >
              {type === 'all' ? 'All types' : FOOD_TYPE_LABEL[type]}
            </button>
          ))}
        {groupLayer === 'urgency' &&
          (['all', ...URGENCIES] as const).map((u) => (
            <button
              key={u}
              type="button"
              className={`filter-chip ${urgencyFilter === u ? 'active' : ''}`}
              onClick={() => setUrgencyFilter(u)}
            >
              {u === 'all' ? 'Any urgency' : URGENCY_LABEL[u]}
            </button>
          ))}
      </div>

      {showForm && (
        <form ref={formRef} className="form-sheet kitchen-form-sheet" onSubmit={submit}>
          <h3>
            {editingId ? 'Edit item' : formKind === 'need' ? 'Need to buy' : 'Add to inventory'}
          </h3>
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
                    {URGENCY_LABEL[u]}
                  </option>
                ))}
              </select>
            </label>
            <label className="field" style={{ gridColumn: '1 / -1' }}>
              Notes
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
        {filtered.length}/{items.length}
      </p>

      <div className="inventory-list">
        {groups.map((group) => (
          <div key={group.key} className={`inv-group inv-group-${groupLayer}`}>
            <div className="inv-group-head">
              <h3 className="inv-group-title">{group.label}</h3>
              <span className="inv-group-count">{group.items.length}</span>
            </div>
            {group.items.map(renderRow)}
          </div>
        ))}
        {filtered.length === 0 && (
          <p className="empty-day">No matches</p>
        )}
      </div>
    </section>
  )
}
