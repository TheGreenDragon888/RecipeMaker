// BUSINESS LAYER: how much of each recipe the pantry covers, and the order that puts the most ready recipes first.
// Results ("Find recipes") and All Recipes' search both rank with this one rule. Only ingredient names are compared,
// so an ingredient the pantry has too little of still counts as on hand, and a swap counts as missing: these are
// the x/y counts on the recipe cards (see tests/integration/pantryCheckAgreement.test.ts).
import type { IngredientUsage } from './recipe';
import { STAPLES } from './staples';

export type PantryCoverage = {
  /** Distinct required ingredients, leaving out optional lines and staples. */
  neededCount: number;
  /** How many of them the pantry has. */
  haveCount: number;
  /** How many of them it lacks: what there is to buy. */
  missingCount: number;
};

/** A recipe whose lines are all optional or staples, or that has no lines. */
export const NOTHING_TO_COUNT: PantryCoverage = { neededCount: 0, haveCount: 0, missingCount: 0 };

/**
 * Each recipe's coverage by id, for the recipes with something to count. `onHand` holds the pantry's ingredient
 * names as the recipe data spells them (aliases already followed); capitals don't matter.
 */
export function countPantryCoverage(
  usage: readonly IngredientUsage[],
  onHand: Iterable<string>,
): Map<number, PantryCoverage> {
  const pantry = new Set([...onHand].map((name) => name.toLowerCase()));
  const staples = new Set(STAPLES);
  const needed = new Map<number, Set<string>>();
  for (const use of usage) {
    const name = use.ingredient.toLowerCase();
    if (use.isOptional || staples.has(name)) continue;
    if (!needed.has(use.recipeId)) needed.set(use.recipeId, new Set());
    needed.get(use.recipeId)!.add(name);
  }

  const coverage = new Map<number, PantryCoverage>();
  for (const [recipeId, ingredients] of needed) {
    const haveCount = [...ingredients].filter((ingredient) => pantry.has(ingredient)).length;
    coverage.set(recipeId, { neededCount: ingredients.size, haveCount, missingCount: ingredients.size - haveCount });
  }
  return coverage;
}

/**
 * Sort order, most ready first: the larger share of needed ingredients on hand, then fewer to buy, then more of the
 * pantry used. 0 for recipes that tie on all three, so the caller adds its own last rule (Results: A to Z).
 */
export function mostReadyFirst(a: PantryCoverage, b: PantryCoverage): number {
  return shareOnHand(b) - shareOnHand(a) || a.missingCount - b.missingCount || b.haveCount - a.haveCount;
}

/** A recipe with nothing to count is fully on hand: its card says "Ready to cook". */
function shareOnHand({ haveCount, neededCount }: PantryCoverage): number {
  return neededCount === 0 ? 1 : haveCount / neededCount;
}
