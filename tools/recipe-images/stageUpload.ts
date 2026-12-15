// TOOLING (not shipped in the app): Phase 7, gather the photos for the image host (a GitHub Pages repo).
//
// Copies every file recipes.db's recipe_images names from tools/recipe-images/out/images/ into the folder given,
// with a .nojekyll (so GitHub Pages serves the files as they are) and a robots.txt (so search engines don't list
// them). Files already in the folder are kept: names include a content hash, so an older app version's photos
// stay valid. It stops, copying nothing, if any named file is missing.
//
//   node tools/recipe-images/stageUpload.ts ../recipemaker-photos
//
// Then commit and push that folder's repo; the photos are at https://<user>.github.io/recipemaker-photos/<file>.
// This is wiring around the tested uploadFileNames, checked by running it.
import { copyFileSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { ROBOTS_TXT, uploadFileNames, type PhotoFileRow } from './uploadFiles.ts';

const DB = 'assets/data/recipes.db';
const IMAGES = 'tools/recipe-images/out/images';

function main() {
  const target = process.argv[2];
  if (!target) throw new Error('Name the folder to copy the photos into, e.g. ../recipemaker-photos');

  const db = new DatabaseSync(DB, { readOnly: true });
  const rows = db.prepare('SELECT thumb_key, banner_key FROM recipe_images').all() as PhotoFileRow[];
  db.close();
  const names = uploadFileNames(rows);

  const missing = names.filter((name) => !existsSync(join(IMAGES, name)));
  if (missing.length > 0) {
    throw new Error(`${missing.length} files named in ${DB} are not in ${IMAGES} (first: ${missing[0]}). Run resize.ts on this PC first.`);
  }

  mkdirSync(target, { recursive: true });
  for (const name of names) copyFileSync(join(IMAGES, name), join(target, name));
  writeFileSync(join(target, '.nojekyll'), '');
  writeFileSync(join(target, 'robots.txt'), ROBOTS_TXT);
  console.log(`Copied ${names.length} photos (from ${rows.length} recipes) into ${target}, with .nojekyll and robots.txt.`);
}

try {
  main();
} catch (error) {
  // An exit code, not process.exit(), so the message is written out before Node stops.
  console.error(`Stopped: ${(error as Error).message}`);
  process.exitCode = 1;
}
