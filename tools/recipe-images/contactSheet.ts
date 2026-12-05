// TOOLING (not shipped in the app): a web page of every resized photo beside its recipe's name, so a person
// can spot a wrong photo (tableware, a logo, another dish) before anything is uploaded. No rule catches a
// wrong photo that only one recipe uses; only looking does.

export interface SheetEntry {
  recipeId: number;
  name: string;
  host: string;
  /** Paths relative to the page. */
  thumbFile: string;
  bannerFile?: string;
}

function escapeHtml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function card(entry: SheetEntry): string {
  const banner = entry.bannerFile
    ? `<img class="banner" src="${escapeHtml(entry.bannerFile)}" alt="" loading="lazy">`
    : '<div class="banner none">thumbnail only</div>';
  return `<figure>
  <div class="pics"><img class="thumb" src="${escapeHtml(entry.thumbFile)}" alt="" loading="lazy">${banner}</div>
  <figcaption><b>#${entry.recipeId}</b> ${escapeHtml(entry.name)}<br><small>${escapeHtml(entry.host)}</small></figcaption>
</figure>`;
}

export function contactSheetHtml(entries: SheetEntry[]): string {
  const sorted = [...entries].sort((a, b) => a.recipeId - b.recipeId);
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>Recipe photos: contact sheet (${sorted.length})</title>
<style>
  body { font-family: system-ui, sans-serif; margin: 16px; background: #faf7f2; color: #222; }
  main { display: grid; grid-template-columns: repeat(auto-fill, minmax(330px, 1fr)); gap: 12px; }
  figure { margin: 0; background: #fff; border-radius: 10px; padding: 8px; box-shadow: 0 1px 3px #0002; }
  .pics { display: flex; gap: 6px; align-items: center; }
  .thumb { width: 76px; height: 76px; border-radius: 8px; object-fit: cover; }
  .banner { width: 230px; height: 118px; border-radius: 6px; object-fit: cover; }
  .none { display: flex; align-items: center; justify-content: center; background: #e8eef5; color: #667; font-size: 12px; }
  figcaption { font-size: 13px; margin-top: 6px; }
</style>
</head>
<body>
<h1>Recipe photos (${sorted.length})</h1>
<p>Check that each photo shows its recipe. Put the id of each wrong one on its own line in
<code>tools/recipe-images/reject.txt</code> (a note may follow a #), then run resize.ts again.</p>
<main>
${sorted.map(card).join('\n')}
</main>
</body>
</html>
`;
}
