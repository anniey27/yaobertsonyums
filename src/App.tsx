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
          Shared dinner planning for Annie & Drew — track what’s in the kitchen, plan mild shared
          dinners (heat on the side), and label leftovers as lunch.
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
          Tastes & gear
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
          onAddDrewTurkeyLunch={household.addDrewTurkeyLunch}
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
    </div>
  )
}
