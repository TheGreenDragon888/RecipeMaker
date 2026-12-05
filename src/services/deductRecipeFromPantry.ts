// BUSINESS LAYER: Recipe detail's "Use Ingredients": the pantry after cooking a recipe at a scale. The Pantry screen
// passes in the list it holds and saves the result itself, since it is the one place the pantry is saved from.
import { RecipeNotFoundError } from '../domain/errors';
import type { PantryItem } from '../domain/pantry';
import { checkRecipeLines, type OnHand } from '../domain/pantryCheck';
import { deductRecipeLines } from '../domain/pantryDeduct';
import type { RecipeRepository } from '../domain/RecipeRepository';
import { scaleIngredientsBy } from '../domain/scaleIngredients';
import { resolveSubstituteNames } from './checkRecipeAgainstPantry';

export type PantryAfterCooking = { recipeName: string; pantry: PantryItem[] };

export async function deductRecipeFromPantry(
  recipeRepo: RecipeRepository,
  recipeId: number,
  scale: number,
  onHand: OnHand,
): Promise<PantryAfterCooking> {
  const recipe = await recipeRepo.getRecipe(recipeId);
  if (!recipe) throw new RecipeNotFoundError(recipeId);
  const lines = scaleIngredientsBy(await recipeRepo.getIngredients(recipeId), scale);
  const substituteNames = await resolveSubstituteNames(recipeRepo, lines);
  const checks = checkRecipeLines(lines, onHand, substituteNames);
  return { recipeName: recipe.name, pantry: deductRecipeLines(onHand.items, lines, checks, substituteNames) };
}
