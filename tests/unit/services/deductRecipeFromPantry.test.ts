import { RecipeNotFoundError } from '../../../src/domain/errors';
import type { PantryItem } from '../../../src/domain/pantry';
import { deductRecipeFromPantry } from '../../../src/services/deductRecipeFromPantry';
import { InMemoryRecipeRepository } from '../../fakes/InMemoryRecipeRepository';

/** Recipe 1, "Garlic Rolls": 3 cloves garlic, and 4 potato rolls (or hamburger buns). */
const recipeRepo = new InMemoryRecipeRepository(
  [
    {
      id: 1,
      name: 'Garlic Rolls',
      ingredients: [
        { lineNumber: 1, ingredient: 'garlic', quantityMin: 3, quantityMax: 3, unit: 'clove' },
        { lineNumber: 2, ingredient: 'potato roll', quantityMin: 4, quantityMax: 4, unit: 'each', substitute: 'hamburger buns' },
      ],
    },
  ],
  { 'hamburger buns': 'hamburger bun' },
);

const garlic = (quantity: number): PantryItem => ({ name: 'garlic', quantity, unit: 'clove' });
const buns = (quantity: number): PantryItem => ({ name: 'hamburger bun', quantity, unit: 'each' });
const use = (items: PantryItem[], scale = 1, recipeId = 1) =>
  deductRecipeFromPantry(recipeRepo, recipeId, scale, { items, seasoningsOn: [] });

describe('deductRecipeFromPantry', () => {
  it("takes the recipe's amounts off the pantry it is given", async () => {
    expect((await use([garlic(6)])).pantry).toEqual([garlic(3)]);
  });

  it('scales the amounts first', async () => {
    expect((await use([garlic(6), buns(12)], 2)).pantry).toEqual([buns(4)]);
  });

  it('takes a swap off the substitute the recipe names, by its pantry name', async () => {
    expect((await use([buns(12)])).pantry).toEqual([buns(8)]);
  });

  it("gives the recipe's name, for the notice", async () => {
    expect((await use([garlic(6)])).recipeName).toBe('Garlic Rolls');
  });

  it('throws RecipeNotFoundError for a recipe that is not in the data', async () => {
    await expect(use([garlic(6)], 1, 99)).rejects.toThrow(RecipeNotFoundError);
  });
});
