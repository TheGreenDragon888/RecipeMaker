// TOOLING: the record of the resized images, which Phase 4's migration is built from
// (tools/recipe-images/resizedImages.ts).
import { parseResizedImages, summarizeResized, toResizedLine, type ResizedImage } from '../../../tools/recipe-images/resizedImages';

const image = (recipeId: number, extra: Partial<ResizedImage> = {}): ResizedImage => ({
  recipeId,
  tier: 'full',
  host: 'a.com',
  sourceImageUrl: `https://a.com/img/${recipeId}.jpg`,
  thumbKey: `${recipeId}-thumb-aaaaaaaaaa.webp`,
  thumbBytes: 6_000,
  bannerKey: `${recipeId}-banner-bbbbbbbbbb.webp`,
  bannerBytes: 15_000,
  blur: 'YJqGPQw7sFlslqhFafSE+Q6oJ1h2iHB2Rw==',
  ...extra,
});

describe('toResizedLine and parseResizedImages', () => {
  it('reads back what it wrote', () => {
    const images = [image(1), image(2, { tier: 'thumb', bannerKey: undefined, bannerBytes: undefined })];
    expect(parseResizedImages(images.map(toResizedLine).join(''))).toEqual(images);
  });

  it('lists images in recipe id order', () => {
    expect(parseResizedImages(toResizedLine(image(9)) + toResizedLine(image(3))).map((i) => i.recipeId)).toEqual([3, 9]);
  });

  it('ignores blank lines and lines that are not image records', () => {
    expect(parseResizedImages(`\nnot json\n{"recipeId":1}\n${toResizedLine(image(4))}`)).toEqual([image(4)]);
  });
});

describe('summarizeResized', () => {
  it('counts the images, the banners, and the bytes of each kind', () => {
    const summary = summarizeResized([image(1), image(2, { tier: 'thumb', bannerKey: undefined, bannerBytes: undefined, thumbBytes: 4_000 })]);
    expect(summary).toEqual({ images: 2, banners: 1, thumbBytes: 10_000, bannerBytes: 15_000, totalBytes: 25_000, overBudget: [] });
  });

  it('names the recipes whose thumbnail or banner is still over budget at the lowest quality', () => {
    const summary = summarizeResized([image(1, { thumbBytes: 9_000 }), image(2, { bannerBytes: 20_000 }), image(3)]);
    expect(summary.overBudget).toEqual([1, 2]);
  });
});
