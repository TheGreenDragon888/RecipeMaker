// BUSINESS LAYER: "What can I make?": the recipes that use the pantry, most ready first (see domain/pantryRanking:
// the larger share of needed ingredients on hand, then fewer to buy, then more of the pantry used), then by name.
import { countPantryCoverage, mostReadyFirst, NOTHING_TO_COUNT, type PantryCoverage } from '../domain/pantryRanking';
import type { RecipeRepository } from '../domain/RecipeRepository';
import type { RecipeSummary } from '../domain/recipe';
import { assertValidRecipeFilter, matchesRecipeFilter, type RecipeFilter } from '../domain/recipeFilter';
import { normalizeSearchTerm } from '../domain/searchTerm';

/** A recipe and how much of it the pantry covers. */
export type PantryMatch = { recipe: RecipeSummary } & PantryCoverage;

/** The same conditions the All Recipes list can filter by (see domain/recipeFilter). */
export type PantryRecipeFilters = RecipeFilter;

const MAX_RESULTS = 20;

export async function findRecipesFromPantry(
  repo: RecipeRepository,
  pantryItems: string[],
  filters: PantryRecipeFilters = {},
): Promise<PantryMatch[]> {
  const terms = pantryItems.map(normalizeSearchTerm).filter(Boolean);
  if (terms.length === 0) return [];
  assertValidRecipeFilter(filters);

  const pantry = await repo.resolveIngredientNames(terms);
  const mealPrepIds = filters.mealPrepOnly ? new Set(await repo.listRecipeIdsByTag('Meal Prep')) : null;
  const coverage = countPantryCoverage(await repo.listIngredientUsage(), pantry);

  const matches: PantryMatch[] = [];
  for (const recipe of await repo.listRecipeSummaries()) {
    if (!matchesRecipeFilter(recipe, filters, mealPrepIds)) continue;
    const counts = coverage.get(recipe.id) ?? NOTHING_TO_COUNT;
    if (counts.haveCount === 0) continue;
    matches.push({ recipe, ...counts });
  }

  return matches
    .sort((a, b) => mostReadyFirst(a, b) || a.recipe.name.localeCompare(b.recipe.name))
    .slice(0, MAX_RESULTS);
}
