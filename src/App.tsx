import { useEffect, useState } from 'react'
import { CalendarView } from './components/CalendarView'
import { InventoryView } from './components/InventoryView'
import { PlanView } from './components/PlanView'
import { PreferencesView } from './components/PreferencesView'
import { YaobertChat } from './components/YaobertChat'
import { useHousehold } from './hooks/useHousehold'

type Tab = 'inventory' | 'plan' | 'calendar' | 'prefs'

const TABS: { id: Tab; label: string; short: string }[] = [
  { id: 'inventory', label: 'Kitchen', short: 'Kitchen' },
  { id: 'plan', label: 'Plan', short: 'Plan' },
  { id: 'calendar', label: 'Calendar', short: 'Cal' },
  { id: 'prefs', label: 'Us', short: 'Us' },
]

export default function App() {
  const [tab, setTab] = useState<Tab>('plan')
  const [yaobertOpen, setYaobertOpen] = useState(false)
  const household = useHousehold()
  const { state } = household

  useEffect(() => {
    window.scrollTo(0, 0)
  }, [tab])

  return (
    <div className="app-shell">
      <header className="brand-hero">
        <div className="brand-mark">
          <h1>Yums</h1>
          <span className="brand-dot" aria-hidden />
        </div>
        <p className="brand-tagline">
          Annie & Drew’s kitchen notebook — what’s on hand, what you can cook, leftovers, and who
          makes dinner.
        </p>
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
        {tab === 'inventory' && (
          <InventoryView
            items={state.inventory}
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
            onGoToCalendar={() => setTab('calendar')}
          />
        )}

        {tab === 'calendar' && (
          <CalendarView
            weekStart={state.weekStart}
            plan={state.weekPlan}
            onShiftWeek={household.shiftWeek}
            onSaveMeal={household.setMeal}
            onClearMeal={household.clearMeal}
          />
        )}

        {tab === 'prefs' && (
          <PreferencesView
            preferences={state.preferences}
            staples={state.staples}
            equipment={state.equipment}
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
          >
            <span className="nav-short">{t.short}</span>
            <span className="nav-full">{t.label}</span>
          </button>
        ))}
      </nav>
    </div>
  )
}
