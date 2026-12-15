// BUSINESS LAYER: scale ingredient amounts by a factor (Recipe detail's 1/4× to 4× buttons) or to a number of people.
import { InvalidServingsError } from './errors';
import type { Recipe, RecipeIngredient } from './recipe';

/** Amounts too small or vague to multiply meaningfully. */
const UNSCALED_UNITS = new Set(['pinch', 'dash', 'to taste', 'as needed']);

export type ScaledIngredients = {
  ingredients: RecipeIngredient[];
  /** True when the recipe's servings were estimated, so the scaled amounts are approximate. */
  isApproximate: boolean;
};

/** Recipe detail's scale buttons: a quarter, a half, as written, double and quadruple. */
export const RECIPE_SCALES = [0.25, 0.5, 1, 2, 4] as const;

/** Throws RangeError unless `factor` is above 0. */
export function assertValidFactor(factor: number): void {
  if (!(factor > 0)) throw new RangeError(`Cannot scale a recipe by ${factor}`);
}

/** Every line's amount times `factor`; pinches, dashes and lines without an amount stay as written. */
export function scaleIngredientsBy(ingredients: RecipeIngredient[], factor: number): RecipeIngredient[] {
  assertValidFactor(factor);
  const scale = (q: number | null) => (q === null ? null : q * factor);
  return ingredients.map((ing) =>
    UNSCALED_UNITS.has(ing.unit) ? ing : { ...ing, quantityMin: scale(ing.quantityMin), quantityMax: scale(ing.quantityMax) },
  );
}

type Servings = Pick<Recipe, 'servingsMin' | 'servingsMax' | 'servingsIsEstimated'>;

/** How many people the scaled recipe serves: whole people, rounded to the nearest, and never fewer than 1. */
export function scaleServings(recipe: Servings, factor: number): Servings {
  assertValidFactor(factor);
  const people = (servings: number) => Math.max(1, Math.round(servings * factor));
  return {
    servingsMin: people(recipe.servingsMin),
    servingsMax: people(recipe.servingsMax),
    servingsIsEstimated: recipe.servingsIsEstimated,
  };
}

type Yield = Pick<Recipe, 'yieldQuantity' | 'yieldUnit'>;

/** What the scaled recipe makes ("Makes 24 pieces" → 6 at 1/4×); fractions are kept, since a yield can be "2 1/2 cups". */
export function scaleYield(recipe: Yield, factor: number): Yield {
  assertValidFactor(factor);
  return {
    yieldQuantity: recipe.yieldQuantity === null ? null : recipe.yieldQuantity * factor,
    yieldUnit: recipe.yieldUnit,
  };
}

export function scaleIngredients(
  recipe: Pick<Recipe, 'servingsMin' | 'servingsMax' | 'servingsIsEstimated'>,
  ingredients: RecipeIngredient[],
  targetPeople: number,
): ScaledIngredients {
  if (!(targetPeople > 0)) throw new InvalidServingsError(targetPeople);

  const base = (recipe.servingsMin + recipe.servingsMax) / 2;
  return {
    ingredients: scaleIngredientsBy(ingredients, targetPeople / base),
    isApproximate: recipe.servingsIsEstimated,
  };
}
