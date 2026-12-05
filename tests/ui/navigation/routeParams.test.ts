import {
  CLEARED_PANTRY_USE_PARAMS,
  pantryFromParam,
  pantryToParam,
  pantryUseFromParams,
  pantryUseParams,
  recipeHref,
  recipeIdFromParam,
} from '../../../src/ui/navigation/routeParams';

describe('pantryToParam and pantryFromParam', () => {
  it('round-trips a pantry list', () => {
    const pantry = ['tomato', 'green onion', 'jalapeño'];
    expect(pantryFromParam(pantryToParam(pantry))).toEqual(pantry);
  });

  it('round-trips names that contain commas', () => {
    const pantry = ['salt, kosher', 'olive oil'];
    expect(pantryFromParam(pantryToParam(pantry))).toEqual(pantry);
  });
});

describe('pantryFromParam', () => {
  it('returns an empty list when the param is missing', () => {
    expect(pantryFromParam(undefined)).toEqual([]);
  });

  it('returns an empty list when the param is repeated', () => {
    expect(pantryFromParam(['["tomato"]', '["egg"]'])).toEqual([]);
  });

  it('returns an empty list when the param is not valid JSON', () => {
    expect(pantryFromParam('["tomato"')).toEqual([]);
  });

  it('returns an empty list when the JSON is not a list', () => {
    expect(pantryFromParam('"tomato"')).toEqual([]);
  });

  it('returns an empty list when the list holds something other than text', () => {
    expect(pantryFromParam('["tomato", 3]')).toEqual([]);
  });
});

describe('recipeIdFromParam', () => {
  it('reads a whole-number id', () => {
    expect(recipeIdFromParam('42')).toBe(42);
  });

  it('returns null when the param is missing', () => {
    expect(recipeIdFromParam(undefined)).toBeNull();
  });

  it('returns null when the param is repeated', () => {
    expect(recipeIdFromParam(['1', '2'])).toBeNull();
  });

  it.each(['', 'abc', '4.5', '-3', ' 42'])('returns null for %p', (value) => {
    expect(recipeIdFromParam(value)).toBeNull();
  });
});

describe('recipeHref', () => {
  it('links to the recipe route with the id as a string', () => {
    expect(recipeHref(42)).toEqual({ pathname: '/recipe/[id]', params: { id: '42' } });
  });

  it('round-trips the id through recipeIdFromParam', () => {
    expect(recipeIdFromParam(recipeHref(7).params.id)).toBe(7);
  });
});

describe('pantryUseParams and pantryUseFromParams', () => {
  const request = { recipeId: 7, scale: 0.5, key: '3' };

  it('round-trips a request to use a recipe\'s ingredients', () => {
    expect(pantryUseFromParams(pantryUseParams(request))).toEqual(request);
  });

  it('writes every value as text, as route params must be', () => {
    expect(pantryUseParams(request)).toEqual({ useRecipe: '7', useScale: '0.5', useKey: '3' });
  });

  it('reads no request when there are no params', () => {
    expect(pantryUseFromParams({})).toBeNull();
  });

  it.each([
    ['a recipe id that is not a whole number', { useRecipe: '7a', useScale: '1', useKey: '3' }],
    ['a scale of 0', { useRecipe: '7', useScale: '0', useKey: '3' }],
    ['a scale that is not a number', { useRecipe: '7', useScale: 'big', useKey: '3' }],
    ['no key', { useRecipe: '7', useScale: '1' }],
  ])('reads no request from %s', (_, params) => {
    expect(pantryUseFromParams(params)).toBeNull();
  });

  it('clears every param it set', () => {
    expect(Object.keys(CLEARED_PANTRY_USE_PARAMS).sort()).toEqual(Object.keys(pantryUseParams(request)).sort());
  });
});
