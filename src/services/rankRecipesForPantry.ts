// BUSINESS LAYER: put a list of recipes in most-ready-first order for the saved pantry (All Recipes' search results).
// The order is Results' (see domain/pantryRanking), so it agrees with the x/y on the cards. It counts every recipe
// from one ingredient-usage list rather than checking recipes one by one, so a search of a thousand recipes stays fast.
import { countPantryCoverage, mostReadyFirst, NOTHING_TO_COUNT } from '../domain/pantryRanking';
import type { PantryRepository } from '../domain/PantryRepository';
import type { RecipeRepository } from '../domain/RecipeRepository';
import type { RecipeSummary } from '../domain/recipe';
import { loadSavedPantry } from './loadSavedPantry';

/**
 * The same recipes, most ready first for the saved pantry; recipes that tie keep the order they came in. With nothing
 * saved in the pantry, the order they came in. Fails when the saved pantry or the recipe data can't be read.
 */
export async function rankRecipesForPantry(
  recipeRepo: RecipeRepository,
  pantryRepo: PantryRepository,
  recipes: RecipeSummary[],
): Promise<RecipeSummary[]> {
  const { pantry, seasoningsOn } = await loadSavedPantry(pantryRepo, recipeRepo);
  if (pantry.length === 0 && seasoningsOn.length === 0) return recipes;

  const onHand = [...pantry.map((item) => item.name), ...seasoningsOn];
  const coverage = countPantryCoverage(await recipeRepo.listIngredientUsage(), onHand);
  return recipes
    .map((recipe, order) => ({ recipe, order, counts: coverage.get(recipe.id) ?? NOTHING_TO_COUNT }))
    .sort((a, b) => mostReadyFirst(a.counts, b.counts) || a.order - b.order)
    .map(({ recipe }) => recipe);
}
