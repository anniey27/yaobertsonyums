import { useMemo, useState } from 'react'
import { formatDayLabel, weekDays } from '../lib/dates'
import {
  assignOptionToDay,
  cookLabel,
  listMealOptions,
  makeDineOutSlot,
  makeTbdSlot,
  mealLabel,
  shoppingGaps,
  type RankedMealOption,
} from '../lib/meals'
import type {
  CookBy,
  InventoryItem,
  LeftoverLog,
  MealFor,
  MealType,
  PlannedMeal,
  PreferenceProfile,
  Recipe,
} from '../types'

type Props = {
  weekStart: string
  plan: PlannedMeal[]
  inventory: InventoryItem[]
  preferences: PreferenceProfile
  recipes: Recipe[]
  favorites: string[]
  leftovers: LeftoverLog[]
  onShiftWeek: (delta: number) => void
  onSaveMeal: (meal: PlannedMeal) => void
  onClearMeal: (id: string) => void
  onToggleFavorite: (recipeId: string) => void
  onLogLeftover: (input: {
    name: string
    fromMealTitle?: string
    fromDay?: string
    quantity?: string
    notes?: string
    suggestedFor?: MealType | 'either'
  }) => void
  onRemoveLeftover: (id: string) => void
}

export function PlanView({
  weekStart,
  plan,
  inventory,
  preferences,
  recipes,
  favorites,
  leftovers,
  onShiftWeek,
  onSaveMeal,
  onClearMeal,
  onToggleFavorite,
  onLogLeftover,
  onRemoveLeftover,
}: Props) {
  const days = weekDays(weekStart)
  const options = useMemo(
    () => listMealOptions(inventory, preferences, recipes, favorites),
    [inventory, preferences, recipes, favorites],
  )
  const favoriteOptions = options.filter(
    (o) => favorites.includes(o.id) || favorites.includes(o.key),
  )
  const nameById = useMemo(() => new Map(inventory.map((i) => [i.id, i.name])), [inventory])
  const gaps = shoppingGaps(plan)

  const [filter, setFilter] = useState<'all' | 'favorites' | 'leftovers'>('all')
  const [expanded, setExpanded] = useState<string | null>(null)
  const [assigning, setAssigning] = useState<RankedMealOption | null>(null)
  const [assignDay, setAssignDay] = useState(days[0] ?? '')
  const [assignType, setAssignType] = useState<MealType>('dinner')
  const [assignFor, setAssignFor] = useState<MealFor>('both')
  const [assignCook, setAssignCook] = useState<CookBy>('either')
  const [editing, setEditing] = useState<PlannedMeal | null>(null)
  const [showLeftoverForm, setShowLeftoverForm] = useState(false)
  const [loName, setLoName] = useState('')
  const [loFrom, setLoFrom] = useState('')
  const [loFor, setLoFor] = useState<MealType | 'either'>('either')

  const visibleOptions = useMemo(() => {
    if (filter === 'favorites') return favoriteOptions
    if (filter === 'leftovers') return options.filter((o) => o.fromLeftover || o.source === 'leftover')
    return options
  }, [filter, options, favoriteOptions])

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

  function openAssign(option: RankedMealOption) {
    setAssigning(option)
    setAssignDay(days[0] ?? weekStart)
    setAssignType(option.mealType ?? 'dinner')
    setAssignFor(option.forWhom ?? (option.mealType === 'lunch' ? 'drew' : 'both'))
    setAssignCook('either')
  }

  function confirmAssign(e: React.FormEvent) {
    e.preventDefault()
    if (!assigning || !assignDay) return
    onSaveMeal(
      assignOptionToDay(assigning, assignDay, inventory, {
        mealType: assignType,
        forWhom: assignType === 'dinner' ? 'both' : assignFor,
        cookedBy: assignCook,
      }),
    )
    setAssigning(null)
  }

  function saveEdit(e: React.FormEvent) {
    e.preventDefault()
    if (!editing) return
    onSaveMeal(editing)
    setEditing(null)
  }

  function submitLeftover(e: React.FormEvent) {
    e.preventDefault()
    if (!loName.trim()) return
    onLogLeftover({
      name: loName.trim(),
      fromMealTitle: loFrom.trim() || undefined,
      suggestedFor: loFor,
    })
    setLoName('')
    setLoFrom('')
    setShowLeftoverForm(false)
  }

  return (
    <section className="panel plan-panel">
      <div className="section-head">
        <div>
          <h2>Cook from what you have</h2>
          <p>
            Browse options, check missing ingredients and steps, then assign a day — or mark TBD /
            dine out. Star favorites. Log leftovers when dinner’s done.
          </p>
        </div>
      </div>

      <div className="plan-layout">
        <div className="options-col">
          <div className="col-label">
            <h3>Meal options</h3>
            <span className="stat-line">{options.length} from your kitchen</span>
          </div>

          <div className="toolbar">
            <button
              type="button"
              className={`filter-chip ${filter === 'all' ? 'active' : ''}`}
              onClick={() => setFilter('all')}
            >
              All
            </button>
            <button
              type="button"
              className={`filter-chip ${filter === 'favorites' ? 'active' : ''}`}
              onClick={() => setFilter('favorites')}
            >
              Favorites ({favoriteOptions.length})
            </button>
            <button
              type="button"
              className={`filter-chip ${filter === 'leftovers' ? 'active' : ''}`}
              onClick={() => setFilter('leftovers')}
            >
              Leftovers
            </button>
          </div>

          {favoriteOptions.length > 0 && filter === 'all' && (
            <div className="favorites-strip">
              <div className="col-label" style={{ marginBottom: '0.35rem' }}>
                <h3 style={{ fontSize: '1.05rem' }}>Favorites</h3>
              </div>
              <div className="tag-row">
                {favoriteOptions.map((f) => (
                  <button key={f.id} type="button" className="soft-tag cook-tag" onClick={() => openAssign(f)}>
                    ★ {f.title}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="options-list">
            {visibleOptions.map((opt) => {
              const isFav = favorites.includes(opt.id) || favorites.includes(opt.key)
              const isOpen = expanded === opt.id
              return (
                <article key={opt.id} className="option-card">
                  <div className="option-top">
                    <h4>{opt.title}</h4>
                    <button
                      type="button"
                      className={`star-btn ${isFav ? 'on' : ''}`}
                      aria-label={isFav ? 'Unfavorite' : 'Favorite'}
                      onClick={() => onToggleFavorite(opt.id)}
                    >
                      {isFav ? '★' : '☆'}
                    </button>
                  </div>
                  <div className="tag-row">
                    <span className="soft-tag">~{opt.minutes} min</span>
                    {opt.heat === 'optional-side' && <span className="soft-tag">mild + side heat</span>}
                    {opt.mealType === 'lunch' && <span className="soft-tag">lunch</span>}
                    {opt.fromLeftover && <span className="soft-tag cook-tag">leftover</span>}
                  </div>
                  <p className="meal-notes">{opt.notes}</p>

                  {opt.missingRequired.length > 0 ? (
                    <p className="missing-line">
                      Need: <strong>{opt.missingRequired.join(', ')}</strong>
                    </p>
                  ) : (
                    <p className="have-line">You have the essentials</p>
                  )}
                  {opt.missingOptional.length > 0 && (
                    <p className="stat-line">Optional: {opt.missingOptional.join(', ')}</p>
                  )}

                  <div className="tag-row">
                    {opt.ingredients
                      .filter((i) => i.inventoryId && nameById.has(i.inventoryId))
                      .map((i) => (
                        <span key={i.inventoryId} className="tag">
                          {nameById.get(i.inventoryId!)}
                        </span>
                      ))}
                  </div>

                  <button
                    type="button"
                    className="btn btn-ghost"
                    onClick={() => setExpanded(isOpen ? null : opt.id)}
                  >
                    {isOpen ? 'Hide steps' : 'Steps & time'}
                  </button>
                  {isOpen && (
                    <ol className="steps-list">
                      {opt.steps.map((s, idx) => (
                        <li key={idx}>{s}</li>
                      ))}
                    </ol>
                  )}

                  <button type="button" className="btn btn-primary" onClick={() => openAssign(opt)}>
                    Assign to a day
                  </button>
                </article>
              )
            })}
            {visibleOptions.length === 0 && (
              <p className="empty-day">Nothing in this filter — try All, or ask Yaobert to add a recipe.</p>
            )}
          </div>

          <div className="leftover-panel">
            <div className="col-label">
              <h3>Leftovers log</h3>
              <button type="button" className="btn" onClick={() => setShowLeftoverForm((v) => !v)}>
                {showLeftoverForm ? 'Cancel' : 'Log leftover'}
              </button>
            </div>
            {showLeftoverForm && (
              <form className="form-sheet nest-form" onSubmit={submitLeftover}>
                <label className="field">
                  What leftover?
                  <input
                    value={loName}
                    onChange={(e) => setLoName(e.target.value)}
                    placeholder="Pork belly + rice"
                    required
                  />
                </label>
                <label className="field">
                  From which meal? <span className="hint">(optional)</span>
                  <input
                    value={loFrom}
                    onChange={(e) => setLoFrom(e.target.value)}
                    placeholder="Crispy pork belly + broccoli"
                    list="planned-meal-titles"
                  />
                  <datalist id="planned-meal-titles">
                    {plan.filter((m) => m.slotKind === 'meal').map((m) => (
                      <option key={m.id} value={m.title} />
                    ))}
                  </datalist>
                </label>
                <label className="field">
                  Best for
                  <select value={loFor} onChange={(e) => setLoFor(e.target.value as MealType | 'either')}>
                    <option value="either">Lunch or dinner</option>
                    <option value="lunch">Lunch</option>
                    <option value="dinner">Dinner</option>
                  </select>
                </label>
                <button type="submit" className="btn btn-primary">
                  Save leftover
                </button>
              </form>
            )}
            <ul className="leftover-list">
              {leftovers.map((l) => (
                <li key={l.id}>
                  <strong>{l.name}</strong>
                  <span className="stat-line">
                    {l.fromMealTitle ? ` from ${l.fromMealTitle}` : ''}
                    {l.suggestedFor && l.suggestedFor !== 'either' ? ` · best as ${l.suggestedFor}` : ''}
                  </span>
                  <button type="button" className="btn btn-ghost" onClick={() => onRemoveLeftover(l.id)}>
                    Clear
                  </button>
                </li>
              ))}
              {leftovers.length === 0 && <li className="stat-line">No leftovers logged yet.</li>}
            </ul>
          </div>
        </div>

        <div className="week-col">
          <div className="toolbar week-toolbar">
            <button type="button" className="btn" onClick={() => onShiftWeek(-1)}>
              ←
            </button>
            <span className="week-title">This week</span>
            <button type="button" className="btn" onClick={() => onShiftWeek(1)}>
              →
            </button>
          </div>

          <div className="week-grid">
            {days.map((day) => {
              const label = formatDayLabel(day)
              const meals = byDay.get(day) ?? []
              return (
                <article key={day} className="day-block">
                  <div className="day-label">
                    <strong>{label.weekday}</strong>
                    <span>{label.date}</span>
                  </div>
                  {meals.length === 0 && <p className="empty-day">Open</p>}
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
                        {meal.slotKind === 'meal' && meal.needsShopping.filter((n) => !/\(optional\)/i.test(n)).length > 0 && (
                          <p className="missing-line">
                            Need: {meal.needsShopping.filter((n) => !/\(optional\)/i.test(n)).join(', ')}
                          </p>
                        )}
                        {meal.steps && meal.steps.length > 0 && (
                          <details>
                            <summary>Steps</summary>
                            <ol className="steps-list">
                              {meal.steps.map((s, i) => (
                                <li key={i}>{s}</li>
                              ))}
                            </ol>
                          </details>
                        )}
                        <div className="form-actions">
                          <button type="button" className="btn" onClick={() => setEditing(meal)}>
                            Edit
                          </button>
                          <button type="button" className="btn btn-ghost" onClick={() => onClearMeal(meal.id)}>
                            Clear
                          </button>
                        </div>
                      </div>
                    ),
                  )}
                  <div className="form-actions day-quick">
                    <button
                      type="button"
                      className="btn btn-ghost"
                      onClick={() => onSaveMeal(makeTbdSlot(day, 'dinner'))}
                    >
                      TBD
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost"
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
                {plan.filter((m) => m.slotKind === 'meal').length === 0
                  ? 'Assign meals to see anything you’re short on.'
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
        </div>
      </div>

      {assigning && (
        <div className="assign-layer">
          <button type="button" className="yaobert-scrim" aria-label="Cancel" onClick={() => setAssigning(null)} />
          <form className="assign-sheet form-sheet" onSubmit={confirmAssign}>
            <h3>Put on the week</h3>
            <p className="meal-notes">{assigning.title} · ~{assigning.minutes} min</p>
            {assigning.missingRequired.length > 0 && (
              <p className="missing-line">Still need: {assigning.missingRequired.join(', ')}</p>
            )}
            <div className="form-grid">
              <label className="field">
                Day
                <select value={assignDay} onChange={(e) => setAssignDay(e.target.value)} required>
                  {days.map((d) => {
                    const label = formatDayLabel(d)
                    return (
                      <option key={d} value={d}>
                        {label.weekday} {label.date}
                      </option>
                    )
                  })}
                </select>
              </label>
              <label className="field">
                Dinner or lunch
                <select
                  value={assignType}
                  onChange={(e) => {
                    const mealType = e.target.value as MealType
                    setAssignType(mealType)
                    if (mealType === 'lunch' && assignFor === 'both') setAssignFor('drew')
                    if (mealType === 'dinner') setAssignFor('both')
                  }}
                >
                  <option value="dinner">Dinner</option>
                  <option value="lunch">Lunch</option>
                </select>
              </label>
              {assignType === 'lunch' && (
                <label className="field">
                  Whose lunch
                  <select value={assignFor} onChange={(e) => setAssignFor(e.target.value as MealFor)}>
                    <option value="drew">Drew</option>
                    <option value="annie">Annie</option>
                    <option value="both">Both</option>
                  </select>
                </label>
              )}
              <label className="field">
                Who’s cooking
                <select value={assignCook} onChange={(e) => setAssignCook(e.target.value as CookBy)}>
                  <option value="either">Either</option>
                  <option value="annie">Annie</option>
                  <option value="drew">Drew</option>
                  <option value="both">Both / together</option>
                </select>
              </label>
            </div>
            <div className="form-actions">
              <button type="submit" className="btn btn-primary">
                Add to week
              </button>
              <button type="button" className="btn btn-ghost" onClick={() => setAssigning(null)}>
                Cancel
              </button>
            </div>
          </form>
        </div>
      )}
    </section>
  )
}
