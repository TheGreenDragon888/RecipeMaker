import type { PantryRepository } from '../../../src/domain/PantryRepository';
import type { PantryTracking } from '../../../src/domain/pantryCatalog';
import type { RecipeSummary } from '../../../src/domain/recipe';
import type { SavedPantry } from '../../../src/domain/savedPantry';
import { rankRecipesForPantry } from '../../../src/services/rankRecipesForPantry';
import { InMemoryPantryRepository } from '../../fakes/InMemoryPantryRepository';
import { InMemoryRecipeRepository } from '../../fakes/InMemoryRecipeRepository';

const tracking: PantryTracking[] = [
  { ingredient: 'garlic', tracking: 'count', defaultUnit: 'clove' },
  { ingredient: 'onion', tracking: 'count', defaultUnit: 'each' },
  { ingredient: 'bread', tracking: 'count', defaultUnit: 'slice' },
  { ingredient: 'paprika', tracking: 'presence', defaultUnit: null },
];

const recipeRepo = new InMemoryRecipeRepository(
  [
    { id: 1, name: 'Garlic Bread', ingredients: [{ ingredient: 'garlic' }, { ingredient: 'bread' }, { ingredient: 'butter' }] },
    { id: 2, name: 'Onion Soup', ingredients: [{ ingredient: 'onion' }, { ingredient: 'garlic' }] },
    { id: 3, name: 'Paprika Rub', ingredients: [{ ingredient: 'paprika' }] },
    { id: 4, name: 'Zesty Garlic', ingredients: [{ ingredient: 'garlic' }, { ingredient: 'lemon' }, { ingredient: 'bread' }] },
    { id: 5, name: 'Chicken Rice', ingredients: [{ ingredient: 'chicken' }, { ingredient: 'rice' }] },
  ],
  {},
  tracking,
);

const pantry = (names: string[], seasoningsOn: string[] = []): PantryRepository =>
  new InMemoryPantryRepository({
    items: names.map((name) => ({ name, quantity: 1, unit: tracking.find((t) => t.ingredient === name)!.defaultUnit! })),
    seasoningsOn,
  } satisfies SavedPantry);

/** The recipes with these ids, in this order: the list a search handed over. */
async function given(...ids: number[]): Promise<RecipeSummary[]> {
  const all = await recipeRepo.listRecipeSummaries();
  return ids.map((id) => all.find((recipe) => recipe.id === id)!);
}
const names = (recipes: RecipeSummary[]) => recipes.map((recipe) => recipe.name);

describe('rankRecipesForPantry', () => {
  it('puts the recipes with the larger share of ingredients on hand first', async () => {
    const ranked = await rankRecipesForPantry(recipeRepo, pantry(['garlic', 'onion', 'bread']), await given(5, 1, 2));
    expect(names(ranked)).toEqual(['Onion Soup', 'Garlic Bread', 'Chicken Rice']);
  });

  it('keeps the order it was given for recipes that tie', async () => {
    const ranked = await rankRecipesForPantry(recipeRepo, pantry(['garlic', 'bread']), await given(4, 1));
    expect(names(ranked)).toEqual(['Zesty Garlic', 'Garlic Bread']);
  });

  it('counts the seasonings that are on as on hand', async () => {
    const ranked = await rankRecipesForPantry(recipeRepo, pantry(['garlic'], ['paprika']), await given(2, 3));
    expect(names(ranked)).toEqual(['Paprika Rub', 'Onion Soup']);
  });

  it('keeps the order it was given when nothing is saved in the pantry', async () => {
    const ranked = await rankRecipesForPantry(recipeRepo, new InMemoryPantryRepository(), await given(5, 1, 2));
    expect(names(ranked)).toEqual(['Chicken Rice', 'Garlic Bread', 'Onion Soup']);
  });

  it('hands back the recipes it was given, photos and all', async () => {
    const recipes = await given(5, 1, 2);
    const ranked = await rankRecipesForPantry(recipeRepo, pantry(['garlic', 'onion']), recipes);
    expect(ranked.every((recipe) => recipes.includes(recipe))).toBe(true);
  });

  it('fails when the saved pantry cannot be read', async () => {
    const broken: PantryRepository = { load: () => Promise.reject(new Error('corrupt')), save: jest.fn() };
    await expect(rankRecipesForPantry(recipeRepo, broken, await given(1))).rejects.toThrow('corrupt');
  });
});
