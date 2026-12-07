// TOOLING: writes migration 005 (recipe_images) from the resized images' record
// (tools/recipe-images/migrationSql.ts). The SQL itself is run against a real database in
// tests/integration/recipeDataImportV5.test.ts; these tests check what the text says.
import { recipeImagesMigrationSql } from '../../../tools/recipe-images/migrationSql';
import type { ResizedImage } from '../../../tools/recipe-images/resizedImages';

const full: ResizedImage = {
  recipeId: 12,
  tier: 'full',
  host: 'a.com',
  sourceImageUrl: 'https://a.com/12.jpg',
  thumbKey: '12-thumb-aaaaaaaaaa.webp',
  thumbBytes: 7000,
  bannerKey: '12-banner-bbbbbbbbbb.webp',
  bannerBytes: 20000,
  blur: 'lDkGJYRuuqkDVXhzbWR5ek9DwkMF',
};
const thumbOnly: ResizedImage = { ...full, recipeId: 7, tier: 'thumb', thumbKey: '7-thumb-cccccccccc.webp', bannerKey: undefined, bannerBytes: undefined };

describe('recipeImagesMigrationSql', () => {
  it('runs everything in one transaction', () => {
    const sql = recipeImagesMigrationSql([full]);
    expect(sql).toMatch(/^BEGIN;$/m);
    expect(sql.trimEnd().endsWith('COMMIT;')).toBe(true);
  });

  it('refuses to start unless the database is data version 4', () => {
    expect(recipeImagesMigrationSql([full])).toContain('CHECK (version = 4)');
  });

  it('creates the recipe_images table with the approved columns', () => {
    const sql = recipeImagesMigrationSql([full]);
    expect(sql).toContain('CREATE TABLE recipe_images');
    expect(sql).toContain('recipe_id   INTEGER PRIMARY KEY REFERENCES recipes(recipe_id) ON DELETE CASCADE');
    expect(sql).toContain('thumb_key   TEXT NOT NULL');
    expect(sql).toContain('banner_key  TEXT');
    expect(sql).toContain('blur        TEXT NOT NULL');
  });

  it('inserts a full-tier image with its banner', () => {
    expect(recipeImagesMigrationSql([full])).toContain(
      "INSERT INTO recipe_images (recipe_id, thumb_key, banner_key, blur) VALUES (12, '12-thumb-aaaaaaaaaa.webp', '12-banner-bbbbbbbbbb.webp', 'lDkGJYRuuqkDVXhzbWR5ek9DwkMF');",
    );
  });

  it('inserts a thumbnail-only image with no banner (NULL)', () => {
    expect(recipeImagesMigrationSql([thumbOnly])).toContain("VALUES (7, '7-thumb-cccccccccc.webp', NULL, ");
  });

  it('inserts the images in recipe id order', () => {
    const sql = recipeImagesMigrationSql([full, thumbOnly]);
    expect(sql.indexOf('VALUES (7,')).toBeLessThan(sql.indexOf('VALUES (12,'));
  });

  it("doubles a single quote, so a value can't end its SQL string early", () => {
    expect(recipeImagesMigrationSql([{ ...full, blur: "a'b" }])).toContain("'a''b'");
  });

  it('sets the data version to 5 just before committing', () => {
    expect(recipeImagesMigrationSql([full]).trimEnd()).toMatch(/PRAGMA user_version = 5;\nCOMMIT;$/);
  });

  it('says in its header how many images and banners it adds', () => {
    expect(recipeImagesMigrationSql([full, thumbOnly])).toMatch(/^-- .*2 recipe images \(1 with a banner\)/m);
  });
});
