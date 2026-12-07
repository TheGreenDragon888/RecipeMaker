// Version 5 adds recipe_images: the photo files and blur for the 796 recipes whose own site gave a usable
// photo (the design the student approved on 2026-12-05). Built from tools/recipe-images/images.jsonl.
import { readFileSync } from 'node:fs';
import { RECIPE_DATA_VERSION } from '../../src/data/recipeDataVersion';
import { parseResizedImages } from '../../tools/recipe-images/resizedImages';
import { openMemoryDatabaseForTest, openRawRecipesDb } from '../support/nodeSqliteDatabase';

const bundled = openRawRecipesDb();
const migrationPath = 'assets/data/migrations/005-recipe-images.sql';
const earlierTables = ['recipes', 'recipe_ingredients', 'ingredients', 'ingredient_aliases', 'recipe_tags'] as const;
const rowsOf = (db: typeof bundled, table: string) => db.prepare(`SELECT * FROM ${table} ORDER BY rowid`).all();
const hasTable = (db: typeof bundled, name: string) =>
  db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = ?").get(name) !== undefined;

interface ImageRow {
  recipe_id: number;
  thumb_key: string;
  banner_key: string | null;
  blur: string;
}
const imageRows = (db: typeof bundled) =>
  db.prepare('SELECT recipe_id, thumb_key, banner_key, blur FROM recipe_images ORDER BY recipe_id').all() as unknown as ImageRow[];

afterAll(() => bundled.close());

describe('bundled version 5', () => {
  it('matches the version the app expects', () => {
    expect(RECIPE_DATA_VERSION).toBe(5);
    expect(bundled.prepare('PRAGMA user_version').get()).toEqual({ user_version: 5 });
  });

  it('has a photo for 796 recipes', () => {
    expect(imageRows(bundled)).toHaveLength(796);
  });

  it('has a banner for the 759 full-size photos only', () => {
    expect(imageRows(bundled).filter((row) => row.banner_key !== null)).toHaveLength(759);
  });

  it('holds exactly the files and blurs in images.jsonl', () => {
    const record = parseResizedImages(readFileSync('tools/recipe-images/images.jsonl', 'utf8'));
    expect(imageRows(bundled)).toEqual(
      record.map((image) => ({ recipe_id: image.recipeId, thumb_key: image.thumbKey, banner_key: image.bannerKey ?? null, blur: image.blur })),
    );
  });

  it("names each file after its own recipe, with its kind and a 10-character content hash", () => {
    const badNames = imageRows(bundled).filter(
      (row) =>
        !new RegExp(`^${row.recipe_id}-thumb-[0-9a-f]{10}\\.webp$`).test(row.thumb_key) ||
        (row.banner_key !== null && !new RegExp(`^${row.recipe_id}-banner-[0-9a-f]{10}\\.webp$`).test(row.banner_key)),
    );
    expect(badNames).toEqual([]);
  });

  it('gives every photo a base64 blur', () => {
    expect(imageRows(bundled).filter((row) => !/^[A-Za-z0-9+/]+=*$/.test(row.blur))).toEqual([]);
  });

  it('has valid foreign keys (every photo belongs to a recipe)', () => {
    expect(bundled.prepare('PRAGMA foreign_key_check').all()).toEqual([]);
  });

  it('passes SQLite integrity checks', () => {
    expect(bundled.prepare('PRAGMA integrity_check').all()).toEqual([{ integrity_check: 'ok' }]);
  });
});

/** Recreate version 4 in memory (every table but recipe_images); never write to the bundled database. */
function version4() {
  const { raw } = openMemoryDatabaseForTest();
  const schema = bundled.prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name != 'recipe_images' ORDER BY rowid").all() as { sql: string }[];
  for (const { sql } of schema) raw.exec(sql);
  raw.exec('BEGIN');
  for (const table of earlierTables) {
    for (const row of rowsOf(bundled, table)) {
      const values = Object.values(row);
      raw.prepare(`INSERT INTO ${table} (${Object.keys(row).join(', ')}) VALUES (${values.map(() => '?').join(', ')})`).run(...values);
    }
  }
  raw.exec('PRAGMA user_version = 4; COMMIT; PRAGMA foreign_keys = ON;');
  return raw;
}

describe('version 4 to 5 migration', () => {
  it('reproduces the bundled photos', () => {
    const raw = version4();
    try {
      raw.exec(readFileSync(migrationPath, 'utf8'));
      expect(imageRows(raw)).toEqual(imageRows(bundled));
      expect(raw.prepare('PRAGMA user_version').get()).toEqual({ user_version: 5 });
      expect(raw.prepare('PRAGMA foreign_key_check').all()).toEqual([]);
    } finally {
      raw.close();
    }
  });

  it('leaves every earlier table as it was', () => {
    const raw = version4();
    try {
      const before = earlierTables.map((table) => rowsOf(raw, table));
      raw.exec(readFileSync(migrationPath, 'utf8'));
      expect(earlierTables.map((table) => rowsOf(raw, table))).toEqual(before);
    } finally {
      raw.close();
    }
  });

  it('rejects a second apply without changing anything after rollback', () => {
    const raw = version4();
    try {
      const migration = readFileSync(migrationPath, 'utf8');
      raw.exec(migration);
      const before = imageRows(raw);
      expect(() => raw.exec(migration)).toThrow();
      if (raw.isTransaction) raw.exec('ROLLBACK');
      expect(imageRows(raw)).toEqual(before);
      expect(raw.prepare('PRAGMA user_version').get()).toEqual({ user_version: 5 });
    } finally {
      raw.close();
    }
  });

  it('rolls back the new table when a photo names a recipe that is missing', () => {
    const raw = version4();
    try {
      // A damaged starting copy without recipe 1: its photo row breaks the foreign key part-way through.
      raw.exec('DELETE FROM recipes WHERE recipe_id = 1');
      expect(() => raw.exec(readFileSync(migrationPath, 'utf8'))).toThrow();
      expect(raw.isTransaction).toBe(true);
      raw.exec('ROLLBACK');
      expect(hasTable(raw, 'recipe_images')).toBe(false);
      expect(raw.prepare('PRAGMA user_version').get()).toEqual({ user_version: 4 });
    } finally {
      raw.close();
    }
  });
});
