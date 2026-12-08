import { useEffect, useMemo, useRef, useState } from 'react'
import { formatDayLabel, toISODate, weekDays } from '../lib/dates'
import {
  mealHistoryTrends,
  plannedMealFromHistory,
  sortMealHistory,
} from '../lib/history'
import {
  buildLeftoverReheatRecipe,
  buildManualDinnerRecipe,
  cookLabel,
  ingredientsFromPlannedMeal,
  isLeftoverReheatMeal,
  makeDineOutSlot,
  makeTbdSlot,
  mealHasCookPage,
  mealLabel,
  shoppingGaps,
} from '../lib/meals'
import { stepLines } from '../lib/recipeFormat'
import type {
  CookBy,
  InventoryItem,
  MealHistoryEntry,
  MealType,
  PlannedMeal,
  Recipe,
  RecipeIngredient,
} from '../types'

type Props = {
  weekStart: string
  plan: PlannedMeal[]
  inventory: InventoryItem[]
  mealHistory: MealHistoryEntry[]
  onShiftWeek: (delta: number) => void
  onGoToCurrentWeek: () => void
  onSaveMeal: (meal: PlannedMeal) => void
  onClearMeal: (id: string) => void
  onCompleteMeal: (id: string) => void
  onRemoveHistory: (id: string) => void
  onAddRecipe?: (recipe: Recipe) => void
  /** Open GPT-depth cook page for an assigned meal (Manual dinner or Plan assign). */
  onOpenCook?: (meal: PlannedMeal) => void
}

function cookShort(c: CookBy): string {
  if (c === 'annie') return 'Annie'
  if (c === 'drew') return 'Drew'
  if (c === 'both') return 'Both'
  return 'Either'
}

function uid(prefix: string): string {
  return `${prefix}-${Math.random().toString(36).slice(2, 9)}`
}

function ingredientsTextFromMeal(meal: PlannedMeal, inventory: InventoryItem[]): string {
  return ingredientsFromPlannedMeal(meal, inventory)
    .map((i) => (i.amount ? `${i.name} — ${i.amount}` : i.name))
    .join('\n')
}

function parseIngredientsText(text: string): RecipeIngredient[] {
  return text
    .split(/\n|,/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const parts = line.split(/\s+[—–-]\s+|\s+:\s+/)
      if (parts.length >= 2) {
        return { name: parts[0].trim(), amount: parts.slice(1).join(' - ').trim() }
      }
      return { name: line }
    })
}

export function CalendarView({
  weekStart,
  plan,
  inventory,
  mealHistory,
  onShiftWeek,
  onGoToCurrentWeek,
  onSaveMeal,
  onClearMeal,
  onCompleteMeal,
  onRemoveHistory,
  onAddRecipe,
  onOpenCook,
}: Props) {
  const days = weekDays(weekStart)
  const todayIso = toISODate(new Date())
  const gaps = shoppingGaps(plan)
  const [editing, setEditing] = useState<PlannedMeal | null>(null)
  const [editIngredients, setEditIngredients] = useState('')
  const [reuseEntry, setReuseEntry] = useState<MealHistoryEntry | null>(null)
  const [reuseDay, setReuseDay] = useState(todayIso)
  const todayRef = useRef<HTMLElement | null>(null)
  const historySorted = useMemo(() => sortMealHistory(mealHistory), [mealHistory])
  const trends = useMemo(() => mealHistoryTrends(mealHistory), [mealHistory])

  const goTodayRef = useRef(onGoToCurrentWeek)
  goTodayRef.current = onGoToCurrentWeek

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

  function startEdit(meal: PlannedMeal) {
    setEditing(meal)
    setEditIngredients(
      meal.slotKind === 'meal' ? ingredientsTextFromMeal(meal, inventory) : '',
    )
  }

  function saveEdit(e: React.FormEvent) {
    e.preventDefault()
    if (!editing) return

    if (editing.slotKind !== 'meal') {
      onSaveMeal(editing)
      setEditing(null)
      setEditIngredients('')
      return
    }

    const parsed = parseIngredientsText(editIngredients)
    const recovered = ingredientsFromPlannedMeal(editing, inventory)
    const byName = new Map(recovered.map((i) => [i.name.toLowerCase(), i]))
    const ingredients =
      parsed.length > 0
        ? parsed.map((p) => {
            const hit = byName.get(p.name.toLowerCase())
            return {
              name: p.name,
              amount: p.amount || hit?.amount,
              inventoryId: hit?.inventoryId,
            }
          })
        : recovered

    // Leftover reheat slots keep a reheat cook page (don’t rewrite into a full dinner)
    if (isLeftoverReheatMeal(editing)) {
      const leftoverId =
        (editing.recipeId || editing.ideaKey || '').replace(/^leftover-/, '') ||
        editing.consumedItems?.[0]?.id ||
        editing.usesItemIds?.[0] ||
        editing.id
      const sourceItem =
        editing.consumedItems?.find((i) => i.id === leftoverId) ||
        inventory.find((i) => i.id === leftoverId) ||
        ({
          id: leftoverId,
          name: editing.title.replace(/^reheat:\s*/i, '').trim() || editing.title,
          quantity: ingredients[0]?.amount || '1 portion',
          notes: editing.notes,
          urgency: 'use-soon' as const,
          leftoverFromMeal: undefined,
          leftoverFromDay: undefined,
        })
      const stable = {
        ...buildLeftoverReheatRecipe(sourceItem),
        id: editing.recipeId || `leftover-${leftoverId}`,
        key: editing.ideaKey || `leftover-${leftoverId}`,
        title: editing.title.trim().startsWith('Reheat')
          ? editing.title.trim()
          : `Reheat: ${editing.title.trim()}`,
        notes: editing.notes ?? '',
      }
      onAddRecipe?.(stable)
      onSaveMeal({
        ...editing,
        title: stable.title,
        notes: editing.notes ?? '',
        recipeId: stable.id,
        ideaKey: stable.key,
        minutes: stable.minutes,
        steps: stepLines(stable.steps),
      })
      setEditing(null)
      setEditIngredients('')
      return
    }

    const recipe = buildManualDinnerRecipe({
      title: editing.title.trim(),
      ingredients,
      notes: editing.notes?.trim() || undefined,
      mealType: editing.mealType,
    })
    // Keep stable ids when editing an existing cook page
    const stable = {
      ...recipe,
      id: editing.recipeId || recipe.id,
      key: editing.ideaKey || recipe.key,
    }
    onAddRecipe?.(stable)

    onSaveMeal({
      ...editing,
      title: editing.title.trim(),
      notes: editing.notes ?? '',
      recipeId: stable.id,
      ideaKey: stable.key,
      minutes: stable.minutes,
      steps: stepLines(stable.steps),
      needsShopping:
        ingredients
          .filter((i) => !i.inventoryId)
          .map((i) => i.name)
          .filter(Boolean) || editing.needsShopping,
    })
    setEditing(null)
    setEditIngredients('')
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
                <span>
                  {label.date}
                  {isToday ? ' · today' : ''}
                </span>
              </div>
              {meals.length === 0 && <p className="empty-day">Empty</p>}
              {meals.map((meal) =>
                editing?.id === meal.id ? (
                  <form key={meal.id} className="form-sheet nest-form" onSubmit={saveEdit}>
                    <label className="field">
                      Dinner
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
                      <>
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
                        <label className="field">
                          Ingredients
                          <textarea
                            className="edit-ingredients"
                            rows={4}
                            value={editIngredients}
                            onChange={(e) => setEditIngredients(e.target.value)}
                            placeholder={'pork belly — 1 pack\nbroccoli — 1 head\nmash'}
                          />
                        </label>
                        <label className="field">
                          Notes
                          <input
                            value={editing.notes}
                            onChange={(e) => setEditing({ ...editing, notes: e.target.value })}
                            placeholder="Optional"
                          />
                        </label>
                      </>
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
                        {editing.slotKind === 'meal' ? 'Save + cook page' : 'Save'}
                      </button>
                      <button
                        type="button"
                        className="btn btn-ghost"
                        onClick={() => {
                          setEditing(null)
                          setEditIngredients('')
                        }}
                      >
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
                      {meal.completedAt ? <span className="soft-tag done-tag">Done</span> : null}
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
                      {!meal.completedAt && (
                        <button
                          type="button"
                          className="btn btn-secondary"
                          onClick={() => onCompleteMeal(meal.id)}
                        >
                          Done
                        </button>
                      )}
                      <button type="button" className="btn" onClick={() => startEdit(meal)}>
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
          <p className="stat-line">{plannedCount === 0 ? 'No meals yet' : 'Nothing short'}</p>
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

      <aside className="history-panel">
        <div className="section-head">
          <h2>History</h2>
        </div>
        {trends.total === 0 ? (
          <p className="stat-line">Mark a day Done to save it here</p>
        ) : (
          <>
            <div className="history-trends">
              <p className="stat-line">
                {trends.total} saved
                {trends.byCook.annie || trends.byCook.drew || trends.byCook.both
                  ? ` · Annie ${trends.byCook.annie} · Drew ${trends.byCook.drew}${
                      trends.byCook.both ? ` · Both ${trends.byCook.both}` : ''
                    }`
                  : ''}
              </p>
              {trends.topTitles.length > 0 && (
                <ul className="history-top">
                  {trends.topTitles.map((t) => (
                    <li key={t.title}>
                      <strong>{t.title}</strong>
                      <span className="stat-line"> ×{t.count}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <ul className="history-list">
              {historySorted.slice(0, 24).map((entry) => {
                const label = formatDayLabel(entry.day)
                return (
                  <li key={entry.id} className="history-row">
                    <div>
                      <strong>{entry.title}</strong>
                      <p className="stat-line">
                        {label.weekday} {label.date}
                        {entry.slotKind === 'tbd'
                          ? ' · TBD'
                          : entry.slotKind === 'dine-out'
                            ? ' · Dine out'
                            : ` · ${cookShort(entry.cookedBy)}`}
                      </p>
                    </div>
                    <div className="form-actions history-row-actions">
                      <button
                        type="button"
                        className="btn btn-secondary"
                        onClick={() => {
                          setReuseEntry(entry)
                          setReuseDay(todayIso)
                        }}
                      >
                        Again
                      </button>
                      <button
                        type="button"
                        className="btn btn-ghost"
                        onClick={() => onRemoveHistory(entry.id)}
                      >
                        Remove
                      </button>
                    </div>
                  </li>
                )
              })}
            </ul>
          </>
        )}
      </aside>

      {reuseEntry && (
        <div className="assign-layer">
          <button
            type="button"
            className="yaobert-scrim"
            aria-label="Cancel"
            onClick={() => setReuseEntry(null)}
          />
          <form
            className="form-sheet assign-sheet history-reuse-sheet"
            onSubmit={(e) => {
              e.preventDefault()
              onSaveMeal(plannedMealFromHistory(reuseEntry, reuseDay, uid('meal')))
              setReuseEntry(null)
            }}
          >
            <h3>Again</h3>
            <p className="meal-notes">{reuseEntry.title}</p>
            <label className="field">
              Day
              <select value={reuseDay} onChange={(e) => setReuseDay(e.target.value)}>
                {days.map((d) => {
                  const label = formatDayLabel(d)
                  return (
                    <option key={d} value={d}>
                      {label.weekday} {label.date}
                      {d === todayIso ? ' · today' : ''}
                    </option>
                  )
                })}
              </select>
            </label>
            <div className="form-actions">
              <button type="submit" className="btn btn-primary">
                Add to day
              </button>
              <button type="button" className="btn btn-ghost" onClick={() => setReuseEntry(null)}>
                Cancel
              </button>
            </div>
          </form>
        </div>
      )}
    </section>
  )
}
