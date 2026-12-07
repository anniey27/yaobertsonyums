import { useMemo, useState } from 'react'
import { formatDayLabel, weekDays } from '../lib/dates'
import { shoppingGaps } from '../lib/meals'
import type { InventoryItem, PlannedMeal } from '../types'

type Props = {
  weekStart: string
  plan: PlannedMeal[]
  inventory: InventoryItem[]
  onGenerate: (replaceAll?: boolean) => void
  onShiftWeek: (delta: number) => void
  onSaveMeal: (meal: PlannedMeal) => void
  onClearMeal: (day: string) => void
}

export function PlanView({
  weekStart,
  plan,
  inventory,
  onGenerate,
  onShiftWeek,
  onSaveMeal,
  onClearMeal,
}: Props) {
  const days = weekDays(weekStart)
  const byDay = useMemo(() => {
    const map = new Map(plan.map((m) => [m.day, m]))
    return map
  }, [plan])

  const gaps = shoppingGaps(plan)
  const nameById = useMemo(() => {
    const map = new Map(inventory.map((i) => [i.id, i.name]))
    return map
  }, [inventory])

  const [editingDay, setEditingDay] = useState<string | null>(null)
  const [draft, setDraft] = useState({ title: '', notes: '', needsShopping: '' })

  function startEdit(day: string) {
    const meal = byDay.get(day)
    setEditingDay(day)
    setDraft({
      title: meal?.title ?? '',
      notes: meal?.notes ?? '',
      needsShopping: meal?.needsShopping.join(', ') ?? '',
    })
  }

  function saveEdit(e: React.FormEvent) {
    e.preventDefault()
    if (!editingDay || !draft.title.trim()) return
    const existing = byDay.get(editingDay)
    onSaveMeal({
      id: existing?.id ?? `meal-${editingDay}`,
      day: editingDay,
      title: draft.title.trim(),
      notes: draft.notes.trim(),
      usesItemIds: existing?.usesItemIds ?? [],
      needsShopping: draft.needsShopping
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
    })
    setEditingDay(null)
  }

  const useSoon = inventory.filter((i) => i.urgency === 'use-soon')

  return (
    <section className="panel">
      <div className="section-head">
        <div>
          <h2>This week’s dinners</h2>
          <p>
            Built around what you already have
            {useSoon.length > 0
              ? ` — especially ${useSoon.map((i) => i.name.replace(/ \(.*\)/, '')).join(', ')}.`
              : '.'}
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
        <button type="button" className="btn btn-accent" onClick={() => onGenerate(true)}>
          Suggest a week
        </button>
        {plan.length > 0 && (
          <button type="button" className="btn" onClick={() => onGenerate(false)}>
            Fill empty days
          </button>
        )}
      </div>

      <div className="week-grid">
        {days.map((day) => {
          const label = formatDayLabel(day)
          const meal = byDay.get(day)
          const isEditing = editingDay === day

          return (
            <article key={day} className="day-block">
              <div className="day-label">
                <strong>{label.weekday}</strong>
                <span>{label.date}</span>
              </div>

              {isEditing ? (
                <form className="form-sheet" style={{ margin: 0, boxShadow: 'none' }} onSubmit={saveEdit}>
                  <label className="field">
                    Dinner
                    <input
                      value={draft.title}
                      onChange={(e) => setDraft((d) => ({ ...d, title: e.target.value }))}
                      required
                      autoFocus
                    />
                  </label>
                  <label className="field">
                    Notes
                    <textarea
                      value={draft.notes}
                      onChange={(e) => setDraft((d) => ({ ...d, notes: e.target.value }))}
                    />
                  </label>
                  <label className="field">
                    Shopping gaps <span className="hint">(comma-separated)</span>
                    <input
                      value={draft.needsShopping}
                      onChange={(e) => setDraft((d) => ({ ...d, needsShopping: e.target.value }))}
                      placeholder="lemon, cilantro"
                    />
                  </label>
                  <div className="form-actions">
                    <button type="submit" className="btn btn-primary">
                      Save
                    </button>
                    <button type="button" className="btn btn-ghost" onClick={() => setEditingDay(null)}>
                      Cancel
                    </button>
                  </div>
                </form>
              ) : meal ? (
                <>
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
                    <button type="button" className="btn" onClick={() => startEdit(day)}>
                      Edit
                    </button>
                    <button type="button" className="btn btn-ghost" onClick={() => onClearMeal(day)}>
                      Clear
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <p className="empty-day">No dinner planned yet.</p>
                  <button type="button" className="btn" onClick={() => startEdit(day)}>
                    Add dinner
                  </button>
                </>
              )}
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
