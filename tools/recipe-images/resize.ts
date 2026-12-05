// TOOLING (not shipped in the app): Phase 3, resize the downloaded originals.
//
// For every usable recipe in the manifest (minus the ids in reject.txt), makes a 192 x 192 WebP thumbnail
// and, for full-tier images, a 720 x 370 WebP banner, each compressed until it fits its budget. It also
// makes a ThumbHash (a blurred stand-in about 25 bytes long) from the whole photo. Then it writes:
//   tools/recipe-images/images.jsonl          one line per recipe: file names, sizes, blur (committed)
//   tools/recipe-images/out/images/           the WebP files, ready to upload (git-ignored)
//   tools/recipe-images/out/contact-sheet.html every photo beside its recipe's name, to check by eye
//
//   node tools/recipe-images/resize.ts [--db assets/data/recipes.db]
//                                      [--manifest tools/recipe-images/manifest.jsonl]
//                                      [--reject tools/recipe-images/reject.txt]
//                                      [--raw tools/recipe-images/out/raw]
//                                      [--out tools/recipe-images/out]
//                                      [--record tools/recipe-images/images.jsonl]
//
// It needs no internet and is safe to run again: it rebuilds every output from the originals each time.
// This is wiring around the tested pieces (resizePlan, rejectList, resizedImages, contactSheet), so it is
// checked by running it, not by Jest.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import sharp, { type Sharp } from 'sharp';
import { rgbaToThumbHash } from 'thumbhash';
import { contactSheetHtml, type SheetEntry } from './contactSheet.ts';
import { parseManifest } from './manifest.ts';
import { parseRejectList } from './rejectList.ts';
import { summarizeResized, toResizedLine, type ResizedImage } from './resizedImages.ts';
import {
  BANNER_BUDGET,
  bannerSize,
  blurSourceSize,
  imageFileName,
  nextQuality,
  resizeJobs,
  START_QUALITY,
  THUMB_BUDGET,
  THUMB_SIZE,
  type ImageKind,
} from './resizePlan.ts';

function readArgs(argv: string[]) {
  const value = (name: string, fallback: string) => {
    const at = argv.indexOf(`--${name}`);
    return at !== -1 && argv[at + 1] ? argv[at + 1] : fallback;
  };
  return {
    db: value('db', 'assets/data/recipes.db'),
    manifest: value('manifest', 'tools/recipe-images/manifest.jsonl'),
    reject: value('reject', 'tools/recipe-images/reject.txt'),
    raw: value('raw', 'tools/recipe-images/out/raw'),
    out: value('out', 'tools/recipe-images/out'),
    record: value('record', 'tools/recipe-images/images.jsonl'),
  };
}

/** Encodes WebP at falling quality until it fits the budget (or the quality reaches its lowest). */
async function encodeWithinBudget(pipeline: Sharp, budget: number): Promise<Buffer> {
  let quality: number | null = START_QUALITY;
  let bytes = Buffer.alloc(0);
  while (quality !== null) {
    bytes = await pipeline.clone().webp({ quality, effort: 6 }).toBuffer();
    quality = nextQuality(quality, bytes.length, budget);
  }
  return bytes;
}

/** Writes one WebP file, named by its content hash. Returns its name and size. */
function save(dir: string, recipeId: number, kind: ImageKind, bytes: Buffer): { key: string; size: number } {
  const key = imageFileName(recipeId, kind, createHash('sha256').update(bytes).digest('hex'));
  writeFileSync(`${dir}/${key}`, bytes);
  return { key, size: bytes.length };
}

/** The ThumbHash of the whole upright photo, in base64. */
async function blurOf(original: Buffer, width: number, height: number): Promise<string> {
  const size = blurSourceSize(width, height);
  const rgba = await sharp(original, { autoOrient: true }).resize(size.width, size.height, { fit: 'fill' }).ensureAlpha().raw().toBuffer();
  return Buffer.from(rgbaToThumbHash(size.width, size.height, rgba)).toString('base64');
}

async function main() {
  const args = readArgs(process.argv.slice(2));
  const rejected = existsSync(args.reject) ? parseRejectList(readFileSync(args.reject, 'utf8')) : new Set<number>();
  const jobs = resizeJobs(parseManifest(readFileSync(args.manifest, 'utf8')), rejected);

  const db = new DatabaseSync(args.db, { readOnly: true });
  const names = new Map(
    (db.prepare('SELECT recipe_id, recipe_name FROM recipes').all() as { recipe_id: number; recipe_name: string }[]).map((row) => [row.recipe_id, row.recipe_name]),
  );
  db.close();

  // Rebuilt from scratch each run, so a rejected recipe's old files never get uploaded.
  const imagesDir = `${args.out}/images`;
  mkdirSync(imagesDir, { recursive: true });
  for (const file of readdirSync(imagesDir)) if (file.endsWith('.webp')) rmSync(`${imagesDir}/${file}`);

  console.error(`${jobs.length} images to resize (${rejected.size} rejected by hand).`);
  const results: ResizedImage[] = [];
  const failures: string[] = [];
  for (const [index, job] of jobs.entries()) {
    try {
      const original = readFileSync(`${args.raw}/${job.rawFile}`);
      // autoOrient turns a phone photo upright from its EXIF data before cropping; width and height are its upright size.
      const upright = sharp(original, { autoOrient: true });
      const { width, height } = (await upright.metadata()).autoOrient;
      const thumb = save(
        imagesDir,
        job.recipeId,
        'thumb',
        await encodeWithinBudget(upright.clone().resize(THUMB_SIZE, THUMB_SIZE, { fit: 'cover', position: sharp.strategy.attention }), THUMB_BUDGET),
      );
      let banner: { key: string; size: number } | undefined;
      if (job.kinds.includes('banner')) {
        const size = bannerSize(width, height);
        banner = save(
          imagesDir,
          job.recipeId,
          'banner',
          await encodeWithinBudget(upright.clone().resize(size.width, size.height, { fit: 'cover', position: sharp.strategy.attention }), BANNER_BUDGET),
        );
      }
      results.push({
        recipeId: job.recipeId,
        tier: job.tier,
        host: job.host,
        sourceImageUrl: job.imageUrl,
        thumbKey: thumb.key,
        thumbBytes: thumb.size,
        ...(banner ? { bannerKey: banner.key, bannerBytes: banner.size } : {}),
        blur: await blurOf(original, width, height),
      });
      if ((index + 1) % 50 === 0) console.error(`  ${index + 1}/${jobs.length}`);
    } catch (error) {
      failures.push(`#${job.recipeId} (${job.rawFile}): ${(error as Error).message}`);
    }
  }

  writeFileSync(`${args.record}.tmp`, results.map(toResizedLine).join(''));
  renameSync(`${args.record}.tmp`, args.record);

  const entries: SheetEntry[] = results.map((image) => ({
    recipeId: image.recipeId,
    name: names.get(image.recipeId) ?? '(not in recipes.db)',
    host: image.host,
    thumbFile: `images/${image.thumbKey}`,
    ...(image.bannerKey ? { bannerFile: `images/${image.bannerKey}` } : {}),
  }));
  writeFileSync(`${args.out}/contact-sheet.html`, contactSheetHtml(entries));

  const summary = summarizeResized(results);
  const kb = (bytes: number) => `${(bytes / 1024).toFixed(1)} KB`;
  console.log(`Resized ${summary.images} recipes (${summary.banners} with a banner) into ${imagesDir}`);
  console.log(`  thumbnails: ${kb(summary.thumbBytes / Math.max(1, summary.images))} average`);
  console.log(`  banners:    ${kb(summary.bannerBytes / Math.max(1, summary.banners))} average`);
  console.log(`  total:      ${(summary.totalBytes / 1024 / 1024).toFixed(1)} MB`);
  if (summary.overBudget.length) console.log(`  still over budget at the lowest quality: ${summary.overBudget.length} recipes (their sizes are in ${args.record})`);
  if (failures.length) console.log(`  failed (${failures.length}):\n    ${failures.join('\n    ')}`);
  console.log(`Record: ${args.record}`);
  console.log(`Check by eye: ${args.out}/contact-sheet.html`);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
