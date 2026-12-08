import { useEffect, useMemo, useRef, useState } from 'react'
import { formatDayLabel, weekDays } from '../lib/dates'
import {
  assignManualDinnerConsuming,
  assignOptionConsuming,
  buildManualDinnerRecipe,
  inventoryAvailableForPlanning,
  listMealOptions,
  makeNeedToBuyItem,
  nextOptionsBatch,
  OPTIONS_BATCH,
  optionUsesAvailableInventory,
  reservationsByItemId,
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
  RecipeIngredient,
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
  onAddItem?: (
    item: Omit<InventoryItem, 'id' | 'addedAt'>,
  ) => InventoryItem | void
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
  onAddItem,
  onGoToCalendar,
  onOpenRecipe,
  pendingAssignId,
  onPendingAssignHandled,
}: Props) {
  const days = weekDays(weekStart)
  /** Ingredients already assigned to a day are reserved — options score as if they’re gone. */
  const freeInventory = useMemo(
    () => inventoryAvailableForPlanning(inventory, plan),
    [inventory, plan],
  )
  const pool = useMemo(
    () => listMealOptions(freeInventory, preferences, recipes, favorites),
    [freeInventory, preferences, recipes, favorites],
  )
  const stretchPool = useMemo(
    () => listMealOptions(freeInventory, preferences, recipes, favorites, { includeStretch: true }),
    [freeInventory, preferences, recipes, favorites],
  )

  const [activeIds, setActiveIds] = useState<string[]>([])
  const [declinedIds, setDeclinedIds] = useState<string[]>([])
  const [refreshRound, setRefreshRound] = useState(0)
  const [refreshNote, setRefreshNote] = useState<string | null>(null)
  const seededRef = useRef(false)
  const freeInvKeyRef = useRef('')

  const declinedSet = useMemo(() => new Set(declinedIds), [declinedIds])
  const freeInvKey = useMemo(
    () =>
      freeInventory
        .map((i) => i.id)
        .sort()
        .join('|'),
    [freeInventory],
  )

  const optionById = useMemo(() => {
    const map = new Map<string, RankedMealOption>()
    for (const o of stretchPool) map.set(o.id, o)
    for (const o of pool) map.set(o.id, o)
    return map
  }, [pool, stretchPool])

  function pickFreshBatch(
    fromPool: RankedMealOption[],
    blocked: Set<string>,
    count: number,
  ): RankedMealOption[] {
    return fromPool
      .filter(
        (o) =>
          !blocked.has(o.id) &&
          !declinedSet.has(o.id) &&
          optionUsesAvailableInventory(o, freeInventory),
      )
      .slice(0, count)
  }

  // Initial batch
  useEffect(() => {
    if (seededRef.current) return
    if (pool.length === 0) return
    seededRef.current = true
    freeInvKeyRef.current = freeInvKey
    setActiveIds(pool.slice(0, OPTIONS_BATCH).map((o) => o.id))
  }, [pool, freeInvKey])

  // When kitchen composition changes (consume on assign / manual dinner), drop depleted
  // recipes and refill from remaining free inventory.
  useEffect(() => {
    if (!seededRef.current) return
    if (freeInvKeyRef.current === freeInvKey) return
    const prev = freeInvKeyRef.current
    freeInvKeyRef.current = freeInvKey
    if (!prev) return

    setActiveIds((ids) => {
      const kept = ids.filter((id) => {
        const opt = optionById.get(id)
        return !!opt && optionUsesAvailableInventory(opt, freeInventory)
      })
      const blocked = new Set([...kept, ...declinedIds])
      const fill = pickFreshBatch(pool, blocked, Math.max(0, OPTIONS_BATCH - kept.length))
      for (const o of fill) blocked.add(o.id)
      let next = [...kept, ...fill.map((o) => o.id)]
      if (next.length < OPTIONS_BATCH) {
        const stretchFill = pickFreshBatch(stretchPool, blocked, OPTIONS_BATCH - next.length)
        next = [...next, ...stretchFill.map((o) => o.id)]
      }
      return next
    })
    setRefreshNote('Updated meal options for what’s left in the kitchen.')
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [freeInvKey, freeInventory, pool, stretchPool, optionById, declinedIds])

  // If list emptied (all declined / depleted), reseed from new pool
  useEffect(() => {
    if (!seededRef.current) return
    if (activeIds.length > 0) return
    const next = pickFreshBatch(pool, new Set(), OPTIONS_BATCH)
    if (next.length) setActiveIds(next.map((o) => o.id))
  }, [pool, activeIds.length, declinedSet, freeInventory])

  const shownOptions = useMemo(
    () =>
      activeIds
        .map((id) => optionById.get(id))
        .filter(
          (o): o is RankedMealOption =>
            !!o && optionUsesAvailableInventory(o, freeInventory),
        ),
    [activeIds, optionById, freeInventory],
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
  const [justAssignedRecipeId, setJustAssignedRecipeId] = useState<string | null>(null)
  const [showLeftoverForm, setShowLeftoverForm] = useState(false)
  const [loName, setLoName] = useState('')
  const [loFrom, setLoFrom] = useState('')
  const [loFor, setLoFor] = useState<MealType | 'either'>('either')

  const [showManual, setShowManual] = useState(false)
  const [manualTitle, setManualTitle] = useState('')
  const [manualDay, setManualDay] = useState(days[0] ?? weekStart)
  const [manualType, setManualType] = useState<MealType>('dinner')
  const [manualFor, setManualFor] = useState<MealFor>('both')
  const [manualCook, setManualCook] = useState<CookBy>('either')
  const [manualPickIds, setManualPickIds] = useState<string[]>([])
  const [manualNeedIds, setManualNeedIds] = useState<string[]>([])
  const [manualExtra, setManualExtra] = useState('')
  const [manualNotes, setManualNotes] = useState('')
  const [manualKitchenQuery, setManualKitchenQuery] = useState('')
  const [kitchenOpen, setKitchenOpen] = useState(false)

  const onHandInventory = useMemo(
    () => inventory.filter((i) => i.location !== 'to-shop'),
    [inventory],
  )
  const needInventory = useMemo(
    () => inventory.filter((i) => i.location === 'to-shop'),
    [inventory],
  )

  /** Full on-hand kitchen — includes reserved/planned items (do not use freeInventory). */
  const manualKitchenItems = useMemo(() => {
    const reserved = reservationsByItemId(plan)
    const q = manualKitchenQuery.trim().toLowerCase()
    return [...onHandInventory]
      .filter((i) => {
        if (!q) return true
        const hay = `${i.name} ${i.notes ?? ''} ${i.quantity} ${i.location}`.toLowerCase()
        return hay.includes(q)
      })
      .sort((a, b) => {
        const urg =
          (a.urgency === 'use-soon' ? 0 : a.urgency === 'this-week' ? 1 : 2) -
          (b.urgency === 'use-soon' ? 0 : b.urgency === 'this-week' ? 1 : 2)
        if (urg !== 0) return urg
        return a.name.localeCompare(b.name)
      })
      .map((item) => ({
        item,
        reserved: reserved.get(item.id) ?? null,
      }))
  }, [onHandInventory, plan, manualKitchenQuery])

  const kitchenSearchMiss =
    manualKitchenQuery.trim().length > 0 &&
    manualKitchenItems.length === 0 &&
    !onHandInventory.some((i) => i.name.toLowerCase() === manualKitchenQuery.trim().toLowerCase())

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
    const { meal } = assignOptionConsuming(assigning, assignDay, inventory, {
      mealType: assignType,
      forWhom: assignType === 'dinner' ? 'both' : assignFor,
      cookedBy: assignCook,
    })
    // Keep leftover reheat cook pages available after the inventory row is consumed
    if (assigning.source === 'leftover' || assigning.fromLeftover || assigning.id.startsWith('leftover-')) {
      onAddRecipe?.(assigning)
    } else if (assigning.source === 'improv' || assigning.source === 'manual') {
      onAddRecipe?.(assigning)
    }
    onSaveMeal(meal)
    const label = formatDayLabel(assignDay)
    setJustAssigned(`${assigning.title} → ${label.weekday} ${label.date}`)
    setJustAssignedRecipeId(assigning.id)
    setAssigning(null)
  }

  function openManual() {
    setShowManual(true)
    setManualTitle('')
    setManualDay(days.includes(manualDay) ? manualDay : days[0] ?? weekStart)
    setManualType('dinner')
    setManualFor('both')
    setManualCook('either')
    setManualPickIds([])
    setManualNeedIds([])
    setManualExtra('')
    setManualNotes('')
    setManualKitchenQuery('')
    setKitchenOpen(false)
  }

  function toggleManualItem(id: string) {
    setManualPickIds((ids) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]))
  }

  function toggleManualNeed(id: string) {
    setManualNeedIds((ids) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]))
  }

  function appendNeedName(name: string) {
    const clean = name.trim()
    if (!clean) return
    setManualExtra((prev) => {
      const parts = prev
        .split(/,|\n/)
        .map((s) => s.trim())
        .filter(Boolean)
      if (parts.some((p) => p.toLowerCase() === clean.toLowerCase())) return prev
      return parts.length ? `${parts.join(', ')}, ${clean}` : clean
    })
  }

  function confirmManual(e: React.FormEvent) {
    e.preventDefault()
    if (!manualTitle.trim() || !manualDay) return

    const newNeedNames = manualExtra
      .split(/,|\n/)
      .map((s) => s.trim())
      .filter(Boolean)

    // Persist new need-to-buy rows in Kitchen (to-shop), then attach to the meal.
    const createdNeeds: RecipeIngredient[] = []
    for (const name of newNeedNames) {
      const existing =
        needInventory.find((i) => i.name.toLowerCase() === name.toLowerCase()) ||
        onHandInventory.find((i) => i.name.toLowerCase() === name.toLowerCase())
      if (existing) {
        if (existing.location === 'to-shop') {
          createdNeeds.push({
            name: existing.name,
            amount: existing.quantity,
            inventoryId: existing.id,
          })
        } else if (!manualPickIds.includes(existing.id)) {
          // Already on hand — treat as a kitchen pick instead of a shop need.
          createdNeeds.push({
            name: existing.name,
            amount: existing.quantity,
            inventoryId: existing.id,
          })
        }
        continue
      }
      const created = onAddItem?.(makeNeedToBuyItem(name))
      createdNeeds.push(
        created
          ? { name: created.name, amount: created.quantity, inventoryId: created.id }
          : { name },
      )
    }

    const fromKitchen: RecipeIngredient[] = manualPickIds
      .map((id) => inventory.find((i) => i.id === id))
      .filter((i): i is InventoryItem => !!i)
      .map((i) => ({
        name: i.name,
        amount: i.quantity,
        inventoryId: i.id,
      }))
    const fromNeedList: RecipeIngredient[] = manualNeedIds
      .map((id) => inventory.find((i) => i.id === id))
      .filter((i): i is InventoryItem => !!i)
      .map((i) => ({
        name: i.name,
        amount: i.quantity,
        inventoryId: i.id,
      }))

    const allIngredients = [...fromKitchen, ...fromNeedList, ...createdNeeds]
    const recipe = buildManualDinnerRecipe({
      title: manualTitle.trim(),
      ingredients: allIngredients,
      notes: manualNotes.trim() || undefined,
      mealType: manualType,
    })
    onAddRecipe?.(recipe)
    const { meal } = assignManualDinnerConsuming(
      {
        title: manualTitle.trim(),
        day: manualDay,
        ingredients: allIngredients,
        mealType: manualType,
        forWhom: manualType === 'dinner' ? 'both' : manualFor,
        cookedBy: manualCook,
        notes: manualNotes.trim() || undefined,
        recipe,
      },
      inventory,
    )
    onSaveMeal(meal)
    const label = formatDayLabel(manualDay)
    setJustAssigned(`${meal.title} → ${label.weekday} ${label.date}`)
    setJustAssignedRecipeId(recipe.id)
    setShowManual(false)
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

  function refreshOptions() {
    // Replace the list from remaining free inventory (don’t keep depleted recipes)
    const nextRound = refreshRound + 1
    const blocked = new Set<string>(declinedIds)
    let added = pickFreshBatch(pool, blocked, OPTIONS_BATCH)
    for (const a of added) blocked.add(a.id)
    if (added.length < OPTIONS_BATCH) {
      const stretchExtras = pickFreshBatch(stretchPool, blocked, OPTIONS_BATCH - added.length)
      added = [...added, ...stretchExtras]
      for (const a of stretchExtras) blocked.add(a.id)
    }
    if (added.length < OPTIONS_BATCH) {
      const more = nextOptionsBatch(
        [],
        freeInventory,
        [...blocked],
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
      setRefreshNote('No ideas from what’s left — decline fewer, add groceries, or ask Yaobert.')
      setActiveIds([])
      return
    }

    setRefreshRound(nextRound)
    setActiveIds(added.map((a) => a.id))
    setFilter('all')
    setRefreshNote(`Refreshed ${added.length}`)
    seededRef.current = true
  }

  const remainingInPool = pool.filter((o) => !activeIds.includes(o.id) && !declinedSet.has(o.id)).length

  return (
    <section className="panel plan-panel">
      <div className="section-head">
        <h2>Plan</h2>
      </div>

      {justAssigned && (
        <div className="assign-toast">
          <span>Added: {justAssigned}</span>
          {justAssignedRecipeId && onOpenRecipe && (
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => {
                onOpenRecipe(justAssignedRecipeId)
                setJustAssigned(null)
                setJustAssignedRecipeId(null)
              }}
            >
              Cook
            </button>
          )}
          {onGoToCalendar && (
            <button type="button" className="btn btn-secondary" onClick={onGoToCalendar}>
              Open Calendar
            </button>
          )}
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => {
              setJustAssigned(null)
              setJustAssignedRecipeId(null)
            }}
          >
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
              {shownOptions.length}
              {remainingInPool > 0 ? ` · ${remainingInPool} more` : ''}
              {declinedIds.length > 0 ? ` · ${declinedIds.length} declined` : ''}
            </span>
          </div>
          <button
            type="button"
            className="btn refresh-btn"
            onClick={refreshOptions}
            title="Refresh meal options from what’s left in the kitchen"
          >
            Refresh
          </button>
        </div>

        <div className="plan-actions-row">
          <button type="button" className="btn btn-primary" onClick={openManual}>
            Manual dinner
          </button>
        </div>

        <div className="toolbar filter-toolbar" aria-label="Filter meal options">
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
                  ♥ {f.title}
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
                      className={`heart-btn ${isFav ? 'on' : ''}`}
                      aria-label={isFav ? 'Remove favorite' : 'Favorite'}
                      onClick={() => onToggleFavorite(opt.id)}
                    >
                      <span aria-hidden="true">{isFav ? '♥' : '♡'}</span>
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

                <div className="option-actions">
                  <button type="button" className="btn btn-primary" onClick={() => openAssign(opt)}>
                    Assign
                  </button>
                  <a
                    className="btn"
                    href={recipeHref(opt.id)}
                    onClick={(e) => {
                      if (onOpenRecipe) {
                        e.preventDefault()
                        onOpenRecipe(opt.id)
                      }
                    }}
                  >
                    Cook
                  </a>
                </div>
              </article>
            )
          })}
          {visibleOptions.length === 0 && (
            <p className="empty-day">
              {filter === 'all' ? 'No options — Refresh.' : 'Nothing here.'}
            </p>
          )}
        </div>

        <div className="refresh-footer">
          <button type="button" className="btn btn-primary refresh-btn" onClick={refreshOptions}>
            Refresh
          </button>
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
                From meal
                <input
                  value={loFrom}
                  onChange={(e) => setLoFrom(e.target.value)}
                  placeholder="Optional"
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
            {leftovers.length === 0 && <li className="stat-line">None</li>}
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
            <h3>Assign</h3>
            <p className="meal-notes">
              {assigning.title}
              {assigning.minutes ? ` · ~${assigning.minutes} min` : ''}
            </p>
            {assigning.missingRequired.length > 0 && (
              <p className="missing-line">Need: {assigning.missingRequired.join(', ')}</p>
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

      {showManual && (
        <div className="assign-layer">
          <button
            type="button"
            className="yaobert-scrim"
            aria-label="Cancel"
            onClick={() => setShowManual(false)}
          />
          <form className="assign-sheet form-sheet manual-sheet" onSubmit={confirmManual}>
            <h3>Manual dinner</h3>
            <div className="form-grid">
              <label className="field" style={{ gridColumn: '1 / -1' }}>
                Dinner
                <input
                  value={manualTitle}
                  onChange={(e) => setManualTitle(e.target.value)}
                  placeholder="Pork belly, mash, broccoli"
                  required
                  autoFocus
                />
              </label>
              <label className="field">
                Day
                <select value={manualDay} onChange={(e) => setManualDay(e.target.value)} required>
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
                  value={manualType}
                  onChange={(e) => {
                    const mealType = e.target.value as MealType
                    setManualType(mealType)
                    if (mealType === 'lunch' && manualFor === 'both') setManualFor('drew')
                    if (mealType === 'dinner') setManualFor('both')
                  }}
                >
                  <option value="dinner">Dinner</option>
                  <option value="lunch">Lunch</option>
                </select>
              </label>
              {manualType === 'lunch' && (
                <label className="field">
                  Whose lunch
                  <select
                    value={manualFor}
                    onChange={(e) => setManualFor(e.target.value as MealFor)}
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
                  value={manualCook}
                  onChange={(e) => setManualCook(e.target.value as CookBy)}
                >
                  <option value="either">Either</option>
                  <option value="annie">Annie</option>
                  <option value="drew">Drew</option>
                  <option value="both">Both / together</option>
                </select>
              </label>
              <div className="field manual-kitchen-field" style={{ gridColumn: '1 / -1' }}>
                <button
                  type="button"
                  className="manual-collapse-toggle"
                  aria-expanded={kitchenOpen}
                  onClick={() => setKitchenOpen((v) => !v)}
                >
                  <span>
                    From the kitchen
                    {manualPickIds.length > 0 ? ` · ${manualPickIds.length}` : ''}
                  </span>
                  <span className="manual-collapse-chevron">{kitchenOpen ? 'Hide' : 'Show'}</span>
                </button>
                {!kitchenOpen && manualPickIds.length > 0 && (
                  <div className="manual-picked-compact">
                    {manualPickIds.map((id) => {
                      const item = onHandInventory.find((i) => i.id === id)
                      if (!item) return null
                      return (
                        <button
                          key={id}
                          type="button"
                          className="manual-ing-chip on compact"
                          onClick={() => toggleManualItem(id)}
                        >
                          {item.name} ×
                        </button>
                      )
                    })}
                  </div>
                )}
                {kitchenOpen && (
                  <>
                    <input
                      type="search"
                      className="manual-kitchen-search"
                      value={manualKitchenQuery}
                      onChange={(e) => setManualKitchenQuery(e.target.value)}
                      placeholder="Search…"
                      autoComplete="off"
                    />
                    <div className="manual-ing-list">
                      {manualKitchenItems.map(({ item, reserved }) => {
                        const checked = manualPickIds.includes(item.id)
                        return (
                          <label
                            key={item.id}
                            className={`manual-ing-chip${checked ? ' on' : ''}${reserved ? ' reserved' : ''}`}
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleManualItem(item.id)}
                            />
                            <span>
                              {item.name}
                              {item.isLeftover ? ' · leftover' : ''}
                              {reserved ? ` · ${formatDayLabel(reserved.day).weekday}` : ''}
                              <em>{item.quantity}</em>
                            </span>
                          </label>
                        )
                      })}
                      {onHandInventory.length === 0 && (
                        <p className="stat-line">Kitchen empty</p>
                      )}
                      {onHandInventory.length > 0 && manualKitchenItems.length === 0 && (
                        <p className="stat-line">No match</p>
                      )}
                    </div>
                    {kitchenSearchMiss && (
                      <button
                        type="button"
                        className="btn btn-secondary manual-need-quick"
                        onClick={() => {
                          appendNeedName(manualKitchenQuery.trim())
                          setManualKitchenQuery('')
                        }}
                      >
                        Need {manualKitchenQuery.trim()}
                      </button>
                    )}
                  </>
                )}
              </div>
              <div className="field" style={{ gridColumn: '1 / -1' }}>
                <div className="manual-kitchen-head">
                  <span>Need</span>
                </div>
                {needInventory.length > 0 && (
                  <div className="manual-ing-list manual-need-list">
                    {needInventory.map((item) => {
                      const checked = manualNeedIds.includes(item.id)
                      return (
                        <label
                          key={item.id}
                          className={`manual-ing-chip need-chip${checked ? ' on' : ''}`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleManualNeed(item.id)}
                          />
                          <span>
                            {item.name}
                            <em>{item.quantity}</em>
                          </span>
                        </label>
                      )
                    })}
                  </div>
                )}
                <label className="field" style={{ marginTop: '0.45rem' }}>
                  Add needs
                  <input
                    value={manualExtra}
                    onChange={(e) => setManualExtra(e.target.value)}
                    placeholder="broccoli, soy sauce"
                  />
                </label>
              </div>
              <label className="field" style={{ gridColumn: '1 / -1' }}>
                Notes
                <input
                  value={manualNotes}
                  onChange={(e) => setManualNotes(e.target.value)}
                  placeholder="Optional"
                />
              </label>
            </div>
            <div className="form-actions">
              <button type="submit" className="btn btn-primary">
                Add to calendar
              </button>
              <button type="button" className="btn btn-ghost" onClick={() => setShowManual(false)}>
                Cancel
              </button>
            </div>
          </form>
        </div>
      )}
    </section>
  )
}
