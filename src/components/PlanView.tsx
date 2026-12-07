import { useEffect, useMemo, useRef, useState } from 'react'
import { formatDayLabel, weekDays } from '../lib/dates'
import {
  assignOptionToDay,
  listMealOptions,
  nextOptionsBatch,
  OPTIONS_BATCH,
  type RankedMealOption,
} from '../lib/meals'
import { recipeHref } from '../lib/recipeFormat'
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
  onSaveMeal: (meal: PlannedMeal) => void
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
  onAddRecipe?: (recipe: Recipe) => void
  onGoToCalendar?: () => void
  onOpenRecipe?: (id: string) => void
  pendingAssignId?: string | null
  onPendingAssignHandled?: () => void
}

export function PlanView({
  weekStart,
  plan,
  inventory,
  preferences,
  recipes,
  favorites,
  leftovers,
  onSaveMeal,
  onToggleFavorite,
  onLogLeftover,
  onRemoveLeftover,
  onAddRecipe,
  onGoToCalendar,
  onOpenRecipe,
  pendingAssignId,
  onPendingAssignHandled,
}: Props) {
  const days = weekDays(weekStart)
  const pool = useMemo(
    () => listMealOptions(inventory, preferences, recipes, favorites),
    [inventory, preferences, recipes, favorites],
  )
  const stretchPool = useMemo(
    () => listMealOptions(inventory, preferences, recipes, favorites, { includeStretch: true }),
    [inventory, preferences, recipes, favorites],
  )

  const [activeIds, setActiveIds] = useState<string[]>([])
  const [declinedIds, setDeclinedIds] = useState<string[]>([])
  const [refreshRound, setRefreshRound] = useState(0)
  const [refreshNote, setRefreshNote] = useState<string | null>(null)
  const seededRef = useRef(false)

  const declinedSet = useMemo(() => new Set(declinedIds), [declinedIds])

  // Initial batch — append-only after that (Refresh / Decline)
  useEffect(() => {
    if (seededRef.current) return
    if (pool.length === 0) return
    seededRef.current = true
    setActiveIds(pool.slice(0, OPTIONS_BATCH).map((o) => o.id))
  }, [pool])

  // If inventory grows and we have empty list (all declined), allow reseed from new pool items
  useEffect(() => {
    if (!seededRef.current) return
    if (activeIds.length > 0) return
    const next = pool.filter((o) => !declinedSet.has(o.id)).slice(0, OPTIONS_BATCH)
    if (next.length) setActiveIds(next.map((o) => o.id))
  }, [pool, activeIds.length, declinedSet])

  const optionById = useMemo(() => {
    const map = new Map<string, RankedMealOption>()
    for (const o of stretchPool) map.set(o.id, o)
    for (const o of pool) map.set(o.id, o)
    return map
  }, [pool, stretchPool])

  const shownOptions = useMemo(
    () => activeIds.map((id) => optionById.get(id)).filter((o): o is RankedMealOption => !!o),
    [activeIds, optionById],
  )

  const favoriteOptions = shownOptions.filter(
    (o) => favorites.includes(o.id) || favorites.includes(o.key),
  )
  const nameById = useMemo(() => new Map(inventory.map((i) => [i.id, i.name])), [inventory])

  const [filter, setFilter] = useState<'all' | 'favorites' | 'leftovers'>('all')
  const [assigning, setAssigning] = useState<RankedMealOption | null>(null)
  const [assignDay, setAssignDay] = useState(days[0] ?? '')
  const [assignType, setAssignType] = useState<MealType>('dinner')
  const [assignFor, setAssignFor] = useState<MealFor>('both')
  const [assignCook, setAssignCook] = useState<CookBy>('either')
  const [justAssigned, setJustAssigned] = useState<string | null>(null)
  const [showLeftoverForm, setShowLeftoverForm] = useState(false)
  const [loName, setLoName] = useState('')
  const [loFrom, setLoFrom] = useState('')
  const [loFor, setLoFor] = useState<MealType | 'either'>('either')

  const visibleOptions = useMemo(() => {
    if (filter === 'favorites') return favoriteOptions
    if (filter === 'leftovers') return shownOptions.filter((o) => o.fromLeftover || o.source === 'leftover')
    return shownOptions
  }, [filter, shownOptions, favoriteOptions])

  function openAssign(option: RankedMealOption) {
    setAssigning(option)
    setAssignDay(days[0] ?? weekStart)
    setAssignType(option.mealType ?? 'dinner')
    setAssignFor(option.forWhom ?? (option.mealType === 'lunch' ? 'drew' : 'both'))
    setAssignCook('either')
  }

  useEffect(() => {
    if (!pendingAssignId) return
    const opt =
      shownOptions.find((o) => o.id === pendingAssignId || o.key === pendingAssignId) ||
      pool.find((o) => o.id === pendingAssignId || o.key === pendingAssignId)
    if (opt) {
      if (!activeIds.includes(opt.id) && !declinedSet.has(opt.id)) {
        setActiveIds((ids) => [...ids, opt.id])
      }
      openAssign(opt)
    }
    onPendingAssignHandled?.()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingAssignId, pool, shownOptions])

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
    const label = formatDayLabel(assignDay)
    setJustAssigned(`${assigning.title} → ${label.weekday} ${label.date}`)
    setAssigning(null)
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

  function declineOption(id: string) {
    setDeclinedIds((d) => (d.includes(id) ? d : [...d, id]))
    setActiveIds((ids) => ids.filter((x) => x !== id))
    setRefreshNote(null)
  }

  function refreshMore() {
    const nextRound = refreshRound + 1
    // Prefer unused strict pool, then stretch (more recipes that need a grocery or two), then improv
    const { added: fromStrict, improvised: noneYet } = nextOptionsBatch(
      pool,
      inventory,
      activeIds,
      declinedSet,
      nextRound,
      OPTIONS_BATCH,
    )
    void noneYet
    let added = fromStrict
    if (added.length < OPTIONS_BATCH) {
      const need = OPTIONS_BATCH - added.length
      const blocked = new Set([...activeIds, ...declinedIds, ...added.map((a) => a.id)])
      const stretchExtras = stretchPool.filter((o) => !blocked.has(o.id)).slice(0, need)
      added = [...added, ...stretchExtras]
    }
    if (added.length < OPTIONS_BATCH) {
      const more = nextOptionsBatch(
        [],
        inventory,
        [...activeIds, ...added.map((a) => a.id)],
        declinedSet,
        nextRound,
        OPTIONS_BATCH - added.length,
      )
      added = [...added, ...more.added]
      for (const recipe of more.improvised) onAddRecipe?.(recipe)
    } else {
      for (const recipe of added.filter((a) => a.source === 'improv')) onAddRecipe?.(recipe)
    }

    if (added.length === 0) {
      setRefreshNote('No more new ideas right now — decline a few, add groceries, or ask Yaobert for a recipe.')
      return
    }

    setRefreshRound(nextRound)
    setActiveIds((ids) => [...ids, ...added.map((a) => a.id)])
    setFilter('all')
    setRefreshNote(`Added ${added.length} more option${added.length === 1 ? '' : 's'} — scroll to see them.`)
  }

  const remainingInPool = pool.filter((o) => !activeIds.includes(o.id) && !declinedSet.has(o.id)).length

  return (
    <section className="panel plan-panel">
      <div className="section-head">
        <div>
          <h2>Cook from what you have</h2>
          <p>
            Browse meal options, open the full recipe page to cook, then assign a day. Refresh adds
            more ideas; Decline removes one you don’t want. Your week lives on the Calendar tab.
          </p>
        </div>
      </div>

      {justAssigned && (
        <div className="assign-toast">
          <span>Added: {justAssigned}</span>
          {onGoToCalendar && (
            <button type="button" className="btn btn-primary" onClick={onGoToCalendar}>
              Open Calendar
            </button>
          )}
          <button type="button" className="btn btn-ghost" onClick={() => setJustAssigned(null)}>
            Dismiss
          </button>
        </div>
      )}

      {refreshNote && (
        <div className="assign-toast refresh-toast">
          <span>{refreshNote}</span>
          <button type="button" className="btn btn-ghost" onClick={() => setRefreshNote(null)}>
            Dismiss
          </button>
        </div>
      )}

      <div className="options-col plan-options-solo">
        <div className="col-label options-head">
          <div>
            <h3>Meal options</h3>
            <span className="stat-line">
              Showing {shownOptions.length}
              {remainingInPool > 0 ? ` · ${remainingInPool} more in kitchen` : ''}
              {declinedIds.length > 0 ? ` · ${declinedIds.length} declined` : ''}
            </span>
          </div>
          <button
            type="button"
            className="btn btn-primary refresh-btn"
            onClick={refreshMore}
            title="Add more meal options without clearing the list"
          >
            Refresh · add more
          </button>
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
                <button
                  key={f.id}
                  type="button"
                  className="soft-tag cook-tag"
                  onClick={() => openAssign(f)}
                >
                  ★ {f.title}
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="options-list">
          {visibleOptions.map((opt) => {
            const isFav = favorites.includes(opt.id) || favorites.includes(opt.key)
            return (
              <article key={opt.id} className="option-card">
                <div className="option-top">
                  <h4>{opt.title}</h4>
                  <div className="option-top-actions">
                    <button
                      type="button"
                      className={`star-btn ${isFav ? 'on' : ''}`}
                      aria-label={isFav ? 'Unfavorite' : 'Favorite'}
                      onClick={() => onToggleFavorite(opt.id)}
                    >
                      {isFav ? '★' : '☆'}
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost decline-btn"
                      onClick={() => declineOption(opt.id)}
                      title="Remove this option from the list"
                    >
                      Decline
                    </button>
                  </div>
                </div>
                <div className="tag-row">
                  <span className="soft-tag">~{opt.minutes} min</span>
                  <span className="soft-tag">{opt.steps?.length ?? 0} cook steps</span>
                  {opt.source === 'improv' && <span className="soft-tag">fresh combo</span>}
                  {opt.heat === 'optional-side' && (
                    <span className="soft-tag">mild + side heat</span>
                  )}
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

                <div className="form-actions">
                  <a
                    className="btn btn-primary"
                    href={recipeHref(opt.id)}
                    onClick={(e) => {
                      if (onOpenRecipe) {
                        e.preventDefault()
                        onOpenRecipe(opt.id)
                      }
                    }}
                  >
                    Open recipe
                  </a>
                  <a
                    className="btn"
                    href={recipeHref(opt.id)}
                    target="_blank"
                    rel="noreferrer"
                    title="Open cook page in a new tab"
                  >
                    New tab
                  </a>
                  <button type="button" className="btn btn-ghost" onClick={() => openAssign(opt)}>
                    Assign
                  </button>
                </div>
              </article>
            )
          })}
          {visibleOptions.length === 0 && (
            <p className="empty-day">
              {filter === 'all'
                ? 'No options on the list — hit Refresh · add more, or ask Yaobert for a recipe.'
                : 'Nothing in this filter — try All, or Refresh · add more.'}
            </p>
          )}
        </div>

        <div className="refresh-footer">
          <button type="button" className="btn btn-primary refresh-btn" onClick={refreshMore}>
            Refresh · add more
          </button>
          <p className="stat-line">Keeps your current list and appends a new batch of ideas.</p>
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
                  {plan
                    .filter((m) => m.slotKind === 'meal')
                    .map((m) => (
                      <option key={m.id} value={m.title} />
                    ))}
                </datalist>
              </label>
              <label className="field">
                Best for
                <select
                  value={loFor}
                  onChange={(e) => setLoFor(e.target.value as MealType | 'either')}
                >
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
                  {l.suggestedFor && l.suggestedFor !== 'either'
                    ? ` · best as ${l.suggestedFor}`
                    : ''}
                </span>
                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={() => onRemoveLeftover(l.id)}
                >
                  Clear
                </button>
              </li>
            ))}
            {leftovers.length === 0 && <li className="stat-line">No leftovers logged yet.</li>}
          </ul>
        </div>
      </div>

      {assigning && (
        <div className="assign-layer">
          <button
            type="button"
            className="yaobert-scrim"
            aria-label="Cancel"
            onClick={() => setAssigning(null)}
          />
          <form className="assign-sheet form-sheet" onSubmit={confirmAssign}>
            <h3>Put on the calendar</h3>
            <p className="meal-notes">
              {assigning.title} · ~{assigning.minutes} min
            </p>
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
                  <select
                    value={assignFor}
                    onChange={(e) => setAssignFor(e.target.value as MealFor)}
                  >
                    <option value="drew">Drew</option>
                    <option value="annie">Annie</option>
                    <option value="both">Both</option>
                  </select>
                </label>
              )}
              <label className="field">
                Who’s cooking
                <select
                  value={assignCook}
                  onChange={(e) => setAssignCook(e.target.value as CookBy)}
                >
                  <option value="either">Either</option>
                  <option value="annie">Annie</option>
                  <option value="drew">Drew</option>
                  <option value="both">Both / together</option>
                </select>
              </label>
            </div>
            <div className="form-actions">
              <button type="submit" className="btn btn-primary">
                Add to calendar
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
