import type { CookStep, Recipe, RecipeIngredient } from '../types'

/** Accept legacy string steps from older localStorage / pastes. */
export function asCookSteps(steps: Array<CookStep | string> | undefined): CookStep[] {
  if (!steps?.length) return []
  return steps.map((s) =>
    typeof s === 'string' ? { instruction: s } : { ...s, instruction: s.instruction },
  )
}

export function stepLines(steps: Array<CookStep | string> | undefined): string[] {
  return asCookSteps(steps).map((s) => s.instruction)
}

export function flattenIngredients(recipe: Recipe): RecipeIngredient[] {
  if (recipe.ingredientGroups?.length) {
    return recipe.ingredientGroups.flatMap((g) => g.items)
  }
  return recipe.ingredients
}

export function recipeHref(id: string): string {
  return `#/recipe/${encodeURIComponent(id)}`
}

export function parseRecipeHash(hash: string): string | null {
  const m = hash.match(/^#\/recipe\/(.+)$/)
  if (!m?.[1]) return null
  try {
    return decodeURIComponent(m[1])
  } catch {
    return m[1]
  }
}

/** Normalize a recipe so UI always has cook-mode fields. */
export function normalizeRecipe(recipe: Recipe): Recipe {
  const steps = asCookSteps(recipe.steps as Array<CookStep | string>)
  const ingredients =
    recipe.ingredients?.length > 0
      ? recipe.ingredients
      : flattenIngredients(recipe)
  return {
    ...recipe,
    ingredients,
    steps,
    intro: recipe.intro || recipe.notes,
    servings: recipe.servings || '2',
    equipment: recipe.equipment ?? [],
    variations: recipe.variations ?? [],
  }
}
