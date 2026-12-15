import type { PantryItem } from '../../../src/domain/pantry';
import { checkRecipeLines, type OnHand } from '../../../src/domain/pantryCheck';
import { deductRecipeLines, hasPantryItemsToUse } from '../../../src/domain/pantryDeduct';
import type { RecipeIngredient } from '../../../src/domain/recipe';
import { makeIngredient } from '../../fakes/InMemoryRecipeRepository';

const garlicLine = makeIngredient({ lineNumber: 1, ingredient: 'garlic', quantityMin: 3, quantityMax: 3, unit: 'clove' });
const garlic = (quantity: number): PantryItem => ({ name: 'garlic', quantity, unit: 'clove' });
const onion: PantryItem = { name: 'onion', quantity: 2, unit: 'each' };
const butterLine = (lineNumber: number, quantity: number, unit: string) =>
  makeIngredient({ lineNumber, ingredient: 'butter', quantityMin: quantity, quantityMax: quantity, unit });
const butter = (tbsp: number): PantryItem => ({ name: 'butter', quantity: tbsp, unit: 'tbsp' });
/** 3 tbsp soy sauce, or tamari. */
const soyLine = makeIngredient({ lineNumber: 1, ingredient: 'soy sauce', quantityMin: 3, quantityMax: 3, unit: 'tbsp', substitute: 'tamari' });
const tamari = (tbsp: number): PantryItem => ({ name: 'tamari', quantity: tbsp, unit: 'tbsp' });

/** The pantry left after cooking `lines`, checked against `items` (and the seasonings on) the way the recipe screen checks them. */
function afterUsing(lines: RecipeIngredient[], items: PantryItem[], seasoningsOn: string[] = [], substituteNames = new Map<number, string>()) {
  const onHand: OnHand = { items, seasoningsOn };
  return deductRecipeLines(items, lines, checkRecipeLines(lines, onHand, substituteNames), substituteNames);
}

describe('deductRecipeLines', () => {
  it("takes a line's amount off its ingredient", () => {
    expect(afterUsing([garlicLine], [garlic(6)])).toEqual([garlic(3)]);
  });

  it("converts the line's amount to the pantry's unit first", () => {
    expect(afterUsing([butterLine(1, 0.25, 'cup')], [butter(8)])).toEqual([butter(4)]);
  });

  it('takes the smaller amount of a range, as the pantry check needs', () => {
    expect(afterUsing([{ ...garlicLine, quantityMax: 4 }], [garlic(6)])).toEqual([garlic(3)]);
  });

  it("adds up an ingredient's lines", () => {
    expect(afterUsing([butterLine(1, 2, 'tbsp'), butterLine(2, 0.25, 'cup')], [butter(8)])).toEqual([butter(2)]);
  });

  it('takes an item used up exactly out of the list', () => {
    expect(afterUsing([garlicLine], [garlic(3), onion])).toEqual([onion]);
  });

  it('takes an item there was not enough of out of the list', () => {
    expect(afterUsing([garlicLine], [garlic(2), onion])).toEqual([onion]);
  });

  it("takes a swap's amount off the substitute", () => {
    expect(afterUsing([soyLine], [tamari(5)])).toEqual([tamari(2)]);
  });

  it('takes a substitute that runs short out of the list', () => {
    expect(afterUsing([soyLine], [tamari(2), onion])).toEqual([onion]);
  });

  it('finds the substitute by the name the pantry knows it by', () => {
    const rollsLine = makeIngredient({ lineNumber: 4, ingredient: 'potato roll', quantityMin: 4, quantityMax: 4, unit: 'each', substitute: 'hamburger buns' });
    const buns: PantryItem = { name: 'hamburger bun', quantity: 12, unit: 'each' };
    expect(afterUsing([rollsLine], [buns], [], new Map([[4, 'hamburger bun']]))).toEqual([{ ...buns, quantity: 8 }]);
  });

  it('takes an optional line the pantry has, since the recipe screen shows it as on hand', () => {
    expect(afterUsing([{ ...garlicLine, isOptional: true }], [garlic(6)])).toEqual([garlic(3)]);
  });

  it.each([
    ['a missing line', makeIngredient({ ingredient: 'salmon', quantityMin: 1, quantityMax: 1, unit: 'lb' })],
    ['a staple', makeIngredient({ ingredient: 'olive oil', quantityMin: 2, quantityMax: 2, unit: 'tbsp' })],
    ['a seasoning switched on', makeIngredient({ ingredient: 'paprika', quantityMin: 1, quantityMax: 1, unit: 'tsp' })],
    ['a line without an amount', { ...garlicLine, quantityMin: null, quantityMax: null, unit: 'to taste' }],
  ])('takes nothing for %s', (_, line) => {
    expect(afterUsing([line], [garlic(6), onion], ['paprika'])).toEqual([garlic(6), onion]);
  });

  it("takes nothing when the line's unit doesn't convert to the pantry's", () => {
    const bottle: PantryItem = { name: 'tamari', quantity: 1, unit: 'bottle' };
    expect(afterUsing([soyLine], [bottle])).toEqual([bottle]);
  });

  it('keeps the other items, in their order', () => {
    expect(afterUsing([garlicLine], [onion, garlic(6), butter(4)])).toEqual([onion, garlic(3), butter(4)]);
  });

  it('keeps the unit an item is shown in', () => {
    const shownInTbsp: PantryItem = { ...butter(8), shownUnit: 'cup' };
    expect(afterUsing([butterLine(1, 2, 'tbsp')], [shownInTbsp])).toEqual([{ ...shownInTbsp, quantity: 6 }]);
  });

  it('stores the amount without floating-point noise', () => {
    // 0.3 - 0.1 is 0.19999999999999998 in floating point.
    const milk: PantryItem = { name: 'milk', quantity: 0.3, unit: 'cup' };
    const milkLine = makeIngredient({ ingredient: 'milk', quantityMin: 0.1, quantityMax: 0.1, unit: 'cup' });
    expect(afterUsing([milkLine], [milk])).toEqual([{ ...milk, quantity: 0.2 }]);
  });
});

describe('hasPantryItemsToUse', () => {
  const usable = (lines: RecipeIngredient[], items: PantryItem[], seasoningsOn: string[] = []) =>
    hasPantryItemsToUse(lines, checkRecipeLines(lines, { items, seasoningsOn }));

  it('is true when a line takes an amount off an item on the Pantry list', () => {
    expect(usable([garlicLine], [garlic(6)])).toBe(true);
  });

  it('is true when a swap takes an amount off its substitute', () => {
    expect(usable([soyLine], [tamari(5)])).toBe(true);
  });

  it('is false when every line is missing, a staple or a seasoning', () => {
    const lines = [
      makeIngredient({ lineNumber: 1, ingredient: 'salmon', quantityMin: 1, quantityMax: 1, unit: 'lb' }),
      makeIngredient({ lineNumber: 2, ingredient: 'olive oil', quantityMin: 1, quantityMax: 1, unit: 'tbsp' }),
      makeIngredient({ lineNumber: 3, ingredient: 'paprika', quantityMin: 1, quantityMax: 1, unit: 'tsp' }),
    ];
    expect(usable(lines, [onion], ['paprika'])).toBe(false);
  });

  it('is false when the only line on hand has no amount', () => {
    expect(usable([{ ...garlicLine, quantityMin: null, quantityMax: null, unit: 'to taste' }], [garlic(6)])).toBe(false);
  });
});
