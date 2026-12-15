// TOOLING (not shipped in the app): what a downloaded image is big enough for.
//   full  — good for the card thumbnail (192x192 square) and the Recipe detail banner (720x370)
//   thumb — only good for the card thumbnail; Recipe detail keeps its tinted banner for these
//   null  — too small to use (it would look blurry)

export type ImageTier = 'full' | 'thumb';

/** Banner source needs at least this much (its aspect is about 2:1). */
export const FULL_MIN_WIDTH = 400;
export const FULL_MIN_HEIGHT = 200;
/** A square thumbnail needs at least this much on its shorter side. */
export const THUMB_MIN_SIDE = 200;

export function tierForSize(width: number, height: number): ImageTier | null {
  if (width >= FULL_MIN_WIDTH && height >= FULL_MIN_HEIGHT) return 'full';
  if (Math.min(width, height) >= THUMB_MIN_SIDE) return 'thumb';
  return null;
}
