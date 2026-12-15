// TOOLING (not shipped in the app): which HTTP answers mean a site is refusing automated requests.
// 401 and 403 (not allowed), 402 (some publishers use "Payment Required" to turn bots away) and 429 (too many
// requests). After one of these the runner leaves that site alone for the rest of the run, and never tries to
// get around it. Ordinary errors such as 404 (page gone) or 500 are not refusals.

const REFUSAL_STATUSES = new Set([401, 402, 403, 429]);

export function isRefusalStatus(status: number): boolean {
  return REFUSAL_STATUSES.has(status);
}
