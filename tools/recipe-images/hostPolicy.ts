// TOOLING (not shipped in the app): sites the feasibility sample showed are not worth fetching.
// Skipping them saves pointless requests and keeps us from hammering sites that already said no.
// A site that refuses automated requests is left alone, never worked around. Re-check this list
// if a site changes (delete its line and run the sample again).

const SKIPPED_HOSTS: Record<string, string> = {
  'cookbooks.com': 'its recipe pages have no recipe photos (only site icons)',
  'recipeland.com': 'its images are blurred placeholders, not the dish',
  'yummly.com': 'every page names the same icon (a KitchenAid bookmark) as its image, not the dish',
  'tastykitchen.com': 'site unreachable in the sample (from two networks)',
  'kraftrecipes.com': 'site unreachable in the sample (from two networks)',
  'cookstr.com': 'site unreachable in the sample (from two networks)',
  'allrecipes.com': 'refuses automated requests (HTTP 402 in the sample)',
  'seriouseats.com': 'refuses automated requests (HTTP 402 in the sample)',
  'foodandwine.com': 'refuses automated requests (HTTP 402 in the sample)',
  'food52.com': 'refuses automated requests (HTTP 429 in the sample)',
  'damndelicious.net': 'refuses automated requests (HTTP 403 in the sample)',
  'cookeatshare.com': 'site answered HTTP 521 (server error) in the sample',
  'myrecipes.com': 'its pages gave no image in the sample',
  'foodgeeks.com': 'its pages gave no image in the sample',
  'online-cookbook.com': 'its pages gave no image in the sample',
};

/** Why a site is skipped, or null when it should be fetched. */
export function skipReason(host: string): string | null {
  return SKIPPED_HOSTS[host.toLowerCase().replace(/^www\./, '')] ?? null;
}
