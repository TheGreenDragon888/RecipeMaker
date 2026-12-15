// BUSINESS LAYER: how each line of a recipe compares with the user's pantry: have it (and enough of it), a swap,
// missing. Results' matching (findRecipesFromPantry) is left as it is: it counts a swap as missing and doesn't
// compare amounts, so "not enough" still counts as on hand there.
import { shownPantryAmount, type PantryItem, type ShownAmount } from './pantry';
import type { RecipeIngredient } from './recipe';
import { normalizeSearchTerm } from './searchTerm';
import { STAPLES } from './staples';
import { convertAmount, type Conversion } from './unitConversions';

/** What the user has on hand: the Pantry list and the seasonings that are switched on. */
export type OnHand = { items: PantryItem[]; seasoningsOn: string[] };

/**
 * One line's check. Amounts are in the line's unit when they convert to it, else as the pantry shows them; a
 * seasoning has none.
 * - have: on hand, and enough of it.
 * - notEnough: on hand, but less than the recipe's lines of it need together; `short` is how much more.
 * - swap: the pantry lacks the ingredient but has the substitute the recipe names ("or sriracha");
 *   `substitute` is the recipe's wording.
 * - swapShort: a swap, but the substitute runs short; `short` is how much more. A swap gets only what is left of
 *   the substitute after the recipe's own lines of it, so those lines' checks never change because of a swap.
 * - staple: assumed on hand, as matching assumes it.
 * - optional: an optional line the pantry lacks; matching doesn't count it, so it isn't missing.
 */
export type PantryCheck =
  | { status: 'have'; have: ShownAmount | null }
  | { status: 'notEnough'; have: ShownAmount; short: ShownAmount }
  | { status: 'swap'; substitute: string; have: ShownAmount | null }
  | { status: 'swapShort'; substitute: string; have: ShownAmount; short: ShownAmount }
  | { status: 'staple' }
  | { status: 'optional' }
  | { status: 'missing' };

/** Room for floating-point noise: needing 6 tbsp and having 5.9999999999 is still enough. */
const TOLERANCE = 1e-9;

const isStaple = (name: string) => STAPLES.includes(normalizeSearchTerm(name));

/** How many of the item's pantry units one `unit` is (1 cup = 16 tbsp), or null when nothing links them. */
function pantryUnitsPer(item: PantryItem, unit: string): Conversion | null {
  return item.unit === null ? null : convertAmount(item.name, 1, unit, item.unit);
}

/** The item's amount in `unit` when it converts there, else as the pantry shows it. */
function amountIn(item: PantryItem, unit: string): ShownAmount {
  const per = pantryUnitsPer(item, unit);
  return per ? { amount: item.quantity / per.amount, unit, approximate: per.approximate } : shownPantryAmount(item);
}

/** A line's amount in the item's pantry units, when the line counts toward what's needed and converts. */
function neededPantryUnits(line: RecipeIngredient, item: PantryItem): Conversion | null {
  if (line.isOptional || line.quantityMin === null) return null;
  const per = pantryUnitsPer(item, line.unit);
  // A range ("2–3 cloves") needs only its smaller amount.
  return per ? { amount: line.quantityMin * per.amount, approximate: per.approximate } : null;
}

/**
 * Each line's check against the pantry, keyed by the line's number. `substituteNames` gives the ingredient a
 * line's substitute resolves to ("hamburger buns" → "hamburger bun"), by line number; a line left out is
 * looked up by its substitute's own wording.
 */
export function checkRecipeLines(
  lines: RecipeIngredient[],
  onHand: OnHand,
  substituteNames: ReadonlyMap<number, string> = new Map(),
): Map<number, PantryCheck> {
  const items = new Map(onHand.items.map((item) => [normalizeSearchTerm(item.name), item]));
  const seasoningsOn = new Set(onHand.seasoningsOn.map(normalizeSearchTerm));

  /** Adds `need` to what the recipe needs of the item under `key`. */
  function addNeed(totals: Map<string, Conversion>, key: string, need: Conversion) {
    const total = totals.get(key) ?? { amount: 0, approximate: false };
    totals.set(key, { amount: total.amount + need.amount, approximate: total.approximate || need.approximate });
  }

  // What the recipe needs of each item, all its lines together, in the item's pantry units.
  const needs = new Map<string, Conversion>();
  for (const line of lines) {
    const key = normalizeSearchTerm(line.ingredient);
    const item = items.get(key);
    const need = item && neededPantryUnits(line, item);
    if (need) addNeed(needs, key, need);
  }

  /** The substitute's name as the pantry knows it. */
  const substituteKey = (line: RecipeIngredient, substitute: string) =>
    normalizeSearchTerm(substituteNames.get(line.lineNumber) ?? substitute);
  /** Whether the line's own ingredient is on hand, so it isn't swapped. */
  const isOnHand = (key: string) => isStaple(key) || items.has(key) || seasoningsOn.has(key);

  // What the swaps need of each substitute on the Pantry list, all of them together, in its pantry units.
  const swapNeeds = new Map<string, Conversion>();
  for (const line of lines) {
    if (line.substitute === null || isOnHand(normalizeSearchTerm(line.ingredient))) continue;
    const key = substituteKey(line, line.substitute);
    const item = items.get(key);
    const need = item && neededPantryUnits(line, item);
    if (need) addNeed(swapNeeds, key, need);
  }

  /** A line whose ingredient is on the Pantry list: enough of it, or how much is missing. */
  function checkAmount(line: RecipeIngredient, item: PantryItem): PantryCheck {
    const have = amountIn(item, line.unit);
    const need = needs.get(normalizeSearchTerm(line.ingredient));
    // Only a line that counts toward the total can be short (not an optional one, nor one without an amount).
    const per = neededPantryUnits(line, item) ? pantryUnitsPer(item, line.unit) : null;
    if (!need || !per || need.amount - item.quantity <= TOLERANCE) return { status: 'have', have };
    const short = (need.amount - item.quantity) / per.amount;
    return { status: 'notEnough', have, short: { amount: short, unit: line.unit, approximate: need.approximate || per.approximate } };
  }

  /** The substitute's amount on hand, when the pantry has it (null for a staple or a seasoning); undefined when it doesn't. */
  function substituteOnHand(line: RecipeIngredient, substitute: string): ShownAmount | null | undefined {
    const key = substituteKey(line, substitute);
    const item = items.get(key);
    if (item) return amountIn(item, line.unit);
    return isStaple(key) || seasoningsOn.has(key) ? null : undefined;
  }

  /** A swap whose substitute is on the Pantry list: short when what the recipe's own lines leave isn't enough. */
  function checkSwap(line: RecipeIngredient, substitute: string, have: ShownAmount | null): PantryCheck {
    const key = substituteKey(line, substitute);
    const item = items.get(key);
    const swapNeed = swapNeeds.get(key);
    const per = item && neededPantryUnits(line, item) ? pantryUnitsPer(item, line.unit) : null;
    if (!item || !have || !swapNeed || !per) return { status: 'swap', substitute, have };
    const direct = needs.get(key) ?? { amount: 0, approximate: false };
    const missing = direct.amount + swapNeed.amount - item.quantity;
    if (missing <= TOLERANCE) return { status: 'swap', substitute, have };
    const approximate = direct.approximate || swapNeed.approximate || per.approximate;
    return { status: 'swapShort', substitute, have, short: { amount: Math.min(missing, swapNeed.amount) / per.amount, unit: line.unit, approximate } };
  }

  function check(line: RecipeIngredient): PantryCheck {
    const key = normalizeSearchTerm(line.ingredient);
    if (isStaple(key)) return { status: 'staple' };
    const item = items.get(key);
    if (item) return checkAmount(line, item);
    if (seasoningsOn.has(key)) return { status: 'have', have: null };
    if (line.substitute !== null) {
      const have = substituteOnHand(line, line.substitute);
      if (have !== undefined) return checkSwap(line, line.substitute, have);
    }
    return line.isOptional ? { status: 'optional' } : { status: 'missing' };
  }

  return new Map(lines.map((line) => [line.lineNumber, check(line)]));
}
