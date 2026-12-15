// TOOLING: sites the sample showed are not worth fetching again (tools/recipe-images/hostPolicy.ts).
import { skipReason } from '../../../tools/recipe-images/hostPolicy';

describe('skipReason', () => {
  it('skips cookbooks.com, whose pages have no recipe photos', () => {
    expect(skipReason('cookbooks.com')).toMatch(/no recipe photos/i);
  });

  it('skips recipeland.com, whose images are blurred placeholders', () => {
    expect(skipReason('recipeland.com')).toMatch(/placeholder/i);
  });

  it('skips a site that answered the sample with HTTP 402', () => {
    expect(skipReason('allrecipes.com')).toMatch(/402/);
  });

  it('skips yummly.com, whose pages all show the same icon instead of a dish', () => {
    expect(skipReason('yummly.com')).toMatch(/same icon/i);
  });

  it('skips a site that could not be reached', () => {
    expect(skipReason('tastykitchen.com')).toMatch(/unreachable/i);
  });

  it('does not skip a site that gave images in the sample', () => {
    expect(skipReason('budgetbytes.com')).toBeNull();
  });

  it('does not skip a site the sample never saw', () => {
    expect(skipReason('example.org')).toBeNull();
  });

  it('ignores capitals and a leading www.', () => {
    expect(skipReason('WWW.Cookbooks.com')).not.toBeNull();
  });
});
