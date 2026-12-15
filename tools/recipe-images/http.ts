// TOOLING (not shipped in the app): the small web-request helpers the recipe-image scripts share.
// Wiring only (it talks to the network), so it is checked by running the scripts, not by Jest.

// A generic name: it says what the traffic is for and carries no personal details.
export const USER_AGENT = 'RecipeMakerStudentProject/1.0 (coursework; recipe image feasibility check)';
export const MAX_PAGE_BYTES = 5_000_000;
export const MAX_IMAGE_BYTES = 10_000_000;
const REQUEST_TIMEOUT_MS = 20_000;

export async function get(url: string, accept: string): Promise<Response> {
  return fetch(url, {
    headers: { 'User-Agent': USER_AGENT, Accept: accept },
    redirect: 'follow',
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });
}

/** Reads a response body, giving up (null) when it is larger than the limit. */
export async function readBody(response: Response, maxBytes: number): Promise<Buffer | null> {
  const declared = Number(response.headers.get('content-length'));
  if (declared > maxBytes) return null;
  const body = Buffer.from(await response.arrayBuffer());
  return body.length > maxBytes ? null : body;
}
