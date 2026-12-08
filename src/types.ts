export type PersonId = 'annie' | 'drew'

/** Physical places plus a shopping list bucket for need-to-buy items. */
export type Location = 'fridge' | 'freezer' | 'pantry' | 'to-shop'

export const LOCATIONS: Location[] = ['fridge', 'freezer', 'pantry', 'to-shop']

export const LOCATION_LABEL: Record<Location, string> = {
  fridge: 'fridge',
  freezer: 'freezer',
  pantry: 'pantry',
  'to-shop': 'Need / to-shop',
}

export type Urgency = 'use-soon' | 'this-week' | 'fine' | 'staple'

export type InventoryItem = {
  id: string
  name: string
  location: Location
  quantity: string
  urgency: Urgency
  notes?: string
  addedAt: string
  /** If this inventory row is a leftover */
  isLeftover?: boolean
  leftoverFromMeal?: string
  leftoverFromDay?: string
  updatedBy?: PersonId
  updatedAt?: string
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
  shared: string
  dietary: string
  avoid: string
  notes: string
}

export type StapleCategory =
  | 'sauce'
  | 'seasoning'
  | 'oil'
  | 'sweetener'
  | 'stock'
  | 'condiment'
  | 'other'

export type Staple = {
  id: string
  name: string
  category: StapleCategory
  notes?: string
  updatedBy?: PersonId
  updatedAt?: string
}

export type EquipmentItem = {
  id: string
  name: string
  notes?: string
  updatedBy?: PersonId
  updatedAt?: string
}

export type MealType = 'dinner' | 'lunch'
export type MealFor = 'both' | 'annie' | 'drew'
export type CookBy = 'annie' | 'drew' | 'both' | 'either'
export type HeatLevel = 'none' | 'optional-side' | 'spicy'
export type MealStyle = 'asian' | 'pasta' | 'mexican' | 'sandwich' | 'easy' | 'other'

/** Planned slot kind: cook something, TBD, or dine out */
export type SlotKind = 'meal' | 'tbd' | 'dine-out'

export type RecipeIngredient = {
  name: string
  amount?: string
  inventoryId?: string
  optional?: boolean
}

export type IngredientGroup = {
  heading: string
  items: RecipeIngredient[]
}

export type RecipeEquipmentNeed = {
  name: string
  purpose: string
}

/** One cook-mode step with timing, tips, and doneness checks. */
export type CookStep = {
  instruction: string
  minutes?: number
  tip?: string
  why?: string
  doneness?: string
}

export type Recipe = {
  id: string
  key: string
  title: string
  /** Short card blurb on Plan */
  notes: string
  /** Full intro for the dedicated recipe page */
  intro?: string
  servings?: string
  onePot?: boolean
  equipment?: RecipeEquipmentNeed[]
  ingredients: RecipeIngredient[]
  /** Grouped display; scoring still uses flat `ingredients` */
  ingredientGroups?: IngredientGroup[]
  steps: CookStep[]
  serve?: string
  variations?: string[]
  minutes: number
  priority: number
  heat: HeatLevel
  style: MealStyle
  mealType?: MealType
  forWhom?: MealFor
  source?: string
  createdAt?: string
  updatedBy?: PersonId
  updatedAt?: string
}

export type PlannedMeal = {
  id: string
  day: string
  mealType: MealType
  forWhom: MealFor
  cookedBy: CookBy
  title: string
  notes: string
  usesItemIds: string[]
  needsShopping: string[]
  ideaKey?: string
  recipeId?: string
  slotKind: SlotKind
  minutes?: number
  steps?: string[]
  /** Who assigned / last edited this slot */
  assignedBy?: PersonId
  updatedBy?: PersonId
  updatedAt?: string
  /** Full inventory rows removed when this meal was assigned (restored on clear). */
  consumedItems?: InventoryItem[]
  /** Inventory ids used only partially (half/splash) — left in kitchen. */
  partialItemIds?: string[]
  /** ISO timestamp when this day meal was marked done (kept on calendar; also copied to history). */
  completedAt?: string
}

/** Saved completed meal for reuse and trend tracking. */
export type MealHistoryEntry = {
  id: string
  /** Calendar day the meal was for */
  day: string
  /** When marked done */
  completedAt: string
  title: string
  mealType: MealType
  forWhom: MealFor
  cookedBy: CookBy
  notes: string
  recipeId?: string
  ideaKey?: string
  minutes?: number
  slotKind: SlotKind
  /** Ingredient names at complete-time (trends / Again) */
  ingredients: string[]
  /** Planned meal id this came from (de-dupe) */
  fromMealId?: string
  updatedBy?: PersonId
  updatedAt?: string
}

export type LeftoverLog = {
  id: string
  name: string
  fromMealTitle?: string
  fromDay?: string
  quantity: string
  notes?: string
  inventoryItemId?: string
  createdAt: string
  suggestedFor?: MealType | 'either'
  updatedBy?: PersonId
  updatedAt?: string
}

export type AppState = {
  inventory: InventoryItem[]
  preferences: PreferenceProfile
  staples: Staple[]
  equipment: EquipmentItem[]
  recipes: Recipe[]
  favorites: string[]
  leftovers: LeftoverLog[]
  weekPlan: PlannedMeal[]
  /** Completed meals — future reference + trends */
  mealHistory: MealHistoryEntry[]
  weekStart: string
  seedVersion: number
  /** Last person who edited shared household state */
  lastEditedBy?: PersonId
  lastEditedAt?: string
}
