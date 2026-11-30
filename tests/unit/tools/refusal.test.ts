// TOOLING: telling a site's "go away" answers from ordinary errors (tools/recipe-images/refusal.ts).
import { isRefusalStatus } from '../../../tools/recipe-images/refusal';

describe('isRefusalStatus', () => {
  it.each([401, 402, 403, 429])('treats %i as the site refusing us', (status) => {
    expect(isRefusalStatus(status)).toBe(true);
  });

  it.each([200, 301, 404, 410, 500, 503])('does not treat %i as a refusal', (status) => {
    expect(isRefusalStatus(status)).toBe(false);
  });
});
