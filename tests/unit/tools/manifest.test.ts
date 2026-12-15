// TOOLING: the fetch run's record of what happened to each recipe (tools/recipe-images/manifest.ts).
import { markDuplicates, parseManifest, selectPending, toLine, type ManifestRecord } from '../../../tools/recipe-images/manifest';

const record = (recipeId: number, status: ManifestRecord['status'], extra: Partial<ManifestRecord> = {}): ManifestRecord => ({
  recipeId,
  host: 'a.com',
  pageUrl: `https://a.com/r/${recipeId}`,
  status,
  ...extra,
});
const row = (recipeId: number) => ({ recipeId, sourceUrl: `https://a.com/r/${recipeId}` });

describe('toLine and parseManifest', () => {
  it('writes one record as one line of JSON ending in a newline', () => {
    const line = toLine(record(1, 'no-image'));
    expect(line.endsWith('\n')).toBe(true);
    expect(line.trim().split('\n')).toHaveLength(1);
  });

  it('reads back what it wrote', () => {
    const records = [record(1, 'ok', { width: 800, height: 600, sha256: 'x', tier: 'full' }), record(2, 'gone')];
    expect(parseManifest(records.map(toLine).join(''))).toEqual(records);
  });

  it('ignores blank lines and lines that are not valid records', () => {
    const text = `\n${toLine(record(1, 'gone'))}not json\n{"recipeId":"x"}\n`;
    expect(parseManifest(text)).toEqual([record(1, 'gone')]);
  });

  it('lets a later record for a recipe replace an earlier one', () => {
    const text = toLine(record(1, 'error', { detail: 'timeout' })) + toLine(record(1, 'ok'));
    expect(parseManifest(text)).toEqual([record(1, 'ok')]);
  });

  it('lists records in recipe id order', () => {
    expect(parseManifest(toLine(record(5, 'gone')) + toLine(record(2, 'gone'))).map((r) => r.recipeId)).toEqual([2, 5]);
  });
});

describe('selectPending', () => {
  it('picks recipes that have no record yet', () => {
    expect(selectPending([row(1), row(2)], [record(1, 'ok')]).map((r) => r.recipeId)).toEqual([2]);
  });

  it('picks again a recipe whose last try ended in a temporary error', () => {
    expect(selectPending([row(1)], [record(1, 'error', { detail: 'timeout' })])).toHaveLength(1);
  });

  it.each(['ok', 'no-image', 'too-small', 'repeated', 'gone', 'blocked', 'skipped'] as const)('leaves a recipe recorded as %s alone', (status) => {
    expect(selectPending([row(1)], [record(1, status)])).toEqual([]);
  });

  it('picks everything when there is no manifest yet', () => {
    expect(selectPending([row(1), row(2)], [])).toHaveLength(2);
  });
});

describe('markDuplicates', () => {
  const ok = (id: number, sha256: string) => record(id, 'ok', { sha256, width: 800, height: 600, tier: 'full' });

  it('marks an image that two recipes share as repeated', () => {
    const marked = markDuplicates([ok(1, 'logo'), ok(2, 'logo'), ok(3, 'photo')]);
    expect(marked.map((r) => r.status)).toEqual(['repeated', 'repeated', 'ok']);
  });

  it('keeps the reason on a repeated record', () => {
    expect(markDuplicates([ok(1, 'logo'), ok(2, 'logo')])[0].detail).toMatch(/shared/i);
  });

  it('leaves records that are not ok alone', () => {
    expect(markDuplicates([record(1, 'no-image'), ok(2, 'photo')]).map((r) => r.status)).toEqual(['no-image', 'ok']);
  });

  it('does not change the list it was given', () => {
    const records = [ok(1, 'logo'), ok(2, 'logo')];
    markDuplicates(records);
    expect(records[0].status).toBe('ok');
  });
});
