// TOOLING (not shipped in the app): the record of the resized images, one JSON line per recipe. It is
// committed, and Phase 4's recipe_images migration is built from it.
import type { ImageTier } from './imageTier.ts';
import { BANNER_BUDGET, THUMB_BUDGET } from './resizePlan.ts';

export interface ResizedImage {
  recipeId: number;
  tier: ImageTier;
  host: string;
  sourceImageUrl: string;
  /** The file names on the image host (they include a content hash). */
  thumbKey: string;
  thumbBytes: number;
  bannerKey?: string;
  bannerBytes?: number;
  /** ThumbHash, in base64: the blurred stand-in the app shows while the photo loads. */
  blur: string;
}

export function toResizedLine(image: ResizedImage): string {
  return `${JSON.stringify(image)}\n`;
}

function isResizedImage(value: unknown): value is ResizedImage {
  if (value === null || typeof value !== 'object') return false;
  const v = value as Record<string, unknown>;
  return typeof v.recipeId === 'number' && typeof v.thumbKey === 'string' && typeof v.thumbBytes === 'number' && typeof v.blur === 'string';
}

/** Reads the record. A later line for a recipe replaces an earlier one; bad lines are ignored. */
export function parseResizedImages(text: string): ResizedImage[] {
  const byRecipe = new Map<number, ResizedImage>();
  for (const line of text.split('\n')) {
    if (line.trim() === '') continue;
    try {
      const value: unknown = JSON.parse(line);
      if (isResizedImage(value)) byRecipe.set(value.recipeId, value);
    } catch {
      // not a record: ignore it
    }
  }
  return [...byRecipe.values()].sort((a, b) => a.recipeId - b.recipeId);
}

export interface ResizedSummary {
  images: number;
  banners: number;
  thumbBytes: number;
  bannerBytes: number;
  totalBytes: number;
  /** Recipes with a file still over its budget at the lowest quality. */
  overBudget: number[];
}

export function summarizeResized(images: ResizedImage[]): ResizedSummary {
  let thumbBytes = 0;
  let bannerBytes = 0;
  let banners = 0;
  const overBudget: number[] = [];
  for (const image of images) {
    thumbBytes += image.thumbBytes;
    if (image.bannerBytes !== undefined) {
      banners += 1;
      bannerBytes += image.bannerBytes;
    }
    if (image.thumbBytes > THUMB_BUDGET || (image.bannerBytes ?? 0) > BANNER_BUDGET) overBudget.push(image.recipeId);
  }
  return { images: images.length, banners, thumbBytes, bannerBytes, totalBytes: thumbBytes + bannerBytes, overBudget };
}
