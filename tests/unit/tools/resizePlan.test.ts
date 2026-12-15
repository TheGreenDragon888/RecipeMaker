// TOOLING: what Phase 3 makes from each downloaded original (tools/recipe-images/resizePlan.ts).
import type { ManifestRecord } from '../../../tools/recipe-images/manifest';
import {
  BANNER_HEIGHT,
  BANNER_WIDTH,
  bannerSize,
  blurSourceSize,
  imageFileName,
  MIN_QUALITY,
  nextQuality,
  resizeJobs,
  START_QUALITY,
} from '../../../tools/recipe-images/resizePlan';

const ok = (recipeId: number, tier: 'full' | 'thumb', extra: Partial<ManifestRecord> = {}): ManifestRecord => ({
  recipeId,
  host: 'a.com',
  pageUrl: `https://a.com/r/${recipeId}`,
  status: 'ok',
  imageUrl: `https://a.com/img/${recipeId}.jpg`,
  width: 1200,
  height: 800,
  tier,
  sha256: `hash-${recipeId}`,
  rawFile: `${recipeId}.jpeg`,
  ...extra,
});

describe('resizeJobs', () => {
  it('makes a thumbnail and a banner for a full-tier image', () => {
    expect(resizeJobs([ok(1, 'full')], new Set())[0].kinds).toEqual(['thumb', 'banner']);
  });

  it('makes only a thumbnail for a thumb-tier image', () => {
    expect(resizeJobs([ok(1, 'thumb')], new Set())[0].kinds).toEqual(['thumb']);
  });

  it('carries the recipe, its original file, site, image address and tier', () => {
    expect(resizeJobs([ok(7, 'full')], new Set())[0]).toEqual({
      recipeId: 7,
      rawFile: '7.jpeg',
      host: 'a.com',
      imageUrl: 'https://a.com/img/7.jpg',
      tier: 'full',
      kinds: ['thumb', 'banner'],
    });
  });

  it('leaves out records that are not ok', () => {
    const records: ManifestRecord[] = [ok(1, 'full'), { recipeId: 2, host: 'a.com', pageUrl: 'https://a.com/r/2', status: 'repeated' }];
    expect(resizeJobs(records, new Set()).map((job) => job.recipeId)).toEqual([1]);
  });

  it('leaves out an ok record with no downloaded original', () => {
    expect(resizeJobs([ok(1, 'full', { rawFile: undefined })], new Set())).toEqual([]);
  });

  it('leaves out a recipe on the reject list', () => {
    expect(resizeJobs([ok(1, 'full'), ok(2, 'full')], new Set([1])).map((job) => job.recipeId)).toEqual([2]);
  });
});

describe('bannerSize', () => {
  it('is the full banner size for a large original', () => {
    expect(bannerSize(1200, 800)).toEqual({ width: BANNER_WIDTH, height: BANNER_HEIGHT });
  });

  it('shrinks the banner, keeping its shape, when the original is narrower than the banner', () => {
    expect(bannerSize(540, 600)).toEqual({ width: 540, height: 278 });
  });

  it('shrinks the banner, keeping its shape, when the original is shorter than the banner', () => {
    expect(bannerSize(1000, 200)).toEqual({ width: 389, height: 200 });
  });

  it('never makes the banner larger than the original (no upscaling)', () => {
    const { width, height } = bannerSize(400, 200);
    expect(width).toBeLessThanOrEqual(400);
    expect(height).toBeLessThanOrEqual(200);
  });
});

describe('nextQuality', () => {
  it('keeps a result that fits its budget (no next try)', () => {
    expect(nextQuality(START_QUALITY, 5_000, 8_192)).toBeNull();
  });

  it('keeps a result exactly at its budget', () => {
    expect(nextQuality(START_QUALITY, 8_192, 8_192)).toBeNull();
  });

  it('tries 10 lower when a result is over its budget', () => {
    expect(nextQuality(80, 9_000, 8_192)).toBe(70);
  });

  it('gives up at the lowest quality and keeps what it has, rather than make a blotchy picture', () => {
    expect(nextQuality(MIN_QUALITY, 20_000, 8_192)).toBeNull();
  });

  it('does not go below the lowest quality', () => {
    expect(nextQuality(MIN_QUALITY + 5, 20_000, 8_192)).toBe(MIN_QUALITY);
  });
});

describe('imageFileName', () => {
  it('names a file by recipe, kind and the start of its content hash', () => {
    expect(imageFileName(42, 'thumb', 'abcdef0123456789')).toBe('42-thumb-abcdef0123.webp');
  });

  it('gives a changed picture a new name, so phones do not keep showing the old one from their cache', () => {
    expect(imageFileName(42, 'banner', '1111111111aaaa')).not.toBe(imageFileName(42, 'banner', '2222222222aaaa'));
  });
});

describe('blurSourceSize', () => {
  it('fits a wide image inside 100 x 100, keeping its shape (ThumbHash takes at most 100 a side)', () => {
    expect(blurSourceSize(1200, 800)).toEqual({ width: 100, height: 67 });
  });

  it('fits a tall image inside 100 x 100, keeping its shape', () => {
    expect(blurSourceSize(600, 1200)).toEqual({ width: 50, height: 100 });
  });

  it('keeps a very thin image at least 1 pixel across', () => {
    expect(blurSourceSize(5000, 10)).toEqual({ width: 100, height: 1 });
  });
});
