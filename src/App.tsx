import { useEffect, useState } from 'react'
import { InventoryView } from './components/InventoryView'
import { PlanView } from './components/PlanView'
import { PreferencesView } from './components/PreferencesView'
import { YaobertChat } from './components/YaobertChat'
import { useHousehold } from './hooks/useHousehold'

type Tab = 'inventory' | 'plan' | 'prefs'

const TABS: { id: Tab; label: string; short: string }[] = [
  { id: 'inventory', label: 'Kitchen', short: 'Kitchen' },
  { id: 'plan', label: 'Plan', short: 'Plan' },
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
            onShiftWeek={household.shiftWeek}
            onSaveMeal={household.setMeal}
            onClearMeal={household.clearMeal}
            onToggleFavorite={household.toggleFavorite}
            onLogLeftover={household.logLeftover}
            onRemoveLeftover={household.removeLeftover}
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

      <button type="button" className="yaobert-fab" onClick={() => setYaobertOpen(true)}>
        <span className="yaobert-fab-name">Yaobert</span>
        <span className="yaobert-fab-hint">Ask the kitchen</span>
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
