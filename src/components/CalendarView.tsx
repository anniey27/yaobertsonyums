import { useEffect, useMemo, useRef, useState } from 'react'
import { formatDayLabel, toISODate, weekDays } from '../lib/dates'
import {
  cookLabel,
  makeDineOutSlot,
  makeTbdSlot,
  mealHasCookPage,
  mealLabel,
  shoppingGaps,
} from '../lib/meals'
import type { CookBy, MealType, PlannedMeal } from '../types'

type Props = {
  weekStart: string
  plan: PlannedMeal[]
  onShiftWeek: (delta: number) => void
  onGoToCurrentWeek: () => void
  onSaveMeal: (meal: PlannedMeal) => void
  onClearMeal: (id: string) => void
  /** Open GPT-depth cook page for an assigned meal (Manual dinner or Plan assign). */
  onOpenCook?: (meal: PlannedMeal) => void
}

export function CalendarView({
  weekStart,
  plan,
  onShiftWeek,
  onGoToCurrentWeek,
  onSaveMeal,
  onClearMeal,
  onOpenCook,
}: Props) {
  const days = weekDays(weekStart)
  const todayIso = toISODate(new Date())
  const gaps = shoppingGaps(plan)
  const [editing, setEditing] = useState<PlannedMeal | null>(null)
  const todayRef = useRef<HTMLElement | null>(null)

  const goTodayRef = useRef(onGoToCurrentWeek)
  goTodayRef.current = onGoToCurrentWeek

  // Land on the week that contains today whenever Calendar opens / day rolls over.
  useEffect(() => {
    goTodayRef.current()
    const now = new Date()
    const nextMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1)
    const wait = Math.max(1000, nextMidnight.getTime() - now.getTime() + 50)
    const timer = window.setTimeout(() => goTodayRef.current(), wait)
    return () => window.clearTimeout(timer)
  }, [todayIso])

  useEffect(() => {
    if (!days.includes(todayIso)) return
    todayRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' })
  }, [weekStart, todayIso, days])

  const byDay = useMemo(() => {
    const map = new Map<string, PlannedMeal[]>()
    for (const day of days) map.set(day, [])
    for (const meal of plan) {
      const list = map.get(meal.day) ?? []
      list.push(meal)
      map.set(meal.day, list)
    }
    return map
  }, [plan, days])

  function saveEdit(e: React.FormEvent) {
    e.preventDefault()
    if (!editing) return
    onSaveMeal(editing)
    setEditing(null)
  }

  const plannedCount = plan.filter((m) => m.slotKind === 'meal').length

  return (
    <section className="panel calendar-panel">
      <div className="section-head">
        <h2>Calendar</h2>
      </div>

      <div className="toolbar week-toolbar">
        <button type="button" className="btn" onClick={() => onShiftWeek(-1)} aria-label="Previous week">
          ←
        </button>
        <span className="week-title">Week of {formatDayLabel(weekStart).date}</span>
        <button type="button" className="btn" onClick={() => onShiftWeek(1)} aria-label="Next week">
          →
        </button>
        {!days.includes(todayIso) && (
          <button type="button" className="btn btn-primary" onClick={onGoToCurrentWeek}>
            Today
          </button>
        )}
      </div>

      <div className="week-grid calendar-week">
        {days.map((day) => {
          const label = formatDayLabel(day)
          const meals = byDay.get(day) ?? []
          const isToday = day === todayIso
          return (
            <article
              key={day}
              ref={isToday ? todayRef : undefined}
              className={`day-block${isToday ? ' day-today' : ''}`}
            >
              <div className="day-label">
                <strong>{label.weekday}</strong>
                <span>{label.date}{isToday ? ' · today' : ''}</span>
              </div>
              {meals.length === 0 && <p className="empty-day">Nothing planned</p>}
              {meals.map((meal) =>
                editing?.id === meal.id ? (
                  <form key={meal.id} className="form-sheet nest-form" onSubmit={saveEdit}>
                    <label className="field">
                      Title
                      <input
                        value={editing.title}
                        onChange={(e) => setEditing({ ...editing, title: e.target.value })}
                        required
                      />
                    </label>
                    <label className="field">
                      Slot
                      <select
                        value={editing.slotKind}
                        onChange={(e) => {
                          const slotKind = e.target.value as PlannedMeal['slotKind']
                          setEditing({
                            ...editing,
                            slotKind,
                            title:
                              slotKind === 'tbd'
                                ? 'TBD'
                                : slotKind === 'dine-out'
                                  ? 'Dine out'
                                  : editing.title === 'TBD' || editing.title === 'Dine out'
                                    ? ''
                                    : editing.title,
                          })
                        }}
                      >
                        <option value="meal">Cook</option>
                        <option value="tbd">TBD</option>
                        <option value="dine-out">Dine out</option>
                      </select>
                    </label>
                    {editing.slotKind === 'meal' && (
                      <label className="field">
                        Who cooks
                        <select
                          value={editing.cookedBy}
                          onChange={(e) =>
                            setEditing({ ...editing, cookedBy: e.target.value as CookBy })
                          }
                        >
                          <option value="either">Either</option>
                          <option value="annie">Annie</option>
                          <option value="drew">Drew</option>
                          <option value="both">Both</option>
                        </select>
                      </label>
                    )}
                    <label className="field">
                      Type
                      <select
                        value={editing.mealType}
                        onChange={(e) =>
                          setEditing({ ...editing, mealType: e.target.value as MealType })
                        }
                      >
                        <option value="dinner">Dinner</option>
                        <option value="lunch">Lunch</option>
                      </select>
                    </label>
                    <div className="form-actions">
                      <button type="submit" className="btn btn-primary">
                        Save
                      </button>
                      <button type="button" className="btn btn-ghost" onClick={() => setEditing(null)}>
                        Cancel
                      </button>
                    </div>
                  </form>
                ) : (
                  <div
                    key={meal.id}
                    className={`meal-slot meal-${meal.mealType} slot-${meal.slotKind}`}
                  >
                    <div className="tag-row">
                      <span className="soft-tag">{mealLabel(meal)}</span>
                      {meal.slotKind === 'meal' && (
                        <span className="soft-tag cook-tag">{cookLabel(meal.cookedBy)}</span>
                      )}
                      {meal.minutes ? <span className="soft-tag">~{meal.minutes} min</span> : null}
                    </div>
                    <h3 className="meal-title">{meal.title}</h3>
                    {meal.notes ? <p className="meal-notes">{meal.notes}</p> : null}
                    {meal.slotKind === 'meal' &&
                      meal.needsShopping.filter((n) => !/\(optional\)/i.test(n)).length > 0 && (
                        <p className="missing-line">
                          Need:{' '}
                          {meal.needsShopping.filter((n) => !/\(optional\)/i.test(n)).join(', ')}
                        </p>
                      )}
                    <div className="form-actions meal-slot-actions">
                      {mealHasCookPage(meal) && (
                        <button
                          type="button"
                          className="btn btn-primary meal-cook-btn"
                          onClick={() => onOpenCook?.(meal)}
                        >
                          Cook
                        </button>
                      )}
                      <button type="button" className="btn" onClick={() => setEditing(meal)}>
                        Edit
                      </button>
                      <button
                        type="button"
                        className="btn btn-ghost"
                        onClick={() => onClearMeal(meal.id)}
                      >
                        Clear
                      </button>
                    </div>
                  </div>
                ),
              )}
              <div className="form-actions day-quick">
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => onSaveMeal(makeTbdSlot(day, 'dinner'))}
                >
                  TBD
                </button>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => onSaveMeal(makeDineOutSlot(day, 'dinner'))}
                >
                  Dine out
                </button>
              </div>
            </article>
          )
        })}
      </div>

      <aside className="shop-list">
        <h3>Shopping gaps</h3>
        {gaps.length === 0 ? (
          <p className="stat-line">
            {plannedCount === 0
              ? 'Assign meals from Plan to see anything you’re short on.'
              : 'Looking good — mostly using what you have.'}
          </p>
        ) : (
          <ul>
            {gaps.map((g) => (
              <li key={g.name}>
                <strong>{g.name}</strong>
                <span className="stat-line"> — {g.forMeals.join(', ')}</span>
              </li>
            ))}
          </ul>
        )}
      </aside>
    </section>
  )
}
