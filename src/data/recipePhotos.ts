// DATA ACCESS LAYER: where a recipe's photo lives. recipes.db names each photo's files (recipe_images,
// data version 5); the photos themselves are on an image host, whose address comes from the app's settings
// (EXPO_PUBLIC_RECIPE_IMAGE_BASE_URL in .env.local, read by src/main.ts). Without one, no recipe has a photo
// and every card keeps its tinted tile.
import type { RecipePhoto } from '../domain/recipe';

/** recipe_images' columns, as a LEFT JOIN returns them: all null when the recipe has no photo. */
export type RecipePhotoRow = {
  thumb_key: string | null;
  banner_key: string | null;
  blur: string | null;
};

/** The image host's address from the app's setting, or null when it is missing, blank or not https. */
export function imageBaseUrlFrom(setting: string | undefined): string | null {
  const value = setting?.trim() ?? '';
  if (!value.startsWith('https://')) return null;
  return value.replace(/\/+$/, '');
}

const photoUrl = (baseUrl: string, key: string) => `${baseUrl}/${encodeURIComponent(key)}`;

/** The recipe's photo addresses and blur, or undefined when it has no photo or there is no image host. */
export function toRecipePhoto(row: RecipePhotoRow, baseUrl: string | null): RecipePhoto | undefined {
  if (baseUrl === null || row.thumb_key === null || row.blur === null) return undefined;
  return {
    thumbUrl: photoUrl(baseUrl, row.thumb_key),
    bannerUrl: row.banner_key === null ? null : photoUrl(baseUrl, row.banner_key),
    thumbhash: row.blur,
  };
}
