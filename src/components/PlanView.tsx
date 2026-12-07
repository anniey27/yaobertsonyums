import { useMemo, useState } from 'react'
import { formatDayLabel, weekDays } from '../lib/dates'
import { mealLabel, shoppingGaps } from '../lib/meals'
import type { InventoryItem, MealFor, MealType, PlannedMeal } from '../types'

type Props = {
  weekStart: string
  plan: PlannedMeal[]
  inventory: InventoryItem[]
  onGenerate: (replaceAll?: boolean) => void
  onShiftWeek: (delta: number) => void
  onSaveMeal: (meal: PlannedMeal) => void
  onClearMeal: (id: string) => void
  onAddDrewTurkeyLunch: () => void
}

type Draft = {
  id?: string
  title: string
  notes: string
  needsShopping: string
  mealType: MealType
  forWhom: MealFor
  usesItemIds: string[]
}

const emptyDraft = (mealType: MealType = 'dinner'): Draft => ({
  title: '',
  notes: '',
  needsShopping: '',
  mealType,
  forWhom: mealType === 'lunch' ? 'drew' : 'both',
  usesItemIds: [],
})

export function PlanView({
  weekStart,
  plan,
  inventory,
  onGenerate,
  onShiftWeek,
  onSaveMeal,
  onClearMeal,
  onAddDrewTurkeyLunch,
}: Props) {
  const days = weekDays(weekStart)
  const byDay = useMemo(() => {
    const map = new Map<string, PlannedMeal[]>()
    for (const day of days) map.set(day, [])
    for (const meal of plan) {
      const list = map.get(meal.day) ?? []
      list.push(meal)
      map.set(meal.day, list)
    }
    for (const [, list] of map) {
      list.sort((a, b) => {
        if (a.mealType === b.mealType) return a.forWhom.localeCompare(b.forWhom)
        return a.mealType === 'lunch' ? -1 : 1
      })
    }
    return map
  }, [plan, days])

  const gaps = shoppingGaps(plan)
  const nameById = useMemo(() => new Map(inventory.map((i) => [i.id, i.name])), [inventory])
  const hasTurkey = inventory.some((i) => i.id === 'turkey-stuffing')
  const hasTurkeyLunch = plan.some(
    (m) => m.mealType === 'lunch' && m.usesItemIds.includes('turkey-stuffing'),
  )

  const [editingKey, setEditingKey] = useState<string | null>(null)
  const [draft, setDraft] = useState<Draft>(emptyDraft())

  function startEdit(day: string, meal?: PlannedMeal, mealType: MealType = 'dinner') {
    setEditingKey(meal?.id ?? `new-${day}-${mealType}`)
    if (meal) {
      setDraft({
        id: meal.id,
        title: meal.title,
        notes: meal.notes,
        needsShopping: meal.needsShopping.join(', '),
        mealType: meal.mealType ?? 'dinner',
        forWhom: meal.forWhom ?? 'both',
        usesItemIds: meal.usesItemIds ?? [],
      })
    } else {
      setDraft(emptyDraft(mealType))
    }
  }

  function saveEdit(e: React.FormEvent, day: string) {
    e.preventDefault()
    if (!draft.title.trim()) return
    const forWhom = draft.mealType === 'dinner' ? 'both' : draft.forWhom
    onSaveMeal({
      id: draft.id ?? `${draft.mealType}-${day}-${forWhom}-${Date.now().toString(36).slice(-4)}`,
      day,
      mealType: draft.mealType,
      forWhom,
      title: draft.title.trim(),
      notes: draft.notes.trim(),
      usesItemIds: draft.usesItemIds,
      needsShopping: draft.needsShopping
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
    })
    setEditingKey(null)
  }

  const useSoon = inventory.filter((i) => i.urgency === 'use-soon')

  return (
    <section className="panel">
      <div className="section-head">
        <div>
          <h2>This week’s plan</h2>
          <p>
            Dinners first, mild for Annie — heat on the side for Drew.
            {useSoon.length > 0
              ? ` Using soon: ${useSoon.map((i) => i.name.replace(/ \(.*\)/, '')).join(', ')}.`
              : ''}
          </p>
        </div>
      </div>

      <div className="toolbar">
        <button type="button" className="btn" onClick={() => onShiftWeek(-1)}>
          ← Prev
        </button>
        <button type="button" className="btn" onClick={() => onShiftWeek(1)}>
          Next →
        </button>
        <span className="spacer" />
        {hasTurkey && !hasTurkeyLunch && (
          <button type="button" className="btn" onClick={onAddDrewTurkeyLunch}>
            Drew’s turkey lunch
          </button>
        )}
        <button type="button" className="btn btn-accent" onClick={() => onGenerate(true)}>
          Suggest a week
        </button>
        {plan.some((m) => m.mealType === 'dinner') && (
          <button type="button" className="btn" onClick={() => onGenerate(false)}>
            Fill empty dinners
          </button>
        )}
      </div>

      <div className="week-grid">
        {days.map((day) => {
          const label = formatDayLabel(day)
          const meals = byDay.get(day) ?? []
          const dinners = meals.filter((m) => m.mealType === 'dinner')
          const lunches = meals.filter((m) => m.mealType === 'lunch')
          const isEditingNewDinner = editingKey === `new-${day}-dinner`
          const isEditingNewLunch = editingKey === `new-${day}-lunch`

          return (
            <article key={day} className="day-block">
              <div className="day-label">
                <strong>{label.weekday}</strong>
                <span>{label.date}</span>
              </div>

              {lunches.map((meal) => (
                <MealBlock
                  key={meal.id}
                  meal={meal}
                  nameById={nameById}
                  inventory={inventory}
                  editing={editingKey === meal.id}
                  draft={draft}
                  setDraft={setDraft}
                  onStartEdit={() => startEdit(day, meal)}
                  onCancel={() => setEditingKey(null)}
                  onSave={(e) => saveEdit(e, day)}
                  onClear={() => onClearMeal(meal.id)}
                />
              ))}

              {isEditingNewLunch && (
                <MealEditForm
                  draft={draft}
                  setDraft={setDraft}
                  inventory={inventory}
                  onCancel={() => setEditingKey(null)}
                  onSave={(e) => saveEdit(e, day)}
                />
              )}

              {dinners.map((meal) => (
                <MealBlock
                  key={meal.id}
                  meal={meal}
                  nameById={nameById}
                  inventory={inventory}
                  editing={editingKey === meal.id}
                  draft={draft}
                  setDraft={setDraft}
                  onStartEdit={() => startEdit(day, meal)}
                  onCancel={() => setEditingKey(null)}
                  onSave={(e) => saveEdit(e, day)}
                  onClear={() => onClearMeal(meal.id)}
                />
              ))}

              {isEditingNewDinner && (
                <MealEditForm
                  draft={draft}
                  setDraft={setDraft}
                  inventory={inventory}
                  onCancel={() => setEditingKey(null)}
                  onSave={(e) => saveEdit(e, day)}
                />
              )}

              {!isEditingNewDinner && dinners.length === 0 && (
                <p className="empty-day">No dinner planned yet.</p>
              )}

              <div className="form-actions" style={{ marginTop: '0.25rem' }}>
                {!isEditingNewDinner && dinners.length === 0 && (
                  <button type="button" className="btn" onClick={() => startEdit(day, undefined, 'dinner')}>
                    Add dinner
                  </button>
                )}
                {!isEditingNewLunch && (
                  <button type="button" className="btn btn-ghost" onClick={() => startEdit(day, undefined, 'lunch')}>
                    Add lunch
                  </button>
                )}
              </div>
            </article>
          )
        })}
      </div>

      <aside className="shop-list">
        <h3>Shopping gaps</h3>
        {gaps.length === 0 ? (
          <p className="stat-line">
            {plan.length === 0
              ? 'Generate a week to see anything you might need to pick up.'
              : 'Nice — this plan mostly uses what you already have.'}
          </p>
        ) : (
          <ul>
            {gaps.map((g) => (
              <li key={g.name}>
                <strong>{g.name}</strong>
                <span className="stat-line"> — for {g.forMeals.join(', ')}</span>
              </li>
            ))}
          </ul>
        )}
      </aside>
    </section>
  )
}

function MealBlock({
  meal,
  nameById,
  inventory,
  editing,
  draft,
  setDraft,
  onStartEdit,
  onCancel,
  onSave,
  onClear,
}: {
  meal: PlannedMeal
  nameById: Map<string, string>
  inventory: InventoryItem[]
  editing: boolean
  draft: Draft
  setDraft: React.Dispatch<React.SetStateAction<Draft>>
  onStartEdit: () => void
  onCancel: () => void
  onSave: (e: React.FormEvent) => void
  onClear: () => void
}) {
  if (editing) {
    return (
      <MealEditForm
        draft={draft}
        setDraft={setDraft}
        inventory={inventory}
        onCancel={onCancel}
        onSave={onSave}
      />
    )
  }

  return (
    <div className={`meal-slot meal-${meal.mealType}`}>
      <div className="tag-row" style={{ marginBottom: '0.25rem' }}>
        <span className={`badge badge-${meal.mealType === 'lunch' ? 'this-week' : 'fine'}`}>
          {mealLabel(meal)}
        </span>
      </div>
      <h3 className="meal-title">{meal.title}</h3>
      {meal.notes ? <p className="meal-notes">{meal.notes}</p> : null}
      <div className="tag-row">
        {meal.usesItemIds.map((id) => (
          <span key={id} className="tag">
            {nameById.get(id) ?? id}
          </span>
        ))}
        {meal.needsShopping.map((need) => (
          <span key={need} className="tag tag-shop">
            shop: {need}
          </span>
        ))}
      </div>
      <div className="form-actions" style={{ marginTop: '0.35rem' }}>
        <button type="button" className="btn" onClick={onStartEdit}>
          Edit
        </button>
        <button type="button" className="btn btn-ghost" onClick={onClear}>
          Clear
        </button>
      </div>
    </div>
  )
}

function MealEditForm({
  draft,
  setDraft,
  inventory,
  onCancel,
  onSave,
}: {
  draft: Draft
  setDraft: React.Dispatch<React.SetStateAction<Draft>>
  inventory: InventoryItem[]
  onCancel: () => void
  onSave: (e: React.FormEvent) => void
}) {
  return (
    <form className="form-sheet" style={{ margin: '0.35rem 0', boxShadow: 'none' }} onSubmit={onSave}>
      <div className="form-grid">
        <label className="field">
          Type
          <select
            value={draft.mealType}
            onChange={(e) => {
              const mealType = e.target.value as MealType
              setDraft((d) => ({
                ...d,
                mealType,
                forWhom: mealType === 'dinner' ? 'both' : d.forWhom === 'both' ? 'drew' : d.forWhom,
              }))
            }}
          >
            <option value="dinner">Dinner</option>
            <option value="lunch">Lunch</option>
          </select>
        </label>
        {draft.mealType === 'lunch' && (
          <label className="field">
            Whose lunch
            <select
              value={draft.forWhom}
              onChange={(e) => setDraft((d) => ({ ...d, forWhom: e.target.value as MealFor }))}
            >
              <option value="drew">Drew</option>
              <option value="annie">Annie</option>
              <option value="both">Both</option>
            </select>
          </label>
        )}
        <label className="field" style={{ gridColumn: '1 / -1' }}>
          {draft.mealType === 'lunch' ? 'Lunch' : 'Dinner'}
          <input
            value={draft.title}
            onChange={(e) => setDraft((d) => ({ ...d, title: e.target.value }))}
            required
            autoFocus
            placeholder={
              draft.mealType === 'lunch' ? 'Turkey & stuffing leftovers' : 'Pasta night'
            }
          />
        </label>
        <label className="field" style={{ gridColumn: '1 / -1' }}>
          Uses from inventory
          <select
            value=""
            onChange={(e) => {
              const id = e.target.value
              if (!id || draft.usesItemIds.includes(id)) return
              setDraft((d) => ({ ...d, usesItemIds: [...d.usesItemIds, id] }))
            }}
          >
            <option value="">Add an item…</option>
            {inventory.map((i) => (
              <option key={i.id} value={i.id}>
                {i.name}
              </option>
            ))}
          </select>
          {draft.usesItemIds.length > 0 && (
            <div className="tag-row" style={{ marginTop: '0.4rem' }}>
              {draft.usesItemIds.map((id) => (
                <button
                  key={id}
                  type="button"
                  className="tag"
                  onClick={() =>
                    setDraft((d) => ({
                      ...d,
                      usesItemIds: d.usesItemIds.filter((x) => x !== id),
                    }))
                  }
                >
                  {inventory.find((i) => i.id === id)?.name ?? id} ×
                </button>
              ))}
            </div>
          )}
        </label>
        <label className="field" style={{ gridColumn: '1 / -1' }}>
          Notes
          <textarea
            value={draft.notes}
            onChange={(e) => setDraft((d) => ({ ...d, notes: e.target.value }))}
          />
        </label>
        <label className="field" style={{ gridColumn: '1 / -1' }}>
          Shopping gaps <span className="hint">(comma-separated)</span>
          <input
            value={draft.needsShopping}
            onChange={(e) => setDraft((d) => ({ ...d, needsShopping: e.target.value }))}
            placeholder="lemon, cilantro"
          />
        </label>
      </div>
      <div className="form-actions">
        <button type="submit" className="btn btn-primary">
          Save
        </button>
        <button type="button" className="btn btn-ghost" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </form>
  )
}
