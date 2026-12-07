// DATA ACCESS LAYER: RecipeRepository backed by the bundled, read-only recipes.db.
// Every query binds parameters; user input is never concatenated into SQL.
import type { RecipeRepository } from '../domain/RecipeRepository';
import type { IngredientSuggestion } from '../domain/ingredientSuggestion';
import {
  toIngredientUsage,
  toPantryTracking,
  toRecipe,
  toRecipeIngredient,
  toRecipeSummary,
  type IngredientRow,
  type IngredientUsageRow,
  type PantryTrackingRow,
  type RecipeRow,
  type RecipeSummaryRow,
} from './recipeMappers';
import type { SqlDatabase } from './SqlDatabase';

/** The photo columns come from recipe_images; a recipe without a photo gets NULLs (LEFT JOIN). */
const PHOTO_COLUMNS = 'img.thumb_key, img.banner_key, img.blur';
const PHOTO_JOIN = 'LEFT JOIN recipe_images AS img ON img.recipe_id = r.recipe_id';

const SUMMARY_COLUMNS = String.raw`
  r.recipe_id, r.recipe_name, r.total_time_minutes, r.active_time_minutes, r.servings_min, r.servings_max, ${PHOTO_COLUMNS}`;

export const SEARCH_EXACT_SQL = String.raw`
SELECT ${SUMMARY_COLUMNS}
FROM recipes AS r ${PHOTO_JOIN}
WHERE r.recipe_id IN (
  SELECT ri.recipe_id FROM recipe_ingredients AS ri
  WHERE ri.ingredient = COALESCE(
    (SELECT a.ingredient FROM ingredient_aliases AS a WHERE a.alias = $term), $term)
)
ORDER BY r.total_time_minutes, r.recipe_name;`;

export const SEARCH_PARTIAL_SQL = String.raw`
SELECT DISTINCT ${SUMMARY_COLUMNS}
FROM recipes AS r JOIN recipe_ingredients AS ri ON ri.recipe_id = r.recipe_id ${PHOTO_JOIN}
WHERE ri.ingredient LIKE '%' || $term || '%' ESCAPE '\'
ORDER BY r.recipe_name;`;

export const SEARCH_PARTIAL_WITH_ALIASES_SQL = String.raw`
SELECT DISTINCT ${SUMMARY_COLUMNS}
FROM recipes AS r JOIN recipe_ingredients AS ri ON ri.recipe_id = r.recipe_id ${PHOTO_JOIN}
WHERE ri.ingredient LIKE '%' || $term || '%' ESCAPE '\'
   OR ri.ingredient IN (
     SELECT a.ingredient FROM ingredient_aliases AS a
     WHERE a.alias LIKE '%' || $term || '%' ESCAPE '\'
   )
ORDER BY r.recipe_name;`;

export const GET_RECIPE_SQL = `SELECT r.*, ${PHOTO_COLUMNS} FROM recipes AS r ${PHOTO_JOIN} WHERE r.recipe_id = $id;`;

export const GET_INGREDIENTS_SQL = `
SELECT line_number, component, ingredient, quantity_min, quantity_max, unit,
       preparation, substitute, is_optional
FROM recipe_ingredients WHERE recipe_id = $id ORDER BY line_number;`;

export const LIST_SUMMARIES_SQL = `SELECT ${SUMMARY_COLUMNS} FROM recipes AS r ${PHOTO_JOIN} ORDER BY r.recipe_id;`;

export const LIST_INGREDIENT_USAGE_SQL = `
SELECT recipe_id, ingredient, is_optional FROM recipe_ingredients ORDER BY recipe_id, line_number;`;

export const RESOLVE_ALIAS_SQL = `SELECT ingredient FROM ingredient_aliases WHERE alias = $name;`;

export const FIND_INGREDIENT_MATCHES_SQL = String.raw`
SELECT DISTINCT ingredient, NULL AS matchedAlias
FROM recipe_ingredients
WHERE ingredient LIKE '%' || $text || '%' ESCAPE '\'
UNION ALL
SELECT ingredient, alias AS matchedAlias
FROM ingredient_aliases
WHERE alias LIKE '%' || $text || '%' ESCAPE '\';`;

/** Alias first (it also maps each canonical name to itself), then a direct ingredient name. Both columns are NOCASE. */
export const FIND_INGREDIENT_SQL = `
SELECT COALESCE(
  (SELECT a.ingredient FROM ingredient_aliases AS a WHERE a.alias = $name),
  (SELECT ri.ingredient FROM recipe_ingredients AS ri WHERE ri.ingredient = $name LIMIT 1)
) AS ingredient;`;

export const FIND_BY_DUPLICATE_GROUP_SQL = `
SELECT ${SUMMARY_COLUMNS} FROM recipes AS r ${PHOTO_JOIN} WHERE r.duplicate_group = $group ORDER BY r.recipe_id;`;

export const LIST_RECIPE_IDS_BY_TAG_SQL = `
SELECT recipe_id FROM recipe_tags WHERE tag = $tag ORDER BY recipe_id;`;

export const LIST_PANTRY_TRACKING_SQL = `SELECT ingredient, tracking, default_unit FROM ingredients;`;

/** Makes %, _ and \ match literally inside a LIKE pattern that uses ESCAPE '\'. */
const escapeLike = (text: string) => text.replace(/[\\%_]/g, '\\$&');

export class SqliteRecipeRepository implements RecipeRepository {
  /** imageBaseUrl is the image host's address (see recipePhotos.ts); without one, no recipe gets a photo. */
  constructor(
    private readonly db: SqlDatabase,
    private readonly imageBaseUrl: string | null = null,
  ) {}

  /** An arrow function, so rows.map can't pass each row's index in place of the image host's address. */
  private readonly toSummary = (row: RecipeSummaryRow) => toRecipeSummary(row, this.imageBaseUrl);

  async findByIngredient(name: string) {
    const rows = await this.db.getAllAsync<RecipeSummaryRow>(SEARCH_EXACT_SQL, { $term: name });
    return rows.map(this.toSummary);
  }

  async findByIngredientContaining(text: string) {
    const rows = await this.db.getAllAsync<RecipeSummaryRow>(SEARCH_PARTIAL_SQL, { $term: escapeLike(text) });
    return rows.map(this.toSummary);
  }

  async findByIngredientOrAliasContaining(text: string) {
    const rows = await this.db.getAllAsync<RecipeSummaryRow>(SEARCH_PARTIAL_WITH_ALIASES_SQL, {
      $term: escapeLike(text),
    });
    return rows.map(this.toSummary);
  }

  async getRecipe(id: number) {
    const row = await this.db.getFirstAsync<RecipeRow>(GET_RECIPE_SQL, { $id: id });
    return row ? toRecipe(row, this.imageBaseUrl) : null;
  }

  async getIngredients(recipeId: number) {
    const rows = await this.db.getAllAsync<IngredientRow>(GET_INGREDIENTS_SQL, { $id: recipeId });
    return rows.map(toRecipeIngredient);
  }

  async listRecipeSummaries() {
    const rows = await this.db.getAllAsync<RecipeSummaryRow>(LIST_SUMMARIES_SQL, {});
    return rows.map(this.toSummary);
  }

  async listIngredientUsage() {
    const rows = await this.db.getAllAsync<IngredientUsageRow>(LIST_INGREDIENT_USAGE_SQL, {});
    return rows.map(toIngredientUsage);
  }

  async resolveIngredientNames(names: string[]) {
    return Promise.all(
      names.map(async (name) => {
        const row = await this.db.getFirstAsync<{ ingredient: string }>(RESOLVE_ALIAS_SQL, { $name: name });
        return row?.ingredient ?? name;
      }),
    );
  }

  async findIngredientMatches(text: string) {
    return this.db.getAllAsync<IngredientSuggestion>(FIND_INGREDIENT_MATCHES_SQL, { $text: escapeLike(text) });
  }

  async findIngredient(name: string) {
    const row = await this.db.getFirstAsync<{ ingredient: string | null }>(FIND_INGREDIENT_SQL, { $name: name });
    return row?.ingredient ?? null;
  }

  async findByDuplicateGroup(group: string) {
    const rows = await this.db.getAllAsync<RecipeSummaryRow>(FIND_BY_DUPLICATE_GROUP_SQL, { $group: group });
    return rows.map(this.toSummary);
  }

  async listRecipeIdsByTag(tag: string) {
    const rows = await this.db.getAllAsync<{ recipe_id: number }>(LIST_RECIPE_IDS_BY_TAG_SQL, { $tag: tag });
    return rows.map((row) => row.recipe_id);
  }

  async listPantryTracking() {
    const rows = await this.db.getAllAsync<PantryTrackingRow>(LIST_PANTRY_TRACKING_SQL, {});
    return rows.map(toPantryTracking);
  }
}
