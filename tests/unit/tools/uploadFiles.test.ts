// TOOLING: which photo files go to the image host (tools/recipe-images/uploadFiles.ts).
import { uploadFileNames } from '../../../tools/recipe-images/uploadFiles';

describe('uploadFileNames', () => {
  it("lists a full-size photo's thumbnail and banner", () => {
    expect(uploadFileNames([{ thumb_key: '1-thumb-aa.webp', banner_key: '1-banner-bb.webp' }])).toEqual([
      '1-banner-bb.webp',
      '1-thumb-aa.webp',
    ]);
  });

  it('lists only the thumbnail of a thumbnail-only photo', () => {
    expect(uploadFileNames([{ thumb_key: '89-thumb-cc.webp', banner_key: null }])).toEqual(['89-thumb-cc.webp']);
  });

  it('sorts the names, so each run lists them in the same order', () => {
    expect(
      uploadFileNames([
        { thumb_key: '2-thumb-dd.webp', banner_key: null },
        { thumb_key: '10-thumb-ee.webp', banner_key: null },
      ]),
    ).toEqual(['10-thumb-ee.webp', '2-thumb-dd.webp']);
  });

  it('is empty when no recipe has a photo', () => {
    expect(uploadFileNames([])).toEqual([]);
  });
});
