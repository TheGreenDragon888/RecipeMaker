// TOOLING: the page of every resized photo beside its recipe's name, for checking by eye before upload
// (tools/recipe-images/contactSheet.ts).
import { contactSheetHtml, type SheetEntry } from '../../../tools/recipe-images/contactSheet';

const entry = (recipeId: number, extra: Partial<SheetEntry> = {}): SheetEntry => ({
  recipeId,
  name: `Recipe ${recipeId}`,
  host: 'a.com',
  thumbFile: `images/${recipeId}-thumb-aaaaaaaaaa.webp`,
  ...extra,
});

describe('contactSheetHtml', () => {
  it('is a whole HTML page', () => {
    expect(contactSheetHtml([entry(1)]).startsWith('<!DOCTYPE html>')).toBe(true);
  });

  it('shows each thumbnail with its recipe id, name and site', () => {
    const html = contactSheetHtml([entry(12, { name: 'Baked Ziti', host: 'budgetbytes.com' })]);
    expect(html).toContain('src="images/12-thumb-aaaaaaaaaa.webp"');
    expect(html).toContain('#12');
    expect(html).toContain('Baked Ziti');
    expect(html).toContain('budgetbytes.com');
  });

  it('shows the banner too when the recipe has one', () => {
    const html = contactSheetHtml([entry(3, { bannerFile: 'images/3-banner-bbbbbbbbbb.webp' })]);
    expect(html).toContain('src="images/3-banner-bbbbbbbbbb.webp"');
  });

  it('marks a thumbnail-only recipe, so it is clear the detail screen keeps its tinted banner', () => {
    expect(contactSheetHtml([entry(3)])).toContain('thumbnail only');
  });

  it('escapes recipe names, so a name with < or & cannot break the page', () => {
    const html = contactSheetHtml([entry(1, { name: 'Mac & Cheese <Best>' })]);
    expect(html).toContain('Mac &amp; Cheese &lt;Best&gt;');
    expect(html).not.toContain('<Best>');
  });

  it('lists recipes in id order', () => {
    const html = contactSheetHtml([entry(20), entry(5)]);
    expect(html.indexOf('#5')).toBeLessThan(html.indexOf('#20'));
  });

  it('says how to reject a wrong photo', () => {
    expect(contactSheetHtml([entry(1)])).toContain('reject.txt');
  });
});
