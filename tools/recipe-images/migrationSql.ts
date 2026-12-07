// TOOLING (not shipped in the app): writes assets/data/migrations/005-recipe-images.sql, which takes
// recipes.db from data version 4 to 5 by adding the recipe_images table (the design the student approved
// on 2026-12-05). Only file names and a blur go in the database; the photos stay on the image host,
// because recipes.db is bundled with the app and copied over on every launch.
import type { ResizedImage } from './resizedImages.ts';

/** A SQL string literal: single quotes are doubled, so a value can't end the string early. */
function text(value: string): string {
  return `'${value.replace(/'/g, "''")}'`;
}

export function recipeImagesMigrationSql(images: ResizedImage[]): string {
  const sorted = [...images].sort((a, b) => a.recipeId - b.recipeId);
  const banners = sorted.filter((image) => image.bannerKey !== undefined).length;
  const inserts = sorted.map(
    (image) =>
      `INSERT INTO recipe_images (recipe_id, thumb_key, banner_key, blur) VALUES (${image.recipeId}, ${text(image.thumbKey)}, ${
        image.bannerKey === undefined ? 'NULL' : text(image.bannerKey)
      }, ${text(image.blur)});`,
  );
  return `-- recipes.db data version 4 -> 5: adds ${sorted.length} recipe images (${banners} with a banner).
-- Written by tools/recipe-images/buildMigration.ts from tools/recipe-images/images.jsonl; don't edit it by hand.
-- Each row names a recipe's photo files on the image host (the app adds the host's address) and its ThumbHash.
-- A recipe with no row keeps its tinted tile; banner_key is NULL for a thumbnail-only photo (the detail
-- screen keeps its tinted banner). Run ONCE on a COPY of version 4. The caller MUST stop on error and
-- ROLLBACK (or discard the copy): SQLite does not automatically roll back a transaction after a failed INSERT.
PRAGMA foreign_keys = ON;
BEGIN;

-- Fail before changing anything when the starting data version is not 4 (including a repeat apply).
CREATE TEMP TABLE recipe_images_version_guard (version INTEGER NOT NULL CHECK (version = 4));
INSERT INTO recipe_images_version_guard SELECT user_version FROM pragma_user_version;
DROP TABLE recipe_images_version_guard;

CREATE TABLE recipe_images (
    recipe_id   INTEGER PRIMARY KEY REFERENCES recipes(recipe_id) ON DELETE CASCADE,
    thumb_key   TEXT NOT NULL,  -- the 192 x 192 card thumbnail, e.g. '42-thumb-ab12cd34ef.webp'
    banner_key  TEXT,           -- the 720 x 370 detail banner; NULL when the photo is thumbnail-only
    blur        TEXT NOT NULL   -- ThumbHash in base64, shown blurred while the photo loads
);

${inserts.join('\n')}

PRAGMA user_version = 5;
COMMIT;
`;
}
