import { useEffect, useMemo, useState } from 'react'
import { CalendarView } from './components/CalendarView'
import { HouseholdGate } from './components/HouseholdGate'
import { InventoryView } from './components/InventoryView'
import { PlanView } from './components/PlanView'
import { PreferencesView } from './components/PreferencesView'
import { RecipeView } from './components/RecipeView'
import { SyncConflictBanner } from './components/SyncConflictBanner'
import { YaobertChat } from './components/YaobertChat'
import { useHousehold } from './hooks/useHousehold'
import {
  allRecipes,
  enrichCookRecipe,
  isThinCookRecipe,
  recipeFromPlannedMeal,
} from './lib/meals'
import { normalizeRecipe, parseRecipeHash, recipeHref } from './lib/recipeFormat'
import type { PlannedMeal } from './types'

type Tab = 'inventory' | 'plan' | 'calendar' | 'prefs'

const TABS: { id: Tab; label: string }[] = [
  { id: 'inventory', label: 'Kitchen' },
  { id: 'plan', label: 'Plan' },
  { id: 'calendar', label: 'Calendar' },
  { id: 'prefs', label: 'Us' },
]

function TabIcon({ id }: { id: Tab }) {
  const common = {
    viewBox: '0 0 24 24',
    width: 22,
    height: 22,
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.85,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    'aria-hidden': true as const,
    className: 'nav-icon',
  }
  switch (id) {
    case 'inventory':
      return (
        <svg {...common}>
          <path d="M4 8h16v11a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8Z" />
          <path d="M8 8V6a4 4 0 0 1 8 0v2" />
        </svg>
      )
    case 'plan':
      return (
        <svg {...common}>
          <path d="M4 5h16v14H4z" />
          <path d="M8 9h8M8 13h5" />
        </svg>
      )
    case 'calendar':
      return (
        <svg {...common}>
          <rect x="3.5" y="5" width="17" height="15" rx="2" />
          <path d="M8 3.5v3M16 3.5v3M3.5 10h17" />
        </svg>
      )
    case 'prefs':
      // Couple / two people — Annie & Drew
      return (
        <svg {...common}>
          <circle cx="9" cy="7.5" r="2.6" />
          <circle cx="15.5" cy="7.5" r="2.6" />
          <path d="M3.8 19c.6-3.1 2.7-4.7 5.2-4.7 1.4 0 2.6.5 3.5 1.4" />
          <path d="M12.5 15.7c.9-.9 2.1-1.4 3.5-1.4 2.5 0 4.6 1.6 5.2 4.7" />
        </svg>
      )
  }
}

export default function App() {
  const [tab, setTab] = useState<Tab>('plan')
  const [yaobertOpen, setYaobertOpen] = useState(false)
  const [recipeId, setRecipeId] = useState<string | null>(() =>
    parseRecipeHash(window.location.hash),
  )
  const [pendingAssignId, setPendingAssignId] = useState<string | null>(null)
  const household = useHousehold()
  const { state } = household

  const library = useMemo(() => allRecipes(state.recipes), [state.recipes])

  const activeRecipe = useMemo(() => {
    if (!recipeId) return null
    const linkedMeal = state.weekPlan.find(
      (m) =>
        m.recipeId === recipeId ||
        m.ideaKey === recipeId ||
        m.id === recipeId ||
        `meal-${m.id}` === recipeId,
    )
    const fromLibrary = library.find((r) => r.id === recipeId || r.key === recipeId)
    if (fromLibrary) {
      return normalizeRecipe(enrichCookRecipe(fromLibrary, linkedMeal, state.inventory))
    }
    if (recipeId.startsWith('leftover-')) {
      const invId = recipeId.replace(/^leftover-/, '')
      const item = state.inventory.find((i) => i.id === invId)
      if (!item) return null
      return normalizeRecipe({
        id: recipeId,
        key: recipeId,
        title: `Reheat: ${item.name}`,
        notes: item.notes || '',
        intro: `Reheat ${item.name} until hot through.`,
        servings: item.quantity || '1–2',
        equipment: [
          { name: 'Microwave dish or skillet', purpose: 'Reheat' },
          { name: 'Lid', purpose: 'Trap steam' },
        ],
        ingredients: [{ name: item.name, amount: item.quantity || '1 portion', inventoryId: item.id }],
        steps: [
          { instruction: 'Pull from the fridge.', minutes: 1 },
          {
            instruction: 'Splash of water if dry. Reheat covered until steaming, stir once.',
            minutes: 4,
            doneness: 'Hot through (165°F if meat).',
          },
          { instruction: 'Plate. Heat on the side for Drew only if wanted.', minutes: 1 },
        ],
        serve: 'Hot plate or lunchbox.',
        variations: ['Crisp in a skillet.'],
        minutes: 8,
        priority: 70,
        heat: 'none' as const,
        style: 'easy' as const,
        source: 'leftover',
      })
    }
    if (linkedMeal && linkedMeal.slotKind === 'meal') {
      return normalizeRecipe(recipeFromPlannedMeal(linkedMeal, state.inventory))
    }
    return null
  }, [recipeId, library, state.inventory, state.weekPlan])

  // Persist rebuilt cook pages when Annie opens a thin/missing manual recipe
  useEffect(() => {
    if (!activeRecipe) return
    if (activeRecipe.source !== 'manual' && activeRecipe.source !== 'planned') return
    const existing = library.find((r) => r.id === activeRecipe.id || r.key === activeRecipe.key)
    if (existing && !isThinCookRecipe(existing) && existing.ingredients?.length) return
    household.addRecipe({ ...activeRecipe, source: 'manual' })
    // Only re-run when the opened cook page identity changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeRecipe?.id])

  useEffect(() => {
    const onHash = () => setRecipeId(parseRecipeHash(window.location.hash))
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])

  useEffect(() => {
    window.scrollTo(0, 0)
  }, [tab, recipeId])

  function openRecipe(id: string) {
    window.location.hash = recipeHref(id).slice(1)
  }

  function openCook(meal: PlannedMeal) {
    openRecipe(meal.recipeId || meal.ideaKey || `meal-${meal.id}`)
  }

  function closeRecipe() {
    history.pushState(null, '', window.location.pathname + window.location.search)
    setRecipeId(null)
  }

  if (!household.session) {
    return <HouseholdGate onChoosePerson={household.choosePerson} />
  }

  if (activeRecipe) {
    return (
      <div className="app-shell recipe-shell">
        <RecipeView
          recipe={activeRecipe}
          onBack={closeRecipe}
          isFavorite={
            state.favorites.includes(activeRecipe.id) ||
            state.favorites.includes(activeRecipe.key)
          }
          onFavorite={() => household.toggleFavorite(activeRecipe.id)}
          onAssign={() => {
            setPendingAssignId(activeRecipe.id)
            closeRecipe()
            setTab('plan')
          }}
        />
      </div>
    )
  }

  return (
    <div className={`app-shell person-${household.session.person}`}>
      <header className="brand-hero">
        <div className="brand-top">
          <div className="brand-mark">
            <h1>Yums</h1>
            <span className="brand-dot" aria-hidden />
          </div>
          <div className="person-picker compact header-person" role="group" aria-label="Who is using this phone">
            <button
              type="button"
              className={`person-chip annie ${household.session.person === 'annie' ? 'active' : ''}`}
              aria-pressed={household.session.person === 'annie'}
              onClick={() => household.setPerson('annie')}
            >
              Annie
            </button>
            <button
              type="button"
              className={`person-chip drew ${household.session.person === 'drew' ? 'active' : ''}`}
              aria-pressed={household.session.person === 'drew'}
              onClick={() => household.setPerson('drew')}
            >
              Drew
            </button>
          </div>
        </div>
        <div className="sync-status-slot" aria-live="polite">
          {(household.syncStatus === 'syncing' ||
            household.syncStatus === 'error' ||
            household.syncStatus === 'offline') && (
            <p className="sync-pill" title={household.syncError ?? undefined}>
              {household.syncStatus === 'syncing'
                ? 'Syncing…'
                : household.syncStatus === 'error'
                  ? 'Sync issue'
                  : 'Offline'}
            </p>
          )}
        </div>
      </header>

      <nav className="nav-tabs nav-tabs-top" aria-label="Main">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            className={tab === t.id ? 'active' : ''}
            onClick={() => setTab(t.id)}
          >
            {t.label}
          </button>
        ))}
      </nav>

      <main className="app-main">
        <SyncConflictBanner
          conflicts={household.conflicts}
          person={household.session.person}
          onDismiss={household.dismissConflicts}
          onTakeRemote={household.takeRemoteConflict}
        />
        {tab === 'inventory' && (
          <InventoryView
            items={state.inventory}
            plan={state.weekPlan}
            onAdd={household.addItem}
            onEdit={household.editItem}
            onRemove={household.removeItem}
          />
        )}

        {tab === 'plan' && (
          <PlanView
            weekStart={state.weekStart}
            plan={state.weekPlan}
            inventory={state.inventory}
            preferences={state.preferences}
            recipes={state.recipes}
            favorites={state.favorites}
            leftovers={state.leftovers}
            onSaveMeal={household.setMeal}
            onToggleFavorite={household.toggleFavorite}
            onLogLeftover={household.logLeftover}
            onRemoveLeftover={household.removeLeftover}
            onAddRecipe={household.addRecipe}
            onAddItem={household.addItem}
            onGoToCalendar={() => setTab('calendar')}
            onOpenRecipe={openRecipe}
            pendingAssignId={pendingAssignId}
            onPendingAssignHandled={() => setPendingAssignId(null)}
          />
        )}

        {tab === 'calendar' && (
          <CalendarView
            weekStart={state.weekStart}
            plan={state.weekPlan}
            inventory={state.inventory}
            onShiftWeek={household.shiftWeek}
            onGoToCurrentWeek={household.goToCurrentWeek}
            onSaveMeal={household.setMeal}
            onClearMeal={household.clearMeal}
            onAddRecipe={household.addRecipe}
            onOpenCook={openCook}
          />
        )}

        {tab === 'prefs' && (
          <PreferencesView
            preferences={state.preferences}
            staples={state.staples}
            equipment={state.equipment}
            person={household.session.person}
            syncStatus={household.syncStatus}
            syncError={household.syncError}
            onSetPerson={household.setPerson}
            onSyncNow={household.syncNow}
            onClearPerson={household.clearPerson}
            onSavePreferences={household.setPreferences}
            onAddStaple={household.addStaple}
            onRemoveStaple={household.removeStaple}
            onAddEquipment={household.addEquipment}
            onRemoveEquipment={household.removeEquipment}
            onReset={household.reset}
          />
        )}
      </main>

      <button
        type="button"
        className="yaobert-fab"
        onClick={() => setYaobertOpen(true)}
        aria-label="Open Yaobert"
        title="Yaobert"
      >
        <svg className="yaobert-fab-icon" viewBox="0 0 32 32" aria-hidden="true">
          <path
            fill="currentColor"
            d="M8 10.5c0-3.6 3.6-6.5 8-6.5s8 2.9 8 6.5c0 2.2-1.3 4.1-3.3 5.3-.4.2-.7.6-.7 1.1v1.1c0 .6-.5 1.1-1.1 1.1h-5.8c-.6 0-1.1-.5-1.1-1.1v-1.1c0-.5-.3-.9-.7-1.1C9.3 14.6 8 12.7 8 10.5zm4.2 11.2h7.6c.7 0 1.2.6 1.1 1.3-.3 2.2-2.4 3.9-5 3.9s-4.6-1.7-5-3.9c-.1-.7.4-1.3 1.3-1.3z"
          />
        </svg>
      </button>

      <YaobertChat
        open={yaobertOpen}
        onClose={() => setYaobertOpen(false)}
        context={{
          inventory: state.inventory,
          preferences: state.preferences,
          weekStart: state.weekStart,
          weekPlan: state.weekPlan,
          recipes: state.recipes,
          favorites: state.favorites,
        }}
        onAddItems={household.addItems}
        onAssignMeal={household.setMeal}
        onAddRecipe={household.addRecipe}
        onLogLeftover={household.logLeftover}
      />

      <nav className="nav-tabs nav-tabs-bottom" aria-label="Primary">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            className={tab === t.id ? 'active' : ''}
            onClick={() => setTab(t.id)}
            aria-label={t.label}
            title={t.label}
          >
            <TabIcon id={t.id} />
            <span className="nav-label-sr">{t.label}</span>
          </button>
        ))}
      </nav>
    </div>
  )
}
