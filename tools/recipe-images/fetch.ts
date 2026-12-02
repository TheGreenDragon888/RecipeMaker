// TOOLING (not shipped in the app): Phase 2, fetch the recipe images.
//
// For every recipe not yet done, fetches its page politely, finds its main image, downloads it, and
// records what happened in a manifest (one JSON line per recipe). The originals are kept in the
// git-ignored output folder for the next phase (resizing). It changes nothing in the app or in
// recipes.db (the database is opened read-only).
//
//   node tools/recipe-images/fetch.ts [--db assets/data/recipes.db]
//                                     [--manifest tools/recipe-images/manifest.jsonl]
//                                     [--raw tools/recipe-images/out/raw]
//                                     [--delay-ms 1000] [--limit-per-host N]
//
// It can be stopped and started again: recipes already recorded are not asked again (a recipe whose
// last try hit a temporary error is). Delete a recipe's line from the manifest to try it again.
//
// Politeness rules: robots.txt is obeyed; at most one request per second to each site (sites run side by
// side); sites on the skip list (hostPolicy.ts) are not asked at all; a site that answers 401, 402, 403 or
// 429 is left alone for the rest of the run. Nothing tries to get around a block. This is wiring around
// the tested pieces, so it is checked by running it, not by Jest.
import { createHash } from 'node:crypto';
import { appendFileSync, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import sharp, { type Metadata } from 'sharp';
import { HostPacer } from './hostPacer.ts';
import { skipReason } from './hostPolicy.ts';
import { get, MAX_IMAGE_BYTES, MAX_PAGE_BYTES, readBody, USER_AGENT } from './http.ts';
import { tierForSize } from './imageTier.ts';
import { markDuplicates, parseManifest, selectPending, toLine, type ManifestRecord } from './manifest.ts';
import { pickImage } from './pickImage.ts';
import { isRefusalStatus } from './refusal.ts';
import { isAllowedByRobots } from './robots.ts';
import { hostOf, type SourceRow } from './sampleByHost.ts';

function readArgs(argv: string[]) {
  const value = (name: string, fallback: string) => {
    const at = argv.indexOf(`--${name}`);
    return at !== -1 && argv[at + 1] ? argv[at + 1] : fallback;
  };
  const limit = Number(value('limit-per-host', '0'));
  return {
    db: value('db', 'assets/data/recipes.db'),
    manifest: value('manifest', 'tools/recipe-images/manifest.jsonl'),
    raw: value('raw', 'tools/recipe-images/out/raw'),
    delayMs: Number(value('delay-ms', '1000')),
    limitPerHost: limit > 0 ? limit : Infinity,
  };
}

interface Outcome {
  record: ManifestRecord;
  /** The site refused us: stop asking it for the rest of the run. */
  refused: boolean;
}

/** Fetches one recipe page and its image. Never throws: every problem becomes a record. */
async function fetchRecipe(row: SourceRow, host: string, robots: string, pacer: HostPacer, rawDir: string): Promise<Outcome> {
  const base = { recipeId: row.recipeId, host, pageUrl: row.sourceUrl };
  const done = (record: Omit<ManifestRecord, 'recipeId' | 'host' | 'pageUrl'>, refused = false): Outcome => ({ record: { ...base, ...record }, refused });

  try {
    const { pathname, search } = new URL(row.sourceUrl);
    if (!isAllowedByRobots(robots, USER_AGENT, pathname + search)) return done({ status: 'blocked', detail: 'robots.txt disallows this page' });

    await pacer.wait(host);
    const page = await get(row.sourceUrl, 'text/html');
    if (isRefusalStatus(page.status)) return done({ status: 'blocked', detail: `site answered ${page.status}` }, true);
    if (page.status === 404 || page.status === 410) return done({ status: 'gone', detail: `page answered ${page.status}` });
    if (!page.ok) return done({ status: 'error', detail: `page answered ${page.status}` });
    const html = (await readBody(page, MAX_PAGE_BYTES))?.toString('utf8');
    if (!html) return done({ status: 'error', detail: 'page too large' });

    const candidate = pickImage(html, page.url || row.sourceUrl);
    if (!candidate) return done({ status: 'no-image' });
    const found = { imageUrl: candidate.url, imageSource: candidate.source };

    await pacer.wait(hostOf(candidate.url));
    const image = await get(candidate.url, 'image/*');
    if (isRefusalStatus(image.status)) return done({ status: 'error', detail: `image answered ${image.status}`, ...found });
    if (image.status === 404 || image.status === 410) return done({ status: 'no-image', detail: `image link is dead (${image.status})`, ...found });
    if (!image.ok) return done({ status: 'error', detail: `image answered ${image.status}`, ...found });
    const bytes = await readBody(image, MAX_IMAGE_BYTES);
    if (!bytes) return done({ status: 'no-image', detail: 'image too large', ...found });

    let metadata: Metadata;
    try {
      metadata = await sharp(bytes).metadata();
    } catch {
      return done({ status: 'no-image', detail: 'not a readable image', ...found });
    }
    const width = metadata.width ?? 0;
    const height = metadata.height ?? 0;
    const tier = tierForSize(width, height);
    if (!tier) return done({ status: 'too-small', detail: `${width}x${height}`, width, height, ...found });

    const rawFile = `${row.recipeId}.${metadata.format ?? 'img'}`;
    writeFileSync(`${rawDir}/${rawFile}`, bytes);
    return done({ status: 'ok', width, height, tier, sha256: createHash('sha256').update(bytes).digest('hex'), rawFile, ...found });
  } catch (error) {
    return done({ status: 'error', detail: (error as Error).message });
  }
}

async function main() {
  const args = readArgs(process.argv.slice(2));
  const db = new DatabaseSync(args.db, { readOnly: true });
  const rows = (db.prepare('SELECT recipe_id, source_url FROM recipes ORDER BY recipe_id').all() as { recipe_id: number; source_url: string }[]).map(
    (row): SourceRow => ({ recipeId: row.recipe_id, sourceUrl: row.source_url }),
  );
  db.close();

  mkdirSync(args.raw, { recursive: true });
  const existing = existsSync(args.manifest) ? parseManifest(readFileSync(args.manifest, 'utf8')) : [];
  const pending = selectPending(rows, existing);
  console.error(`${rows.length} recipes, ${rows.length - pending.length} already done, ${pending.length} to do.`);

  const byHost = new Map<string, SourceRow[]>();
  for (const row of pending) byHost.set(hostOf(row.sourceUrl), [...(byHost.get(hostOf(row.sourceUrl)) ?? []), row]);

  const pacer = new HostPacer(args.delayMs);
  let finished = 0;
  const save = (record: ManifestRecord) => {
    appendFileSync(args.manifest, toLine(record)); // written at once, so an interrupted run loses nothing
    console.error(`[${++finished}/${pending.length}] ${record.host} #${record.recipeId} ${record.status}${record.detail ? ` (${record.detail})` : ''}`);
  };

  async function runHost(host: string, hostRows: SourceRow[]) {
    const base = (row: SourceRow) => ({ recipeId: row.recipeId, host, pageUrl: row.sourceUrl });
    const skipped = skipReason(host);
    if (skipped) {
      for (const row of hostRows) save({ ...base(row), status: 'skipped', detail: skipped });
      return;
    }

    // robots.txt is read once per site. A refusal or a failure to read it stops the whole site.
    let robots = '';
    let stop: Omit<ManifestRecord, 'recipeId' | 'host' | 'pageUrl'> | null = null;
    try {
      await pacer.wait(host);
      const response = await get(`${new URL(hostRows[0].sourceUrl).origin}/robots.txt`, 'text/plain');
      if (isRefusalStatus(response.status) || response.status >= 500) stop = { status: 'blocked', detail: `robots.txt answered ${response.status}` };
      else if (response.ok) robots = (await readBody(response, 1_000_000))?.toString('utf8') ?? '';
    } catch (error) {
      stop = { status: 'error', detail: `robots.txt could not be read (${(error as Error).message})` };
    }

    for (const row of hostRows.slice(0, args.limitPerHost)) {
      if (stop) {
        save({ ...base(row), ...stop });
        continue;
      }
      const { record, refused } = await fetchRecipe(row, host, robots, pacer, args.raw);
      save(record);
      if (refused) stop = { status: 'blocked', detail: 'the site refused us earlier in this run' };
    }
  }

  await Promise.all([...byHost.entries()].map(([host, hostRows]) => runHost(host, hostRows)));

  // Tidy the manifest: one line per recipe, in id order, with shared images marked as repeated.
  const final = markDuplicates(parseManifest(readFileSync(args.manifest, 'utf8')));
  writeFileSync(`${args.manifest}.tmp`, final.map(toLine).join(''));
  renameSync(`${args.manifest}.tmp`, args.manifest);

  const counts = new Map<string, number>();
  for (const record of final) counts.set(record.status, (counts.get(record.status) ?? 0) + 1);
  console.log(`Manifest: ${args.manifest} (${final.length} recipes)`);
  for (const [status, count] of [...counts].sort((a, b) => b[1] - a[1])) console.log(`  ${String(count).padStart(5)}  ${status}`);
  console.log(`Originals kept in ${args.raw}`);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
