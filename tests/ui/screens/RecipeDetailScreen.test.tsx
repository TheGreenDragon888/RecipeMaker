import React from 'react';
import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import type { RecipeServices } from '../../../src/createRecipeServices';
import { RecipeNotFoundError } from '../../../src/domain/errors';
import type { PantryCheck } from '../../../src/domain/pantryCheck';
import type { RecipeIngredient, RecipeSummary } from '../../../src/domain/recipe';
import type { RecipeReadiness } from '../../../src/domain/recipeReadiness';
import type { RecipeDetail } from '../../../src/services/getRecipeDetail';
import { formatIngredientLine } from '../../../src/ui/format/ingredientLine';
import { RecipeDetailScreen } from '../../../src/ui/screens/RecipeDetailScreen';
import { makeIngredient, makeRecipe } from '../../fakes/InMemoryRecipeRepository';
import { colors, fonts } from '../../../src/ui/theme';
import {
  isLoading,
  layoutBoxOf,
  recipeCardNames,
  recipeCards,
  shownIcons,
  shownPhotos,
  shownText,
  styleOf,
} from '../../support/screen';

const sloppyJoes = makeRecipe({
  id: 7,
  name: 'Sloppy Joes',
  activeTimeMinutes: 15,
  totalTimeMinutes: 60,
  servingsMin: 3,
  servingsMax: 4,
  sourceSite: 'Budget Bytes',
  sourceUrl: 'https://www.budgetbytes.com/sloppy-joes/',
  steps: ['Brown the beef.', 'Stir in the sauce.'],
});
const garlic = makeIngredient({ lineNumber: 1, ingredient: 'garlic', quantityMin: 3, quantityMax: 3, unit: 'clove', preparation: 'minced' });
const soySauce = makeIngredient({ lineNumber: 2, component: 'stir fry sauce', ingredient: 'soy sauce', quantityMin: 2, quantityMax: 2, unit: 'tbsp' });
const detail: RecipeDetail = { recipe: sloppyJoes, ingredients: [garlic, soySauce], seasonings: [] };

const otherSloppyJoes: RecipeSummary = {
  id: 8,
  name: "Sloppy Joe's",
  totalTimeMinutes: 30,
  activeTimeMinutes: 30,
  servingsMin: 4,
  servingsMax: 4,
};

/** Garlic is on hand (6 cloves); the soy sauce is missing. */
const gotGarlicNotSoy = new Map<number, PantryCheck>([
  [1, { status: 'have', have: { amount: 6, unit: 'clove', approximate: false } }],
  [2, { status: 'missing' }],
]);

/**
 * By default recipe 7 loads with two ingredient lines, it has no similar recipes, and there is no saved pantry
 * to check it against.
 */
async function setup({
  recipeId = 7,
  getRecipeDetail = jest.fn().mockResolvedValue(detail),
  getSimilarRecipes = jest.fn().mockResolvedValue([]),
  checkRecipeAgainstPantry = jest.fn().mockResolvedValue(null),
  openLink = jest.fn().mockResolvedValue(undefined),
  listBookmarkIds = jest.fn().mockResolvedValue([]),
  addBookmark = jest.fn().mockResolvedValue(undefined),
  removeBookmark = jest.fn().mockResolvedValue(undefined),
  checkRecipesReadiness = jest.fn().mockResolvedValue(null),
}: {
  recipeId?: number | null;
  getRecipeDetail?: jest.Mock;
  getSimilarRecipes?: jest.Mock;
  checkRecipeAgainstPantry?: jest.Mock;
  openLink?: jest.Mock;
  listBookmarkIds?: jest.Mock;
  addBookmark?: jest.Mock;
  removeBookmark?: jest.Mock;
  checkRecipesReadiness?: jest.Mock;
} = {}) {
  const services = {
    getRecipeDetail,
    getSimilarRecipes,
    checkRecipeAgainstPantry,
    listBookmarkIds,
    addBookmark,
    removeBookmark,
    checkRecipesReadiness,
  } as unknown as RecipeServices;
  const onOpenRecipe = jest.fn();
  const onBack = jest.fn();
  const onReturnToPantry = jest.fn();
  const onUseIngredients = jest.fn();
  const detailFor = (id: number | null) => (
    <RecipeDetailScreen
      services={services}
      recipeId={id}
      onOpenRecipe={onOpenRecipe}
      onBack={onBack}
      onReturnToPantry={onReturnToPantry}
      onUseIngredients={onUseIngredients}
      openLink={openLink}
    />
  );
  await render(detailFor(recipeId));
  /** Re-renders the screen for a different recipe id. */
  const showRecipe = (id: number) => screen.rerender(detailFor(id));
  return {
    getRecipeDetail,
    getSimilarRecipes,
    checkRecipeAgainstPantry,
    openLink,
    addBookmark,
    removeBookmark,
    onOpenRecipe,
    onBack,
    onReturnToPantry,
    onUseIngredients,
    showRecipe,
  };
}

describe('RecipeDetailScreen photo', () => {
  const photo = {
    thumbUrl: 'https://images.example.com/recipes/7-thumb-0123456789.webp',
    bannerUrl: 'https://images.example.com/recipes/7-banner-9876543210.webp',
    thumbhash: 'lDkGJYRuuqkDVXhzbWR5ek9DwkMF',
  };
  const showWith = (recipePhoto: typeof photo | { thumbUrl: string; bannerUrl: null; thumbhash: string }) =>
    setup({ getRecipeDetail: jest.fn().mockResolvedValue({ ...detail, recipe: { ...sloppyJoes, photo: recipePhoto } }) });
  const credit = 'Photo: Budget Bytes';
  const failToLoad = async () => fireEvent(shownPhotos()[0].element, 'error', { nativeEvent: { error: 'offline' } });

  it("shows the recipe's large photo on the banner", async () => {
    await showWith(photo);
    expect(shownPhotos().map(({ uri }) => uri)).toEqual([photo.bannerUrl]);
  });

  it("shows the photo's blurred stand-in while it loads", async () => {
    await showWith(photo);
    expect(shownPhotos()[0].placeholder).toBe(`thumbhash:/${photo.thumbhash}`);
  });

  it('credits the site the photo came from', async () => {
    await showWith(photo);
    expect(shownText()).toContain(credit);
  });

  it('keeps the back button over the photo, where it can be tapped', async () => {
    await showWith(photo);
    const drawn = screen.container.queryAll((node) => typeof node.type === 'string');
    expect(drawn.indexOf(shownPhotos()[0].element)).toBeLessThan(drawn.indexOf(backButton()));
  });

  it('keeps the tinted banner for a recipe whose photo is only big enough for its card', async () => {
    await showWith({ ...photo, bannerUrl: null });
    expect([shownPhotos(), shownText().includes(credit), shownIcons()[0]]).toEqual([[], false, 'utensils']);
  });

  it('keeps the tinted banner for a recipe with no photo', async () => {
    await setup();
    expect([shownPhotos(), shownIcons()[0]]).toEqual([[], 'utensils']);
  });

  it('goes back to the tinted banner, without the credit, when the photo cannot load', async () => {
    await showWith(photo);
    await failToLoad();
    expect([shownPhotos(), shownText().includes(credit), shownIcons()[0]]).toEqual([[], false, 'utensils']);
  });

  it('shows the small photos of similar recipes on their cards', async () => {
    await setup({ getSimilarRecipes: jest.fn().mockResolvedValue([{ ...otherSloppyJoes, photo: { ...photo, bannerUrl: null } }]) });
    expect(shownPhotos(recipeCards()[0]).map(({ uri }) => uri)).toEqual([photo.thumbUrl]);
  });
});

describe('RecipeDetailScreen bookmark button', () => {
  const save = () => screen.getByRole('button', { name: 'Save Sloppy Joes' });

  it('saves the recipe when its bookmark button is tapped', async () => {
    const { addBookmark } = await setup();
    await fireEvent.press(save());
    expect(addBookmark).toHaveBeenCalledWith(7);
  });

  it('shows the recipe as saved after the tap', async () => {
    await setup();
    await fireEvent.press(save());
    expect(screen.getByRole('button', { name: 'Remove Sloppy Joes from bookmarks' })).toBeOnTheScreen();
  });

  it('removes a saved recipe', async () => {
    const { removeBookmark } = await setup({ listBookmarkIds: jest.fn().mockResolvedValue([7]) });
    await fireEvent.press(screen.getByRole('button', { name: 'Remove Sloppy Joes from bookmarks' }));
    expect(removeBookmark).toHaveBeenCalledWith(7);
  });

  it('sits beside Return to Pantry', async () => {
    await setup();
    expect(layoutBoxOf(save()).parent).toBe(layoutBoxOf(screen.getByRole('button', { name: 'Return to Pantry' })).parent);
  });

  it('is not offered until the recipe has loaded', async () => {
    await setup({ getRecipeDetail: jest.fn(() => new Promise(() => {})) });
    expect(screen.queryByRole('button', { name: /^Save / })).toBeNull();
  });

  it('is not offered when the saved recipes cannot load', async () => {
    await setup({ listBookmarkIds: jest.fn().mockRejectedValue(new Error('corrupt')) });
    expect(screen.queryByRole('button', { name: 'Save Sloppy Joes' })).toBeNull();
  });

  it('says so when the bookmark cannot be saved', async () => {
    await setup({ addBookmark: jest.fn().mockRejectedValue(new Error('full')) });
    await fireEvent.press(save());
    expect(screen.getByRole('alert')).toHaveTextContent("Couldn't update your bookmark.");
  });

  it('leaves the similar recipes without bookmark buttons', async () => {
    await setup({ getSimilarRecipes: jest.fn().mockResolvedValue([otherSloppyJoes]) });
    expect(screen.queryByRole('button', { name: "Save Sloppy Joe's" })).toBeNull();
  });
});

describe('RecipeDetailScreen similar recipe readiness', () => {
  const ready: RecipeReadiness = { status: 'ready', onHandCount: 4, neededCount: 4, toBuy: [], swaps: [] };
  const similar = () => jest.fn().mockResolvedValue([otherSloppyJoes]);
  const settle = () => act(async () => {});

  it("shows a similar recipe's status", async () => {
    await setup({ getSimilarRecipes: similar(), checkRecipesReadiness: jest.fn().mockResolvedValue(new Map([[8, ready]])) });
    await settle();
    expect(shownText()).toEqual(expect.arrayContaining(['Ready to cook', '4/4 ingredients on hand']));
  });

  it('checks only the similar recipes', async () => {
    const checkRecipesReadiness = jest.fn().mockResolvedValue(new Map([[8, ready]]));
    await setup({ getSimilarRecipes: similar(), checkRecipesReadiness });
    await settle();
    expect(checkRecipesReadiness.mock.calls).toEqual([[[8]]]);
  });

  it('checks nothing when there are no similar recipes', async () => {
    const checkRecipesReadiness = jest.fn().mockResolvedValue(new Map());
    await setup({ checkRecipesReadiness });
    await settle();
    expect(checkRecipesReadiness).not.toHaveBeenCalled();
  });

  it('shows a plain card when the pantry cannot be checked', async () => {
    await setup({ getSimilarRecipes: similar(), checkRecipesReadiness: jest.fn().mockRejectedValue(new Error('corrupt')) });
    await settle();
    expect(recipeCardNames()).toContain("Sloppy Joe's");
  });

  it('adds no message when the pantry cannot be checked', async () => {
    await setup({ getSimilarRecipes: similar(), checkRecipesReadiness: jest.fn().mockRejectedValue(new Error('corrupt')) });
    await settle();
    expect(shownText()).not.toContain("Couldn't check your pantry.");
  });
});

/** A promise the test resolves or rejects later, to control when a service reply arrives. */
function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<T>((res, rej) => { resolve = res; reject = rej; });
  return { promise, resolve, reject };
}

const startsWith = (prefix: string) => shownText().some((text) => text.startsWith(prefix));
const backButton = () => screen.getByRole('button', { name: 'Back to recipes' });
const returnToPantry = () => screen.getByRole('button', { name: 'Return to Pantry' });

describe('RecipeDetailScreen', () => {
  describe('loading', () => {
    it('loads the recipe with its id', async () => {
      const { getRecipeDetail } = await setup({ recipeId: 7 });
      expect(getRecipeDetail).toHaveBeenCalledWith(7);
    });

    it('shows a loading indicator while the recipe loads', async () => {
      await setup({ getRecipeDetail: jest.fn().mockReturnValue(deferred().promise) });
      expect(isLoading()).toBe(true);
    });

    it('hides the loading indicator once the recipe arrives', async () => {
      await setup();
      expect(isLoading()).toBe(false);
    });

    it('ignores a recipe that arrives after the id changed', async () => {
      const forSeven = deferred<RecipeDetail>();
      const forEight = deferred<RecipeDetail>();
      const getRecipeDetail = jest.fn().mockReturnValueOnce(forSeven.promise).mockReturnValueOnce(forEight.promise);
      const { showRecipe } = await setup({ recipeId: 7, getRecipeDetail });
      await showRecipe(8);

      await act(async () => forEight.resolve({ recipe: makeRecipe({ ...otherSloppyJoes }), ingredients: [], seasonings: [] }));
      await act(async () => forSeven.resolve(detail));

      expect(shownText()).not.toContain('Sloppy Joes');
    });
  });

  describe('recipe', () => {
    it('shows the recipe name', async () => {
      await setup();
      expect(shownText()).toContain('Sloppy Joes');
    });

    it('shows the cooking times', async () => {
      await setup();
      expect(shownText()).toContain('Hands-on 15 min · Ready in 1 hr');
    });

    it('shows the number of servings', async () => {
      await setup();
      expect(shownText()).toContain('Serves 3–4');
    });

    it('shows what the recipe makes when the source gives a yield', async () => {
      const tacos = makeRecipe({ id: 7, yieldQuantity: 24, yieldUnit: 'piece' });
      await setup({ getRecipeDetail: jest.fn().mockResolvedValue({ recipe: tacos, ingredients: [] }) });
      expect(shownText()).toContain('Makes 24 pieces');
    });

    it('leaves out the yield when the source gives none', async () => {
      await setup();
      expect(startsWith('Makes ')).toBe(false);
    });

    it('shows each ingredient as a readable line', async () => {
      await setup();
      expect(shownText()).toEqual(expect.arrayContaining(['3 cloves garlic, minced', '2 tbsp soy sauce']));
    });

    it("shows a heading above a sub-recipe's ingredients", async () => {
      await setup();
      expect(shownText()).toContain('For the stir fry sauce');
    });

    describe('against the pantry', () => {
      const withChecks = (checks: Map<number, PantryCheck> | null = gotGarlicNotSoy) =>
        setup({ checkRecipeAgainstPantry: jest.fn().mockResolvedValue(checks) });
      const PANTRY_ICONS = ['check', 'swap', 'minus', 'close'];
      const pantryIcons = () => shownIcons().filter((icon) => PANTRY_ICONS.includes(icon));

      it('checks the recipe it shows against the saved pantry', async () => {
        const { checkRecipeAgainstPantry } = await setup({ recipeId: 7 });
        expect(checkRecipeAgainstPantry).toHaveBeenCalledWith(7, 1);
      });

      it('marks each ingredient with how it compares to the pantry', async () => {
        await withChecks();
        expect(screen.getByLabelText('3 cloves garlic, minced. In your pantry, have 6 cloves')).toBeTruthy();
        expect(screen.getByLabelText('2 tbsp soy sauce. Not in your pantry')).toBeTruthy();
      });

      it('draws each ingredient its circle, in order', async () => {
        await withChecks();
        // The legend's chips come first, then one circle per line.
        expect(pantryIcons().slice(-2)).toEqual(['check', 'close']);
      });

      it('shows a legend of the circles its ingredients use, under the heading', async () => {
        await withChecks();
        const text = shownText();
        // The heading's row ends with the scale buttons; the legend comes straight after it.
        expect(text.slice(text.indexOf('4×') + 1, text.indexOf('4×') + 3)).toEqual(['Have', 'Missing']);
      });

      it('shows no circles or legend when there is no pantry to compare with', async () => {
        await withChecks(null);
        expect([pantryIcons(), shownText().filter((t) => t === 'Have' || t === 'Missing')]).toEqual([[], []]);
      });

      it('still shows the ingredients, without circles, when the pantry check fails', async () => {
        await setup({ checkRecipeAgainstPantry: jest.fn().mockRejectedValue(new Error('user.db is locked')) });
        expect(shownText()).toEqual(expect.arrayContaining(['3 cloves garlic, minced', '2 tbsp soy sauce']));
        expect(pantryIcons()).toEqual([]);
      });

      it('ignores a pantry check that arrives after the id changed', async () => {
        const forSeven = deferred<Map<number, PantryCheck> | null>();
        const checkRecipeAgainstPantry = jest.fn().mockReturnValueOnce(forSeven.promise).mockResolvedValueOnce(null);
        const getRecipeDetail = jest.fn().mockResolvedValue(detail);
        const { showRecipe } = await setup({ recipeId: 7, getRecipeDetail, checkRecipeAgainstPantry });
        await showRecipe(8);

        await act(async () => forSeven.resolve(gotGarlicNotSoy));

        expect(pantryIcons()).toEqual([]);
      });
    });

    describe('order', () => {
      // Listed in the recipe as rice, carrot, paprika, onion; paprika is a seasoning.
      const rice = makeIngredient({ lineNumber: 1, ingredient: 'rice', quantityMin: 1, quantityMax: 1, unit: 'cup' });
      const carrot = makeIngredient({ lineNumber: 2, ingredient: 'carrot', quantityMin: 2, quantityMax: 2, unit: 'each' });
      const paprika = makeIngredient({ lineNumber: 3, ingredient: 'paprika', quantityMin: 1, quantityMax: 1, unit: 'tsp' });
      const onion = makeIngredient({ lineNumber: 4, ingredient: 'onion', quantityMin: 1, quantityMax: 1, unit: 'each', substitute: 'shallot' });
      const mixed: RecipeDetail = { recipe: sloppyJoes, ingredients: [rice, carrot, paprika, onion], seasonings: ['paprika'] };
      const lineTexts = (lines: RecipeIngredient[]) => lines.map(formatIngredientLine);
      /** The ingredient lines on screen, top to bottom. */
      const shownLines = (of: RecipeIngredient[]) => shownText().filter((text) => lineTexts(of).includes(text));

      it('lists what you have first, then swaps, then what is missing', async () => {
        const checks = new Map<number, PantryCheck>([
          [1, { status: 'missing' }],
          [2, { status: 'have', have: null }],
          [3, { status: 'have', have: null }],
          [4, { status: 'swap', substitute: 'shallot', have: null }],
        ]);
        await setup({
          getRecipeDetail: jest.fn().mockResolvedValue(mixed),
          checkRecipeAgainstPantry: jest.fn().mockResolvedValue(checks),
        });
        expect(shownLines(mixed.ingredients)).toEqual(lineTexts([paprika, carrot, onion, rice]));
      });

      it('lists seasonings first, then A to Z, when there is no pantry to compare with', async () => {
        await setup({ getRecipeDetail: jest.fn().mockResolvedValue(mixed) });
        expect(shownLines(mixed.ingredients)).toEqual(lineTexts([paprika, carrot, onion, rice]));
      });

      it('sorts each group on its own, under its heading', async () => {
        const vinegar = makeIngredient({ lineNumber: 3, component: 'stir fry sauce', ingredient: 'vinegar', quantityMin: 1, quantityMax: 1, unit: 'tbsp' });
        const grouped: RecipeDetail = { recipe: sloppyJoes, ingredients: [garlic, soySauce, vinegar, rice], seasonings: [] };
        await setup({ getRecipeDetail: jest.fn().mockResolvedValue(grouped) });
        const text = shownText();
        const shown = text.filter((t) => t === 'For the stir fry sauce' || lineTexts(grouped.ingredients).includes(t));
        expect(shown).toEqual([...lineTexts([garlic, rice]), 'For the stir fry sauce', ...lineTexts([soySauce, vinegar])]);
      });
    });

    it('shows no sub-heading when every ingredient is in the main recipe', async () => {
      await setup({
        getRecipeDetail: jest.fn().mockResolvedValue({ recipe: sloppyJoes, ingredients: [garlic] }),
      });
      expect(startsWith('For the ')).toBe(false);
    });

    it('shows the steps in order, numbered from 1', async () => {
      await setup();
      // Each step shows its number, then its text.
      const text = shownText();
      const steps = ['Brown the beef.', 'Stir in the sauce.'].map((step) => [text[text.indexOf(step) - 1], step]);
      expect(steps).toEqual([['1', 'Brown the beef.'], ['2', 'Stir in the sauce.']]);
      expect(text.indexOf('Brown the beef.')).toBeLessThan(text.indexOf('Stir in the sauce.'));
    });

    it('draws a clock beside the times and people beside the servings', async () => {
      await setup();
      expect(shownIcons()).toEqual(expect.arrayContaining(['clock', 'people']));
    });

    it('shows a "Source" heading above where the recipe comes from', async () => {
      await setup();
      expect(shownText()).toContain('Source');
    });

    it('shows where the recipe comes from', async () => {
      await setup();
      expect(shownText()).toContain('Budget Bytes');
    });

    it('opens the original recipe when its link is pressed', async () => {
      const { openLink } = await setup();
      await fireEvent.press(screen.getByRole('link'));
      expect(openLink).toHaveBeenCalledWith('https://www.budgetbytes.com/sloppy-joes/');
    });

    it('says when the original recipe cannot be opened', async () => {
      await setup({ openLink: jest.fn().mockRejectedValue(new Error('no browser')) });
      await fireEvent.press(screen.getByRole('link'));
      expect(shownText()).toContain("Couldn't open the original recipe.");
    });
  });

  describe('navigation', () => {
    it('goes back when the back button is pressed', async () => {
      const { onBack } = await setup();
      await fireEvent.press(backButton());
      expect(onBack).toHaveBeenCalledTimes(1);
    });

    it('puts the back button on the recipe banner', async () => {
      await setup();
      // Over the banner, the back button has the see-through fill (see BackButton's tests).
      expect(styleOf(backButton()).backgroundColor).toBe(colors.surfaceTranslucent);
    });

    it('draws a utensils icon on the recipe banner', async () => {
      await setup();
      expect(shownIcons()).toContain('utensils');
    });

    it('still offers the back button while the recipe loads', async () => {
      await setup({ getRecipeDetail: jest.fn().mockReturnValue(deferred().promise) });
      expect(screen.getAllByRole('button', { name: 'Back to recipes' })).toHaveLength(1);
    });

    it('labels the back button for screen readers', async () => {
      await setup();
      expect(backButton()).toHaveAccessibleName('Back to recipes');
    });

    it('returns to the pantry when Return to Pantry is pressed', async () => {
      const { onReturnToPantry } = await setup();
      await fireEvent.press(returnToPantry());
      expect(onReturnToPantry).toHaveBeenCalledTimes(1);
    });
  });

  describe('similar recipes', () => {
    it('asks for recipes similar to this one', async () => {
      const { getSimilarRecipes } = await setup({ recipeId: 7 });
      expect(getSimilarRecipes).toHaveBeenCalledWith(7);
    });

    it('shows a "Similar recipes" heading when there are similar recipes', async () => {
      await setup({ getSimilarRecipes: jest.fn().mockResolvedValue([otherSloppyJoes]) });
      expect(shownText()).toContain('Similar recipes');
    });

    it('shows a card for each similar recipe', async () => {
      await setup({ getSimilarRecipes: jest.fn().mockResolvedValue([otherSloppyJoes]) });
      expect(recipeCardNames()).toEqual([otherSloppyJoes.name]);
    });

    it('opens a similar recipe when its card is pressed', async () => {
      const { onOpenRecipe } = await setup({ getSimilarRecipes: jest.fn().mockResolvedValue([otherSloppyJoes]) });
      await fireEvent.press(recipeCards()[0]);
      expect(onOpenRecipe).toHaveBeenCalledWith(8);
    });

    it('hides the section when there are no similar recipes', async () => {
      await setup({ getSimilarRecipes: jest.fn().mockResolvedValue([]) });
      expect(shownText()).not.toContain('Similar recipes');
    });

    it('hides the section when similar recipes fail to load', async () => {
      await setup({ getSimilarRecipes: jest.fn().mockRejectedValue(new Error('database busy')) });
      expect(shownText()).not.toContain('Similar recipes');
    });

    it('still shows the recipe when similar recipes fail to load', async () => {
      await setup({ getSimilarRecipes: jest.fn().mockRejectedValue(new Error('database busy')) });
      expect(shownText()).toContain('Sloppy Joes');
    });
  });

  describe('problems', () => {
    it('shows "Recipe not found" when the recipe does not exist', async () => {
      await setup({ getRecipeDetail: jest.fn().mockRejectedValue(new RecipeNotFoundError(7)) });
      expect(shownText()).toContain('Recipe not found.');
    });

    it('shows an error message when the recipe fails to load', async () => {
      await setup({ getRecipeDetail: jest.fn().mockRejectedValue(new Error('database busy')) });
      expect(shownText()).toContain("Couldn't load this recipe.");
    });

    it('shows "Recipe not found" when there is no recipe id', async () => {
      await setup({ recipeId: null });
      expect(shownText()).toContain('Recipe not found.');
    });

    it('does not ask for a recipe when there is no recipe id', async () => {
      const { getRecipeDetail, getSimilarRecipes } = await setup({ recipeId: null });
      expect([getRecipeDetail.mock.calls, getSimilarRecipes.mock.calls]).toEqual([[], []]);
    });

    it('still offers Return to Pantry when the recipe is not found', async () => {
      const { onReturnToPantry } = await setup({ recipeId: null });
      await fireEvent.press(returnToPantry());
      expect(onReturnToPantry).toHaveBeenCalledTimes(1);
    });
  });
});

describe('RecipeDetailScreen scale buttons', () => {
  const scaleButton = (name: string) => screen.getByRole('button', { name });
  const selectedScale = () =>
    ['Quarter amounts', 'Half amounts', 'Amounts as written', 'Double amounts', 'Quadruple amounts'].filter(
      (name) => scaleButton(name).props.accessibilityState.selected,
    );
  const PANTRY_ICONS = ['check', 'swap', 'minus', 'close'];
  const pantryIcons = () => shownIcons().filter((icon) => PANTRY_ICONS.includes(icon));
  /** At 2× the 3 cloves of garlic become 6, more than the 5 on hand; the soy sauce is missing either way. */
  const checksAt = (scale: number) =>
    new Map<number, PantryCheck>([
      [
        1,
        scale === 2
          ? {
              status: 'notEnough',
              have: { amount: 5, unit: 'clove', approximate: false },
              short: { amount: 1, unit: 'clove', approximate: false },
            }
          : { status: 'have', have: { amount: 5, unit: 'clove', approximate: false } },
      ],
      [2, { status: 'missing' }],
    ]);
  const checkByScale = () => jest.fn((_id: number, scale = 1) => Promise.resolve(checksAt(scale)));

  it('opens with the amounts as written', async () => {
    await setup();
    expect(selectedScale()).toEqual(['Amounts as written']);
  });

  it('sits in a row with the Ingredients heading', async () => {
    await setup();
    const row = screen.getByText('Ingredients').parent!;
    expect(styleOf(row).flexDirection).toBe('row');
    expect(within(row).getAllByRole('button')).toHaveLength(5);
  });

  it('marks the scale tapped as selected', async () => {
    await setup();
    await fireEvent.press(scaleButton('Double amounts'));
    expect(selectedScale()).toEqual(['Double amounts']);
  });

  it('multiplies the ingredient amounts', async () => {
    await setup();
    await fireEvent.press(scaleButton('Double amounts'));
    expect(shownText()).toEqual(expect.arrayContaining(['6 cloves garlic, minced', '4 tbsp soy sauce']));
  });

  it('shows the amounts as written again at 1×', async () => {
    await setup();
    await fireEvent.press(scaleButton('Double amounts'));
    await fireEvent.press(scaleButton('Amounts as written'));
    expect(shownText()).toEqual(expect.arrayContaining(['3 cloves garlic, minced', '2 tbsp soy sauce']));
  });

  it('multiplies the servings', async () => {
    await setup();
    await fireEvent.press(scaleButton('Double amounts'));
    expect(shownText()).toContain('Serves 6–8');
  });

  it('rounds the servings to whole people', async () => {
    await setup();
    await fireEvent.press(scaleButton('Quarter amounts'));
    expect(shownText()).toContain('Serves 1');
  });

  it('multiplies what the recipe makes', async () => {
    const tacos = makeRecipe({ id: 7, yieldQuantity: 24, yieldUnit: 'piece' });
    await setup({ getRecipeDetail: jest.fn().mockResolvedValue({ recipe: tacos, ingredients: [], seasonings: [] }) });
    await fireEvent.press(scaleButton('Quarter amounts'));
    expect(shownText()).toContain('Makes 6 pieces');
  });

  it('multiplies the amounts in the steps, in bold', async () => {
    const soup = makeRecipe({ id: 7, steps: ['Add 3 cups water.'] });
    await setup({ getRecipeDetail: jest.fn().mockResolvedValue({ recipe: soup, ingredients: [], seasonings: [] }) });
    await fireEvent.press(scaleButton('Double amounts'));
    expect(screen.getByText('Add 6 cups water.')).toBeTruthy();
    expect(styleOf(screen.getByText('6 cups')).fontFamily).toBe(fonts.bold);
  });

  it('checks the pantry against the scaled amounts', async () => {
    const { checkRecipeAgainstPantry } = await setup();
    await fireEvent.press(scaleButton('Double amounts'));
    expect(checkRecipeAgainstPantry).toHaveBeenLastCalledWith(7, 2);
  });

  it('shows the check made at the new scale', async () => {
    await setup({ checkRecipeAgainstPantry: checkByScale() });
    await fireEvent.press(scaleButton('Double amounts'));
    expect(pantryIcons()).toContain('minus');
  });

  it('lists a line again by its new check, so one that runs short moves below what you have', async () => {
    const onion = makeIngredient({ lineNumber: 3, ingredient: 'onion', quantityMin: 1, quantityMax: 1, unit: 'each' });
    const withOnion: RecipeDetail = { recipe: sloppyJoes, ingredients: [garlic, onion], seasonings: [] };
    const onHand = { status: 'have' as const, have: null };
    const checks = jest.fn((_id: number, scale = 1) =>
      Promise.resolve(new Map<number, PantryCheck>([[1, checksAt(scale).get(1)!], [3, onHand]])),
    );
    await setup({ getRecipeDetail: jest.fn().mockResolvedValue(withOnion), checkRecipeAgainstPantry: checks });
    await fireEvent.press(scaleButton('Double amounts'));
    const lines = shownText().filter((text) => text === '6 cloves garlic, minced' || text === '2 onions');
    expect(lines).toEqual(['2 onions', '6 cloves garlic, minced']);
  });

  it('keeps the circles while the check at the new scale loads', async () => {
    const atTwo = deferred<Map<number, PantryCheck> | null>();
    const checkRecipeAgainstPantry = jest.fn().mockResolvedValueOnce(checksAt(1)).mockReturnValueOnce(atTwo.promise);
    await setup({ checkRecipeAgainstPantry });
    await fireEvent.press(scaleButton('Double amounts'));
    expect(pantryIcons().slice(-2)).toEqual(['check', 'close']);
  });

  it('ignores a check for an earlier scale that arrives late', async () => {
    const atTwo = deferred<Map<number, PantryCheck> | null>();
    const checkRecipeAgainstPantry = jest
      .fn()
      .mockResolvedValueOnce(checksAt(1))
      .mockReturnValueOnce(atTwo.promise)
      .mockResolvedValueOnce(checksAt(4));
    await setup({ checkRecipeAgainstPantry });
    await fireEvent.press(scaleButton('Double amounts'));
    await fireEvent.press(scaleButton('Quadruple amounts'));

    await act(async () => atTwo.resolve(checksAt(2)));

    expect(pantryIcons()).not.toContain('minus');
  });

  it('opens a different recipe with its amounts as written', async () => {
    const { showRecipe } = await setup();
    await fireEvent.press(scaleButton('Double amounts'));
    await showRecipe(8);
    expect(selectedScale()).toEqual(['Amounts as written']);
  });
});

describe('RecipeDetailScreen footer', () => {
  const useIngredients = () => screen.getByRole('button', { name: 'Use Ingredients' });
  const isDisabled = () => useIngredients().props.accessibilityState.disabled;
  /** Garlic is on hand; the soy sauce is missing. */
  const withGarlic = () => setup({ checkRecipeAgainstPantry: jest.fn().mockResolvedValue(gotGarlicNotSoy) });

  it('offers Use Ingredients after Return to Pantry, as on the board', async () => {
    await withGarlic();
    const text = shownText();
    expect(text.indexOf('Return to Pantry')).toBeLessThan(text.indexOf('Use Ingredients'));
  });

  it('outlines Return to Pantry and fills Use Ingredients', async () => {
    await withGarlic();
    expect([styleOf(returnToPantry()).backgroundColor, styleOf(useIngredients()).backgroundColor]).toEqual([
      colors.surface,
      colors.accent,
    ]);
  });

  it('keeps the bookmark button in the same row', async () => {
    await withGarlic();
    expect(layoutBoxOf(useIngredients()).parent).toBe(layoutBoxOf(screen.getByRole('button', { name: 'Save Sloppy Joes' })).parent);
  });

  it('tells a screen reader what Use Ingredients does', async () => {
    await withGarlic();
    expect(useIngredients().props.accessibilityHint).toBe('Returns to the Pantry and takes these amounts out of it');
  });

  it('uses the ingredients at the scale shown', async () => {
    const { onUseIngredients } = await withGarlic();
    await fireEvent.press(screen.getByRole('button', { name: 'Double amounts' }));
    await fireEvent.press(useIngredients());
    expect(onUseIngredients).toHaveBeenCalledWith(7, 2);
  });

  it('can use the ingredients when the pantry has some of them', async () => {
    await withGarlic();
    expect(isDisabled()).toBe(false);
  });

  it('greys out Use Ingredients when there is no pantry to take from', async () => {
    await setup();
    expect(isDisabled()).toBe(true);
  });

  it('greys out Use Ingredients when the pantry has none of the ingredients', async () => {
    const nothing = new Map<number, PantryCheck>([[1, { status: 'missing' }], [2, { status: 'missing' }]]);
    await setup({ checkRecipeAgainstPantry: jest.fn().mockResolvedValue(nothing) });
    expect(isDisabled()).toBe(true);
  });

  it('greys out Use Ingredients while the recipe loads', async () => {
    await setup({ getRecipeDetail: jest.fn(() => new Promise(() => {})) });
    expect(isDisabled()).toBe(true);
  });
});
