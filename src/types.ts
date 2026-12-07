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

export type PersonPrefs = {
  name: string
  background: string
  likes: string
  dislikes: string
  notes: string
}

export type PreferenceProfile = {
  annie: PersonPrefs
  drew: PersonPrefs
  /** Shared household likes / cooking style */
  shared: string
  dietary: string
  avoid: string
  notes: string
}

export type StapleCategory = 'sauce' | 'seasoning' | 'oil' | 'sweetener' | 'stock' | 'condiment' | 'other'

export type Staple = {
  id: string
  name: string
  category: StapleCategory
  notes?: string
}

export type EquipmentItem = {
  id: string
  name: string
  notes?: string
}

export type MealType = 'dinner' | 'lunch'
export type MealFor = 'both' | 'annie' | 'drew'

export type PlannedMeal = {
  id: string
  day: string // YYYY-MM-DD
  mealType: MealType
  forWhom: MealFor
  title: string
  notes: string
  usesItemIds: string[]
  needsShopping: string[]
}

export type AppState = {
  inventory: InventoryItem[]
  preferences: PreferenceProfile
  staples: Staple[]
  equipment: EquipmentItem[]
  weekPlan: PlannedMeal[]
  weekStart: string // YYYY-MM-DD Monday
  seedVersion: number
}
