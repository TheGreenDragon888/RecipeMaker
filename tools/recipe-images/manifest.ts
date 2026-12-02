// TOOLING (not shipped in the app): the fetch run's record of what happened to each recipe, one JSON
// line per recipe. Written as the run goes, so an interrupted run can pick up where it stopped.
import type { ImageTier } from './imageTier.ts';
import type { SourceRow } from './sampleByHost.ts';

export type FetchStatus =
  | 'ok' // an image was downloaded and is big enough
  | 'no-image' // the page has no usable image
  | 'too-small' // the image is too small even for a thumbnail
  | 'repeated' // the same image belongs to several recipes (a logo or placeholder)
  | 'gone' // the page is gone (404 or 410)
  | 'blocked' // the site refused us; we stopped asking
  | 'skipped' // a site on the skip list, not asked at all
  | 'error'; // a temporary problem; the next run tries again

const STATUSES: ReadonlySet<string> = new Set(['ok', 'no-image', 'too-small', 'repeated', 'gone', 'blocked', 'skipped', 'error']);

export interface ManifestRecord {
  recipeId: number;
  host: string;
  pageUrl: string;
  status: FetchStatus;
  detail?: string;
  imageUrl?: string;
  imageSource?: string;
  width?: number;
  height?: number;
  tier?: ImageTier;
  sha256?: string;
  /** Where the downloaded original is kept, relative to the run's output folder. */
  rawFile?: string;
}

export function toLine(record: ManifestRecord): string {
  return `${JSON.stringify(record)}\n`;
}

function isRecord(value: unknown): value is ManifestRecord {
  if (value === null || typeof value !== 'object') return false;
  const v = value as Record<string, unknown>;
  return typeof v.recipeId === 'number' && typeof v.host === 'string' && typeof v.pageUrl === 'string' && typeof v.status === 'string' && STATUSES.has(v.status);
}

/** Reads the manifest. A later line for a recipe replaces an earlier one; bad lines are ignored. */
export function parseManifest(text: string): ManifestRecord[] {
  const byRecipe = new Map<number, ManifestRecord>();
  for (const line of text.split('\n')) {
    if (line.trim() === '') continue;
    try {
      const value: unknown = JSON.parse(line);
      if (isRecord(value)) byRecipe.set(value.recipeId, value);
    } catch {
      // not a record: ignore it
    }
  }
  return [...byRecipe.values()].sort((a, b) => a.recipeId - b.recipeId);
}

/** Recipes still to do: no record yet, or the last try ended in a temporary error. */
export function selectPending(rows: SourceRow[], records: ManifestRecord[]): SourceRow[] {
  const done = new Set(records.filter((record) => record.status !== 'error').map((record) => record.recipeId));
  return rows.filter((row) => !done.has(row.recipeId));
}

/** An image that two or more recipes share is a logo or placeholder, not the dish. */
export function markDuplicates(records: ManifestRecord[]): ManifestRecord[] {
  const recipesByImage = new Map<string, Set<number>>();
  for (const record of records) {
    if (record.status !== 'ok' || !record.sha256) continue;
    recipesByImage.set(record.sha256, (recipesByImage.get(record.sha256) ?? new Set()).add(record.recipeId));
  }
  return records.map((record) =>
    record.status === 'ok' && record.sha256 && (recipesByImage.get(record.sha256)?.size ?? 0) >= 2
      ? { ...record, status: 'repeated', detail: 'the same image is shared by several recipes' }
      : record,
  );
}
