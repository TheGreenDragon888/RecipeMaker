import { InvalidServingsError } from '../../../src/domain/errors';
import {
  RECIPE_SCALES,
  scaleIngredients,
  scaleIngredientsBy,
  scaleServings,
  scaleYield,
} from '../../../src/domain/scaleIngredients';
import { makeIngredient, makeRecipe } from '../../fakes/InMemoryRecipeRepository';

const recipe = makeRecipe({ id: 1, servingsMin: 4, servingsMax: 4 });

describe('RECIPE_SCALES', () => {
  it('offers a quarter, a half, as written, double and quadruple', () => {
    expect(RECIPE_SCALES).toEqual([0.25, 0.5, 1, 2, 4]);
  });
});

describe('scaleServings', () => {
  it('multiplies both ends of the serving range', () => {
    const ranged = makeRecipe({ id: 2, servingsMin: 3, servingsMax: 4 });
    expect(scaleServings(ranged, 2)).toMatchObject({ servingsMin: 6, servingsMax: 8 });
  });

  it.each([
    [6, 0.25, 2],
    [5, 0.25, 1],
  ])('rounds %p servings at %p× to %p whole people', (servings, factor, people) => {
    const scaled = scaleServings(makeRecipe({ id: 2, servingsMin: servings, servingsMax: servings }), factor);
    expect(scaled.servingsMin).toBe(people);
  });

  it('never serves fewer than 1 person', () => {
    const forTwo = makeRecipe({ id: 2, servingsMin: 2, servingsMax: 2 });
    expect(scaleServings(forTwo, 0.25)).toMatchObject({ servingsMin: 1, servingsMax: 1 });
  });

  it('keeps whether the servings were estimated', () => {
    const estimated = makeRecipe({ id: 2, servingsIsEstimated: true });
    expect(scaleServings(estimated, 2).servingsIsEstimated).toBe(true);
  });

  it('throws RangeError for a factor of 0', () => {
    expect(() => scaleServings(recipe, 0)).toThrow(RangeError);
  });
});

describe('scaleYield', () => {
  it('multiplies the yield, keeping fractions', () => {
    const quesadillas = makeRecipe({ id: 2, yieldQuantity: 10, yieldUnit: 'quesadilla' });
    expect(scaleYield(quesadillas, 0.25)).toEqual({ yieldQuantity: 2.5, yieldUnit: 'quesadilla' });
  });

  it('leaves a recipe without a stated yield without one', () => {
    expect(scaleYield(recipe, 2)).toEqual({ yieldQuantity: null, yieldUnit: null });
  });
});

describe('scaleIngredientsBy', () => {
  it('multiplies both ends of each amount by the factor', () => {
    const [soy] = scaleIngredientsBy([makeIngredient({ quantityMin: 2, quantityMax: 3, unit: 'tbsp' })], 0.5);
    expect([soy.quantityMin, soy.quantityMax]).toEqual([1, 1.5]);
  });

  it.each(['pinch', 'dash'])('does not scale the unit "%s"', (unit) => {
    const [line] = scaleIngredientsBy([makeIngredient({ quantityMin: 1, quantityMax: 1, unit })], 4);
    expect([line.quantityMin, line.quantityMax]).toEqual([1, 1]);
  });

  it('leaves a line without an amount unchanged', () => {
    const salt = makeIngredient({ quantityMin: null, quantityMax: null, unit: 'to taste' });
    expect(scaleIngredientsBy([salt], 2)).toEqual([salt]);
  });

  it.each([0, -1, Number.NaN])('throws RangeError for a factor of %p', (factor) => {
    expect(() => scaleIngredientsBy([], factor)).toThrow(RangeError);
  });
});

describe('scaleIngredients', () => {
  it('multiplies quantities by target people over base servings', () => {
    const [flour] = scaleIngredients(recipe, [makeIngredient({ quantityMin: 2, quantityMax: 2, unit: 'cup' })], 6).ingredients;
    expect([flour.quantityMin, flour.quantityMax]).toEqual([3, 3]);
  });

  it('uses the middle of a serving range as the base', () => {
    const ranged = makeRecipe({ id: 2, servingsMin: 4, servingsMax: 6 });
    const [egg] = scaleIngredients(ranged, [makeIngredient({ quantityMin: 1, quantityMax: 1, unit: 'each' })], 10).ingredients;
    expect(egg.quantityMin).toBe(2);
  });

  it('scales both ends of a quantity range', () => {
    const [soy] = scaleIngredients(recipe, [makeIngredient({ quantityMin: 3, quantityMax: 4, unit: 'tbsp' })], 2).ingredients;
    expect([soy.quantityMin, soy.quantityMax]).toEqual([1.5, 2]);
  });

  it.each(['pinch', 'dash'])('does not scale the unit "%s"', (unit) => {
    const [line] = scaleIngredients(recipe, [makeIngredient({ quantityMin: 1, quantityMax: 1, unit })], 8).ingredients;
    expect([line.quantityMin, line.quantityMax]).toEqual([1, 1]);
  });

  it('leaves ingredients without a quantity unchanged', () => {
    const salt = makeIngredient({ quantityMin: null, quantityMax: null, unit: 'to taste' });
    expect(scaleIngredients(recipe, [salt], 8).ingredients).toEqual([salt]);
  });

  it('marks the result approximate when the servings were estimated', () => {
    const estimated = makeRecipe({ id: 3, servingsIsEstimated: true });
    expect(scaleIngredients(estimated, [], 2).isApproximate).toBe(true);
  });

  it('does not mark the result approximate when the servings were stated', () => {
    expect(scaleIngredients(recipe, [], 2).isApproximate).toBe(false);
  });

  it.each([0, -2, Number.NaN])('throws InvalidServingsError for a target of %p people', (people) => {
    expect(() => scaleIngredients(recipe, [], people)).toThrow(InvalidServingsError);
  });
});
