// TOOLING (not shipped in the app): Phase 1, the feasibility sample.
//
// Picks a small, spread-out sample of recipes (a few from every source site), fetches each recipe's page
// politely, finds its main image, downloads it, and reports how many recipes give a usable image.
// It changes nothing in the app or in recipes.db (the database is opened read-only).
//
//   node tools/recipe-images/sample.ts [--db assets/data/recipes.db] [--out tools/recipe-images/out]
//                                      [--total 150] [--min 3] [--delay-ms 1000]
//
// Politeness rules: robots.txt is obeyed; at most one request per second to each site (sites run side by
// side); a site that answers 403 or 429 is left alone for the rest of the run. Nothing tries to get around
// a block. This is wiring around the tested pieces, so it is checked by running it, not by Jest.
import { createHash } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import sharp, { type Metadata } from 'sharp';
import { HostPacer } from './hostPacer.ts';
import { pickImage } from './pickImage.ts';
import { isAllowedByRobots } from './robots.ts';
import { hostOf, sampleByHost, type SourceRow } from './sampleByHost.ts';
import { formatReport, markRepeatedImages, summarizeSample, type SampleResult } from './sampleReport.ts';

// A generic name: it says what the traffic is for and carries no personal details.
const USER_AGENT = 'RecipeMakerStudentProject/1.0 (coursework; recipe image feasibility check)';
const MIN_WIDTH = 400;
const MAX_PAGE_BYTES = 5_000_000;
const MAX_IMAGE_BYTES = 10_000_000;
const REQUEST_TIMEOUT_MS = 20_000;

interface DetailedResult extends SampleResult {
  pageUrl: string;
  imageUrl?: string;
  imageSource?: string;
  savedAs?: string;
}

function readArgs(argv: string[]) {
  const value = (name: string, fallback: string) => {
    const at = argv.indexOf(`--${name}`);
    return at !== -1 && argv[at + 1] ? argv[at + 1] : fallback;
  };
  return {
    db: value('db', 'assets/data/recipes.db'),
    out: value('out', 'tools/recipe-images/out'),
    total: Number(value('total', '150')),
    minPerHost: Number(value('min', '3')),
    delayMs: Number(value('delay-ms', '1000')),
  };
}

async function get(url: string, accept: string): Promise<Response> {
  return fetch(url, {
    headers: { 'User-Agent': USER_AGENT, Accept: accept },
    redirect: 'follow',
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });
}

/** Reads a response body, giving up (null) when it is larger than the limit. */
async function readBody(response: Response, maxBytes: number): Promise<Buffer | null> {
  const declared = Number(response.headers.get('content-length'));
  if (declared > maxBytes) return null;
  const body = Buffer.from(await response.arrayBuffer());
  return body.length > maxBytes ? null : body;
}

async function main() {
  const args = readArgs(process.argv.slice(2));
  const db = new DatabaseSync(args.db, { readOnly: true });
  const rows = (db.prepare('SELECT recipe_id, source_url FROM recipes ORDER BY recipe_id').all() as { recipe_id: number; source_url: string }[]).map(
    (row): SourceRow => ({ recipeId: row.recipe_id, sourceUrl: row.source_url }),
  );
  db.close();

  const sample = sampleByHost(rows, { total: args.total, minPerHost: args.minPerHost });
  console.error(`Sampling ${sample.length} of ${rows.length} recipes from ${new Set(sample.map((r) => hostOf(r.sourceUrl))).size} sites.`);

  mkdirSync(`${args.out}/images`, { recursive: true });
  const pacer = new HostPacer(args.delayMs);
  const results: DetailedResult[] = [];
  let done = 0;

  const byHost = new Map<string, SourceRow[]>();
  for (const row of sample) byHost.set(hostOf(row.sourceUrl), [...(byHost.get(hostOf(row.sourceUrl)) ?? []), row]);

  async function runHost(host: string, hostRows: SourceRow[]) {
    let blocked: string | null = null; // set once the site refuses us; the rest of its recipes are not fetched
    let unreachable: string | null = null; // the site could not be reached at all (our network, not a refusal)
    let robots = '';

    try {
      await pacer.wait(host);
      const origin = new URL(hostRows[0].sourceUrl).origin;
      const response = await get(`${origin}/robots.txt`, 'text/plain');
      if (response.status === 401 || response.status === 403 || response.status === 429) blocked = `robots.txt answered ${response.status}`;
      else if (response.status >= 500) blocked = `robots.txt answered ${response.status}`;
      else if (response.ok) robots = (await readBody(response, 1_000_000))?.toString('utf8') ?? '';
    } catch (error) {
      unreachable = `robots.txt could not be read (${(error as Error).message})`;
    }

    for (const row of hostRows) {
      const result: DetailedResult = { recipeId: row.recipeId, host, pageUrl: row.sourceUrl, outcome: { status: 'page-error' } };
      results.push(result);
      try {
        const { pathname, search } = new URL(row.sourceUrl);
        if (unreachable) {
          result.outcome = { status: 'page-error', detail: unreachable };
        } else if (blocked) {
          result.outcome = { status: 'blocked-http', detail: blocked };
        } else if (!isAllowedByRobots(robots, USER_AGENT, pathname + search)) {
          result.outcome = { status: 'blocked-robots' };
        } else {
          await fetchOne(result, row.sourceUrl, host, pacer, args.out);
          if (result.outcome.status === 'blocked-http') blocked = result.outcome.detail ?? 'refused';
        }
      } catch (error) {
        result.outcome = { status: 'page-error', detail: (error as Error).message };
      }
      console.error(`[${++done}/${sample.length}] ${host} #${row.recipeId} ${result.outcome.status}`);
    }
  }

  await Promise.all([...byHost.entries()].map(([host, hostRows]) => runHost(host, hostRows)));

  const judged = markRepeatedImages(results).sort((a, b) => a.recipeId - b.recipeId);
  const summary = summarizeSample(judged);
  writeFileSync(`${args.out}/sample-results.json`, JSON.stringify({ summary, results: judged }, null, 2));
  console.log(formatReport(summary));
  console.log(`\nDetails: ${args.out}/sample-results.json    Downloaded images to look at: ${args.out}/images/`);
}

/** Fetches one recipe page and its image, and records what happened on `result`. */
async function fetchOne(result: DetailedResult, pageUrl: string, host: string, pacer: HostPacer, outDir: string) {
  await pacer.wait(host);
  const page = await get(pageUrl, 'text/html');
  if (page.status === 403 || page.status === 429) {
    result.outcome = { status: 'blocked-http', detail: `page answered ${page.status}` };
    return;
  }
  if (!page.ok) {
    result.outcome = { status: 'page-error', detail: `page answered ${page.status}` };
    return;
  }
  const html = (await readBody(page, MAX_PAGE_BYTES))?.toString('utf8');
  if (!html) {
    result.outcome = { status: 'page-error', detail: 'page too large' };
    return;
  }

  const candidate = pickImage(html, page.url || pageUrl);
  if (!candidate) {
    result.outcome = { status: 'no-image' };
    return;
  }
  result.imageUrl = candidate.url;
  result.imageSource = candidate.source;

  await pacer.wait(hostOf(candidate.url));
  const image = await get(candidate.url, 'image/*');
  if (!image.ok) {
    result.outcome = { status: 'image-error', detail: `image answered ${image.status}` };
    return;
  }
  const bytes = await readBody(image, MAX_IMAGE_BYTES);
  if (!bytes) {
    result.outcome = { status: 'image-error', detail: 'image too large' };
    return;
  }

  let metadata: Metadata;
  try {
    metadata = await sharp(bytes).metadata();
  } catch {
    result.outcome = { status: 'image-error', detail: 'not a readable image' };
    return;
  }
  const width = metadata.width ?? 0;
  const height = metadata.height ?? 0;
  if (width < MIN_WIDTH) {
    result.outcome = { status: 'too-small', detail: `${width}x${height}` };
    return;
  }
  result.outcome = { status: 'ok', width, height, sha256: createHash('sha256').update(bytes).digest('hex') };
  result.savedAs = `images/${result.recipeId}.${metadata.format ?? 'img'}`;
  writeFileSync(`${outDir}/${result.savedAs}`, bytes);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
