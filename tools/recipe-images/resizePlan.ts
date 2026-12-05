// TOOLING (not shipped in the app): Phase 3's decisions. What to make from each downloaded original, how
// big, how hard to compress it, and what to call the result.
//
// Sizes come from the screens: the card's tile is 76 x 76 points and the detail banner is the screen's
// width by 200 points, so a 192 px square and a 720 x 370 banner look sharp on most phones. The budgets are
// targets the quality steps down toward: thumbnails meet theirs (about 7 KB), but about two thirds of
// banners stay above 17 KB even at the lowest quality (22 KB on average, 28 KB a recipe). The student
// chose to keep the full banner size anyway (2026-12-05), since only one banner loads at a time.
import type { ImageTier } from './imageTier.ts';
import type { ManifestRecord } from './manifest.ts';

export type ImageKind = 'thumb' | 'banner';

export const THUMB_SIZE = 192;
export const BANNER_WIDTH = 720;
export const BANNER_HEIGHT = 370;
export const THUMB_BUDGET = 8 * 1024;
export const BANNER_BUDGET = 17 * 1024;
/** WebP quality: start here and step down by QUALITY_STEP while a result is over its budget. */
export const START_QUALITY = 80;
export const QUALITY_STEP = 10;
/** Below this a photo turns blotchy; keep the slightly larger file instead. */
export const MIN_QUALITY = 40;
/** ThumbHash takes an image of at most 100 pixels a side. */
export const MAX_BLUR_SIDE = 100;

export interface ResizeJob {
  recipeId: number;
  rawFile: string;
  host: string;
  imageUrl: string;
  tier: ImageTier;
  kinds: ImageKind[];
}

/** The usable originals, minus the ones rejected by hand. A full-tier image also gets a banner. */
export function resizeJobs(records: ManifestRecord[], rejected: ReadonlySet<number>): ResizeJob[] {
  const jobs: ResizeJob[] = [];
  for (const record of records) {
    if (record.status !== 'ok' || !record.rawFile || !record.tier || rejected.has(record.recipeId)) continue;
    jobs.push({
      recipeId: record.recipeId,
      rawFile: record.rawFile,
      host: record.host,
      imageUrl: record.imageUrl ?? '',
      tier: record.tier,
      kinds: record.tier === 'full' ? ['thumb', 'banner'] : ['thumb'],
    });
  }
  return jobs;
}

/** The banner's size: 720 x 370, or smaller with the same shape when the original is smaller (never enlarged). */
export function bannerSize(width: number, height: number): { width: number; height: number } {
  const scale = Math.min(1, width / BANNER_WIDTH, height / BANNER_HEIGHT);
  return { width: Math.round(BANNER_WIDTH * scale), height: Math.round(BANNER_HEIGHT * scale) };
}

/** The quality to try next, or null to keep this result (it fits, or the quality is already at its lowest). */
export function nextQuality(quality: number, bytes: number, budget: number): number | null {
  if (bytes <= budget || quality <= MIN_QUALITY) return null;
  return Math.max(MIN_QUALITY, quality - QUALITY_STEP);
}

/** The file's name includes its content hash, so a changed picture gets a new address and caches never show the old one. */
export function imageFileName(recipeId: number, kind: ImageKind, contentHash: string): string {
  return `${recipeId}-${kind}-${contentHash.slice(0, 10)}.webp`;
}

/** The size to shrink an image to before making its ThumbHash: inside 100 x 100, same shape. */
export function blurSourceSize(width: number, height: number): { width: number; height: number } {
  const scale = MAX_BLUR_SIDE / Math.max(width, height);
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}
