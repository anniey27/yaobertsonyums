import { useState } from 'react'
import { InventoryView } from './components/InventoryView'
import { PlanView } from './components/PlanView'
import { PreferencesView } from './components/PreferencesView'
import { useHousehold } from './hooks/useHousehold'

type Tab = 'inventory' | 'plan' | 'prefs'

export default function App() {
  const [tab, setTab] = useState<Tab>('inventory')
  const household = useHousehold()
  const { state } = household

  return (
    <div className="app-shell">
      <header className="brand-hero">
        <div className="brand-mark">
          <h1>Yums</h1>
          <span className="brand-dot" aria-hidden />
        </div>
        <p>
          Shared dinner planning for your kitchen — track what’s in the fridge, freezer, and
          pantry, then build a week from what you already have.
        </p>
      </header>

      <nav className="nav-tabs" aria-label="Main">
        <button
          type="button"
          className={tab === 'inventory' ? 'active' : ''}
          onClick={() => setTab('inventory')}
        >
          Inventory
        </button>
        <button
          type="button"
          className={tab === 'plan' ? 'active' : ''}
          onClick={() => setTab('plan')}
        >
          Week plan
        </button>
        <button
          type="button"
          className={tab === 'prefs' ? 'active' : ''}
          onClick={() => setTab('prefs')}
        >
          Tastes & staples
        </button>
      </nav>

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
          onGenerate={household.generateWeek}
          onShiftWeek={household.shiftWeek}
          onSaveMeal={household.setMeal}
          onClearMeal={household.clearMeal}
        />
      )}

      {tab === 'prefs' && (
        <PreferencesView
          preferences={state.preferences}
          staples={state.staples}
          onSavePreferences={household.setPreferences}
          onAddStaple={household.addStaple}
          onRemoveStaple={household.removeStaple}
          onReset={household.reset}
        />
      )}
    </div>
  )
}
