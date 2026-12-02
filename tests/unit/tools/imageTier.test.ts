// TOOLING: which uses a downloaded image is big enough for (tools/recipe-images/imageTier.ts).
import { tierForSize } from '../../../tools/recipe-images/imageTier';

describe('tierForSize', () => {
  it('calls a large photo "full": good for the card thumbnail and the detail banner', () => {
    expect(tierForSize(1200, 800)).toBe('full');
  });

  it('calls an image exactly 400 wide and 200 tall "full"', () => {
    expect(tierForSize(400, 200)).toBe('full');
  });

  it('calls a square image under 400 wide "thumb": big enough for a card only', () => {
    expect(tierForSize(225, 225)).toBe('thumb');
  });

  it('calls an image just under the banner width "thumb"', () => {
    expect(tierForSize(399, 300)).toBe('thumb');
  });

  it('calls an image whose shorter side is exactly 200 "thumb"', () => {
    expect(tierForSize(200, 200)).toBe('thumb');
  });

  it('rejects an image whose shorter side is under 200', () => {
    expect(tierForSize(199, 500)).toBeNull();
  });

  it('rejects a wide strip that is too short to crop a banner or a square from', () => {
    expect(tierForSize(2000, 190)).toBeNull();
  });

  it('calls a wide image that is tall enough for a banner "full"', () => {
    expect(tierForSize(800, 200)).toBe('full');
  });

  it('rejects an image of no size', () => {
    expect(tierForSize(0, 0)).toBeNull();
  });
});
