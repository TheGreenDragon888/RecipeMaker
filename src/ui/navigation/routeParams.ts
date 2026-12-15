// PRESENTATION LAYER: turn screen data into route params and back. Expo Router params are always
// strings (or string[] when a key repeats), and it comma-joins arrays, so the pantry travels as JSON.

type RouteParam = string | string[] | undefined;

export function pantryToParam(pantry: string[]): string {
  return JSON.stringify(pantry);
}

/** The pantry list from the URL, or an empty list when the param is missing or not a JSON list of text. */
export function pantryFromParam(value: RouteParam): string[] {
  if (typeof value !== 'string') return [];
  try {
    const parsed: unknown = JSON.parse(value);
    if (Array.isArray(parsed) && parsed.every((item) => typeof item === 'string')) return parsed;
  } catch {
    // Malformed JSON falls through to the empty list.
  }
  return [];
}

/** Where a recipe lives: the "/recipe/[id]" route with the id as text, for router.push. */
export function recipeHref(recipeId: number) {
  return { pathname: '/recipe/[id]', params: { id: String(recipeId) } } as const;
}

/** The recipe id from the URL, or null unless the param is a plain whole number like "42". */
export function recipeIdFromParam(value: RouteParam): number | null {
  if (typeof value !== 'string' || !/^\d+$/.test(value)) return null;
  return Number(value);
}

/**
 * Recipe detail's "Use Ingredients": which recipe to take out of the pantry, at what scale. `key` is new for each
 * tap, so the Pantry screen applies a request once, even when the same recipe is used twice in a row.
 */
export type PantryUseRequest = { recipeId: number; scale: number; key: string };

/** The request as Pantry route params, for router.dismissTo. */
export function pantryUseParams({ recipeId, scale, key }: PantryUseRequest) {
  return { useRecipe: String(recipeId), useScale: String(scale), useKey: key };
}

/** The params that unset the request, for router.setParams once the Pantry screen has applied it. */
export const CLEARED_PANTRY_USE_PARAMS = { useRecipe: undefined, useScale: undefined, useKey: undefined };

/** The request in the Pantry route's params, or null unless all three are there and make sense. */
export function pantryUseFromParams(params: Record<string, RouteParam>): PantryUseRequest | null {
  const recipeId = recipeIdFromParam(params.useRecipe);
  const scale = typeof params.useScale === 'string' ? Number(params.useScale) : Number.NaN;
  const key = params.useKey;
  if (recipeId === null || !(scale > 0) || typeof key !== 'string' || key === '') return null;
  return { recipeId, scale, key };
}
