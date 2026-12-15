// SqliteRecipeRepository gives each recipe its photo from recipe_images (data version 5), when it knows the
// image host's address. Runs the real queries against recipes.db.
import { createRecipeServices } from '../../src/createRecipeServices';
import { SqliteRecipeRepository } from '../../src/data/SqliteRecipeRepository';
import type { RecipeSummary } from '../../src/domain/recipe';
import { InMemoryBookmarkRepository } from '../fakes/InMemoryBookmarkRepository';
import { InMemoryPantryRepository } from '../fakes/InMemoryPantryRepository';
import { openRecipesDbForTest } from '../support/nodeSqliteDatabase';

const BASE = 'https://images.example.com/recipes';
const repo = new SqliteRecipeRepository(openRecipesDbForTest(), BASE);
const withId = (summaries: RecipeSummary[], id: number) => summaries.find((summary) => summary.id === id);

/** Recipe 1, Spicy Sriracha Noodles: a full-size photo. */
const NOODLES_PHOTO = {
  thumbUrl: `${BASE}/1-thumb-561b06c431.webp`,
  bannerUrl: `${BASE}/1-banner-1c5e2dc0a1.webp`,
  thumbhash: 'lDkGJYRuuqkDVXhzbWR5ek9DwkMF',
};

describe('recipe photos', () => {
  it("gives a recipe's detail its photo", async () => {
    expect((await repo.getRecipe(1))?.photo).toEqual(NOODLES_PHOTO);
  });

  it('gives a thumbnail-only photo no banner (recipe 89, 20 Minute Honey Garlic Shrimp)', async () => {
    expect((await repo.getRecipe(89))?.photo).toEqual({
      thumbUrl: `${BASE}/89-thumb-8a68ea390a.webp`,
      bannerUrl: null,
      thumbhash: '1lkGDwZ/epuodXqHd3eHh2aM6TAKDsMD',
    });
  });

  it('gives a recipe without a photo none (recipe 111, Simple Macaroni and Cheese)', async () => {
    const recipe = await repo.getRecipe(111);
    expect(recipe).not.toBeNull();
    expect(recipe).not.toHaveProperty('photo');
  });

  it('gives the full recipe list a photo for each of the 796 recipes that have one', async () => {
    const summaries = await repo.listRecipeSummaries();
    expect(summaries.filter((summary) => summary.photo)).toHaveLength(796);
    expect(withId(summaries, 1)?.photo).toEqual(NOODLES_PHOTO);
  });

  it('gives recipes found by an exact ingredient their photos', async () => {
    expect(withId(await repo.findByIngredient('sriracha'), 1)?.photo).toEqual(NOODLES_PHOTO);
  });

  it('gives recipes found by part of an ingredient name their photos', async () => {
    expect(withId(await repo.findByIngredientContaining('srirach'), 1)?.photo).toEqual(NOODLES_PHOTO);
  });

  it('gives recipes found by part of an ingredient name or alias their photos', async () => {
    expect(withId(await repo.findByIngredientOrAliasContaining('srirach'), 1)?.photo).toEqual(NOODLES_PHOTO);
  });

  it('gives the recipes in a duplicate group their photos (recipe 21, Classic Tuna Melt)', async () => {
    expect(withId(await repo.findByDuplicateGroup('DUP-1 Tuna Melt'), 21)?.photo?.thumbUrl).toBe(`${BASE}/21-thumb-56ab614bba.webp`);
  });

  it('gives no recipe a photo when there is no image host', async () => {
    const withoutHost = new SqliteRecipeRepository(openRecipesDbForTest());
    expect((await withoutHost.listRecipeSummaries()).filter((summary) => 'photo' in summary)).toEqual([]);
    expect(await withoutHost.getRecipe(1)).not.toHaveProperty('photo');
  });
});

// Every list a screen shows comes through a service; none may drop the photo on the way.
describe('recipe photos through the services', () => {
  const services = createRecipeServices(repo, new InMemoryPantryRepository(), new InMemoryBookmarkRepository([{ recipeId: 1, savedOrder: 1 }]));

  it('keeps the photo in the full recipe list (Recipes tab)', async () => {
    expect(withId(await services.listAllRecipes(), 1)?.photo).toEqual(NOODLES_PHOTO);
  });

  it('keeps the photo in search results (Recipes search)', async () => {
    expect(withId(await services.searchRecipes('Sriracha Noodles'), 1)?.photo).toEqual(NOODLES_PHOTO);
  });

  it('keeps the photo when search results are put in most-ready-first order (Recipes search)', async () => {
    const pantry = new InMemoryPantryRepository({ items: [{ name: 'lo mein noodle', quantity: 8, unit: 'oz' }], seasoningsOn: [] });
    const withPantry = createRecipeServices(repo, pantry, new InMemoryBookmarkRepository());
    const ranked = await withPantry.rankRecipesForPantry(await withPantry.searchRecipes('noodle'));
    expect(withId(ranked, 1)?.photo).toEqual(NOODLES_PHOTO);
  });

  it('keeps the photo in filtered results (Filters sheet)', async () => {
    expect(withId(await services.filterRecipes({ maxActiveMinutes: 15 }), 1)?.photo).toEqual(NOODLES_PHOTO);
  });

  it('keeps the photo in pantry matches (Results)', async () => {
    const matches = await services.findRecipesFromPantry(['lo mein noodle', 'sriracha', 'egg', 'soy sauce', 'brown sugar']);
    expect(matches.find((match) => match.recipe.id === 1)?.recipe.photo).toEqual(NOODLES_PHOTO);
  });

  it("keeps the photo in a recipe's detail (Recipe detail)", async () => {
    expect((await services.getRecipeDetail(1)).recipe.photo).toEqual(NOODLES_PHOTO);
  });

  it('keeps the photo in similar recipes (Recipe detail)', async () => {
    expect(withId(await services.getSimilarRecipes(120), 21)?.photo?.thumbUrl).toBe(`${BASE}/21-thumb-56ab614bba.webp`);
  });

  it('keeps the photo in saved recipes (Bookmarks)', async () => {
    const saved = await services.listBookmarks();
    expect(saved.find((entry) => entry.recipe.id === 1)?.recipe.photo).toEqual(NOODLES_PHOTO);
  });
});
