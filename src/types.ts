export type Location = 'fridge' | 'freezer' | 'pantry'

export type Urgency = 'use-soon' | 'this-week' | 'fine' | 'staple'

export type InventoryItem = {
  id: string
  name: string
  location: Location
  quantity: string
  urgency: Urgency
  notes?: string
  addedAt: string // ISO date
}

export type PreferenceProfile = {
  tastes: string
  dietary: string
  avoid: string
  notes: string
}

export type Staple = {
  id: string
  name: string
  category: 'sauce' | 'seasoning' | 'oil' | 'grain' | 'other'
  notes?: string
}

export type PlannedMeal = {
  id: string
  day: string // YYYY-MM-DD
  title: string
  notes: string
  usesItemIds: string[]
  needsShopping: string[]
}

export type AppState = {
  inventory: InventoryItem[]
  preferences: PreferenceProfile
  staples: Staple[]
  weekPlan: PlannedMeal[]
  weekStart: string // YYYY-MM-DD Monday
  seedVersion: number
}
