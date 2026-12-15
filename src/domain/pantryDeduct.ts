// BUSINESS LAYER: what Recipe detail's "Use Ingredients" takes out of the pantry. It follows the recipe screen's
// pantry checks, so it takes exactly what the circles showed as on hand:
// - have / not enough: the line's amount comes off its own ingredient (the smaller amount of a range, as the
//   check needs; optional lines the pantry has too, since the screen shows them as on hand);
// - swap / swap that runs short: the amount comes off the substitute;
// - missing, staples, seasonings and lines without an amount take nothing.
// An item used up, or there wasn't enough of, leaves the list.
import type { PantryItem } from './pantry';
import type { PantryCheck } from './pantryCheck';
import type { RecipeIngredient } from './recipe';
import { normalizeSearchTerm } from './searchTerm';
import { cleanAmount, convertAmount } from './unitConversions';

/** Room for floating-point noise: having 2.9999999999 tbsp left of 3 used is none left. */
const TOLERANCE = 1e-9;

/** The pantry item a line draws on, by its check: its own ingredient, or the substitute it's swapped for. */
function drawsOn(line: RecipeIngredient, check: PantryCheck, substituteNames: ReadonlyMap<number, string>): string | null {
  switch (check.status) {
    case 'have':
    case 'notEnough':
      return line.ingredient;
    case 'swap':
    case 'swapShort':
      return substituteNames.get(line.lineNumber) ?? check.substitute;
    default:
      return null;
  }
}

/**
 * The pantry after cooking the recipe: each line's amount off the item its check draws on, in that item's
 * pantry unit. `substituteNames` gives the ingredient a line's substitute resolves to, as for checkRecipeLines.
 */
export function deductRecipeLines(
  pantry: PantryItem[],
  lines: RecipeIngredient[],
  checks: ReadonlyMap<number, PantryCheck>,
  substituteNames: ReadonlyMap<number, string> = new Map(),
): PantryItem[] {
  const items = new Map(pantry.map((item) => [normalizeSearchTerm(item.name), item]));
  const used = new Map<string, number>();
  for (const line of lines) {
    const check = checks.get(line.lineNumber);
    const name = check && line.quantityMin !== null ? drawsOn(line, check, substituteNames) : null;
    if (name === null || line.quantityMin === null) continue;
    const key = normalizeSearchTerm(name);
    const item = items.get(key);
    const amount = item?.unit ? convertAmount(item.name, line.quantityMin, line.unit, item.unit) : null;
    if (amount) used.set(key, (used.get(key) ?? 0) + amount.amount);
  }
  return pantry.flatMap((item) => {
    const take = used.get(normalizeSearchTerm(item.name));
    if (take === undefined) return [item];
    const left = item.quantity - take;
    return left <= TOLERANCE ? [] : [{ ...item, quantity: cleanAmount(left) }];
  });
}

/**
 * Whether "Use Ingredients" has anything to take, from the checks the recipe screen shows: a line with an amount
 * that draws on an item on the Pantry list (a seasoning or staple has no amount on hand).
 */
export function hasPantryItemsToUse(lines: RecipeIngredient[], checks: ReadonlyMap<number, PantryCheck>): boolean {
  return lines.some((line) => {
    const check = checks.get(line.lineNumber);
    if (!check || line.quantityMin === null) return false;
    switch (check.status) {
      case 'have':
      case 'swap':
        return check.have !== null;
      case 'notEnough':
      case 'swapShort':
        return true;
      default:
        return false;
    }
  });
}
