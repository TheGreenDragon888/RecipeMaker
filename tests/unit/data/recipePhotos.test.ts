// DATA ACCESS LAYER: where a recipe's photo lives (src/data/recipePhotos.ts). Pure functions, so they are
// unit-tested here; the queries that use them run against recipes.db in tests/integration/recipePhotos.test.ts.
import { imageBaseUrlFrom, toRecipePhoto } from '../../../src/data/recipePhotos';

const BASE = 'https://images.example.com/recipes';
const row = { thumb_key: '1-thumb-561b06c431.webp', banner_key: '1-banner-1c5e2dc0a1.webp', blur: 'lDkGJYRuuqkDVXhzbWR5ek9DwkMF' };

describe('imageBaseUrlFrom', () => {
  it('takes an https address', () => {
    expect(imageBaseUrlFrom(BASE)).toBe(BASE);
  });

  it('drops trailing slashes, so file names are joined with exactly one', () => {
    expect(imageBaseUrlFrom(`${BASE}//`)).toBe(BASE);
  });

  it('ignores spaces around the setting', () => {
    expect(imageBaseUrlFrom(`  ${BASE}\n`)).toBe(BASE);
  });

  it('is null when the setting is missing (no image host yet: recipes keep their tinted tiles)', () => {
    expect(imageBaseUrlFrom(undefined)).toBeNull();
  });

  it('is null when the setting is blank', () => {
    expect(imageBaseUrlFrom('   ')).toBeNull();
  });

  it('is null for an address that is not https (phones block plain http, and a typo must not break every card)', () => {
    expect(imageBaseUrlFrom('http://images.example.com')).toBeNull();
    expect(imageBaseUrlFrom('images.example.com')).toBeNull();
  });
});

describe('toRecipePhoto', () => {
  it('turns a recipe_images row into the photo addresses and its blur', () => {
    expect(toRecipePhoto(row, BASE)).toEqual({
      thumbUrl: `${BASE}/1-thumb-561b06c431.webp`,
      bannerUrl: `${BASE}/1-banner-1c5e2dc0a1.webp`,
      thumbhash: 'lDkGJYRuuqkDVXhzbWR5ek9DwkMF',
    });
  });

  it('has no banner address for a thumbnail-only photo', () => {
    expect(toRecipePhoto({ ...row, banner_key: null }, BASE)?.bannerUrl).toBeNull();
  });

  it('is undefined for a recipe with no photo (the LEFT JOIN found no row)', () => {
    expect(toRecipePhoto({ thumb_key: null, banner_key: null, blur: null }, BASE)).toBeUndefined();
  });

  it('is undefined when there is no image host to load photos from', () => {
    expect(toRecipePhoto(row, null)).toBeUndefined();
  });

  it('escapes a file name, so an odd character cannot change the address', () => {
    expect(toRecipePhoto({ ...row, thumb_key: 'a b#c.webp' }, BASE)?.thumbUrl).toBe(`${BASE}/a%20b%23c.webp`);
  });
});
