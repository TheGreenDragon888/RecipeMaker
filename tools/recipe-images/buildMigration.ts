// TOOLING (not shipped in the app): Phase 4, put the photos' file names into recipes.db.
//
// 1. Writes assets/data/migrations/005-recipe-images.sql from tools/recipe-images/images.jsonl.
// 2. Runs it once on a COPY of recipes.db (data version 4), rolling back and stopping on any SQL error.
// 3. Checks the copy (version 5, integrity, foreign keys, one row per image), then puts it in place of
//    assets/data/recipes.db. The version-4 file is kept in tools/recipe-images/out/ in case it's needed.
//
//   node tools/recipe-images/buildMigration.ts
//
// Run it again after resize.ts changes images.jsonl: first put the version-4 recipes.db back
// (git checkout <commit before version 5> -- assets/data/recipes.db), since the migration only starts
// from version 4. This is wiring around the tested recipeImagesMigrationSql; the result is checked by
// tests/integration/recipeDataImportV5.test.ts.
import { copyFileSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { recipeImagesMigrationSql } from './migrationSql.ts';
import { parseResizedImages } from './resizedImages.ts';

const DB = 'assets/data/recipes.db';
const MIGRATION = 'assets/data/migrations/005-recipe-images.sql';
const OUT = 'tools/recipe-images/out';
const COPY = `${OUT}/recipes-v5-building.db`;
const BACKUP = `${OUT}/recipes-v4-backup.db`;

/** Stops the run: the copy is thrown away and recipes.db is left as it was. */
class Stop extends Error {}

function stop(message: string): never {
  rmSync(COPY, { force: true });
  throw new Stop(message);
}

function main() {
  const images = parseResizedImages(readFileSync('tools/recipe-images/images.jsonl', 'utf8'));
  const sql = recipeImagesMigrationSql(images);
  writeFileSync(MIGRATION, sql);
  console.log(`Wrote ${MIGRATION} (${images.length} images).`);

  mkdirSync(OUT, { recursive: true });
  copyFileSync(DB, COPY);
  const db = new DatabaseSync(COPY);
  const versionOf = () => (db.prepare('PRAGMA user_version').get() as { user_version: number }).user_version;
  const startVersion = versionOf();
  if (startVersion !== 4) {
    db.close();
    stop(`${DB} is data version ${startVersion}, not 4. Put the version-4 file back first.`);
  }

  try {
    db.exec(sql);
  } catch (error) {
    if (db.isTransaction) db.exec('ROLLBACK');
    db.close();
    stop(`the migration failed and was rolled back: ${(error as Error).message}`);
  }

  const problems: string[] = [];
  if (versionOf() !== 5) problems.push(`data version is ${versionOf()}, not 5`);
  const integrity = db.prepare('PRAGMA integrity_check').all() as { integrity_check: string }[];
  if (integrity.length !== 1 || integrity[0].integrity_check !== 'ok') problems.push('integrity check failed');
  if (db.prepare('PRAGMA foreign_key_check').all().length > 0) problems.push('a photo names a recipe that is missing');
  const rows = (db.prepare('SELECT count(*) AS n FROM recipe_images').get() as { n: number }).n;
  if (rows !== images.length) problems.push(`recipe_images has ${rows} rows, expected ${images.length}`);
  db.close();
  if (problems.length > 0) stop(problems.join('; '));

  copyFileSync(DB, BACKUP);
  copyFileSync(COPY, DB);
  rmSync(COPY);
  console.log(`Updated ${DB} to data version 5 (${rows} recipe images). The version-4 file is kept at ${BACKUP}.`);
  console.log('Next: set RECIPE_DATA_VERSION to 5 in src/data/recipeDataVersion.ts (if not already) and run npm test.');
}

try {
  main();
} catch (error) {
  // An exit code, not process.exit(), so the message is written out before Node stops.
  console.error(error instanceof Stop ? `Stopped: ${error.message}` : error);
  process.exitCode = 1;
}
