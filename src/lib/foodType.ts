import type { InventoryItem } from '../types'

export type FoodType =
  | 'meat'
  | 'seafood'
  | 'dairy'
  | 'grain'
  | 'fruit'
  | 'veggie'
  | 'sauce'
  | 'leftover'
  | 'other'

export const FOOD_TYPES: FoodType[] = [
  'meat',
  'seafood',
  'dairy',
  'grain',
  'fruit',
  'veggie',
  'sauce',
  'leftover',
  'other',
]

export const FOOD_TYPE_LABEL: Record<FoodType, string> = {
  meat: 'Meats',
  seafood: 'Seafood',
  dairy: 'Dairy',
  grain: 'Grains',
  fruit: 'Fruit',
  veggie: 'Veggies',
  sauce: 'Sauces & condiments',
  leftover: 'Leftovers',
  other: 'Other',
}

/** Infer a food group from the item name / leftover flag (no required seed field). */
export function inferFoodType(item: InventoryItem): FoodType {
  if (item.isLeftover) return 'leftover'
  const n = item.name.toLowerCase()
  if (
    /pork|chicken|beef|sausage|lamb|turkey|spam|nugget|steak|bacon|ham|deli|meatball/.test(n)
  ) {
    return 'meat'
  }
  if (/salmon|tuna|fish|shrimp|seafood|cod|tilapia/.test(n)) return 'seafood'
  // Before grain — “sweet flour paste” / sauces must not land in Grains
  if (
    /sauce|paste|douban|tianmian|miso|marinara|alfredo|mayo|mustard|ketchup|dressing|vinegar|mirin|condiment|chili oil|soy|oyster|ranch|caesar|tabasco|cholula|\boil\b/.test(
      n,
    )
  ) {
    return 'sauce'
  }
  if (/yogurt|milk|cheese|butter|cream|egg|parmesan|kefir/.test(n)) return 'dairy'
  if (
    /rice|pasta|macaroni|udon|tortilla|bagel|bread|potato|noodle|oat|quinoa|couscous|flour/.test(n)
  ) {
    return 'grain'
  }
  if (/apple|banana|berry|berries|orange|lemon|lime|mango|grape|peach|fruit/.test(n)) {
    return 'fruit'
  }
  if (
    /broccoli|lettuce|romaine|pepper|onion|garlic|tomato|spinach|kale|carrot|celery|cucumber|zucchini|veg|cabbage|seaweed|herb|basil|cilantro|ginger/.test(
      n,
    )
  ) {
    return 'veggie'
  }
  return 'other'
}
