// BUSINESS LAYER: compare one recipe's lines with the user's saved pantry, for the recipe screen.
import type { PantryRepository } from '../domain/PantryRepository';
import { checkRecipeLines, type OnHand, type PantryCheck } from '../domain/pantryCheck';
import type { RecipeIngredient } from '../domain/recipe';
import type { RecipeRepository } from '../domain/RecipeRepository';
import { scaleIngredientsBy } from '../domain/scaleIngredients';
import { loadSavedPantry } from './loadSavedPantry';

/** The ingredient each line's substitute resolves to through the aliases ("hamburger buns" → "hamburger bun"), by line number. */
export async function resolveSubstituteNames(recipeRepo: RecipeRepository, lines: RecipeIngredient[]): Promise<Map<number, string>> {
  const withSubstitute = lines.filter((line) => line.substitute !== null);
  const resolved = await recipeRepo.resolveIngredientNames(withSubstitute.map((line) => line.substitute as string));
  return new Map(withSubstitute.map((line, i) => [line.lineNumber, resolved[i]]));
}

/** Each line's check against what's on hand. Substitutes are resolved through the aliases first. */
export async function checkLinesAgainstOnHand(
  recipeRepo: RecipeRepository,
  lines: RecipeIngredient[],
  onHand: OnHand,
): Promise<Map<number, PantryCheck>> {
  return checkRecipeLines(lines, onHand, await resolveSubstituteNames(recipeRepo, lines));
}

/**
 * Each line's check against the saved pantry, keyed by line number (see checkRecipeLines), or null when the
 * pantry is empty and there is nothing to compare with. `scale` multiplies the recipe's amounts first (Recipe
 * detail's 1/4× to 4× buttons). Fails when the recipe data or the saved pantry can't be read.
 */
export async function checkRecipeAgainstPantry(
  recipeRepo: RecipeRepository,
  pantryRepo: PantryRepository,
  recipeId: number,
  scale = 1,
): Promise<Map<number, PantryCheck> | null> {
  const [lines, { pantry, seasoningsOn }] = await Promise.all([
    recipeRepo.getIngredients(recipeId),
    loadSavedPantry(pantryRepo, recipeRepo),
  ]);
  if (pantry.length === 0 && seasoningsOn.length === 0) return null;
  return checkLinesAgainstOnHand(recipeRepo, scaleIngredientsBy(lines, scale), { items: pantry, seasoningsOn });
}
