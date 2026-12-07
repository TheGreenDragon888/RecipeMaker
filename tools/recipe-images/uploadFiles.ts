// TOOLING (not shipped in the app): Phase 7, which photo files go to the image host.

/** recipe_images' file-name columns (banner_key is NULL for a thumbnail-only photo). */
export type PhotoFileRow = { thumb_key: string; banner_key: string | null };

/** Every file recipes.db names (each thumbnail, and each banner there is), sorted so every run lists them alike. */
export function uploadFileNames(rows: PhotoFileRow[]): string[] {
  return rows.flatMap((row) => (row.banner_key === null ? [row.thumb_key] : [row.thumb_key, row.banner_key])).sort();
}

/** Asks search engines not to list the photos: they are each recipe site's own, copied only for the app. */
export const ROBOTS_TXT = 'User-agent: *\nDisallow: /\n';
