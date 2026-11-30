// TOOLING: choosing the feasibility sample (tools/recipe-images/sampleByHost.ts).
import { hostOf, sampleByHost, type SourceRow } from '../../../tools/recipe-images/sampleByHost';

/** `count` recipes on one host, with ids starting at `firstId`. */
function rowsOn(host: string, count: number, firstId: number): SourceRow[] {
  return Array.from({ length: count }, (_, i) => ({ recipeId: firstId + i, sourceUrl: `https://${host}/r/${firstId + i}` }));
}

const hostsIn = (rows: SourceRow[]) => rows.map((row) => hostOf(row.sourceUrl));
const countOf = (rows: SourceRow[], host: string) => hostsIn(rows).filter((h) => h === host).length;

describe('hostOf', () => {
  it('returns the host in lower case', () => {
    expect(hostOf('https://Example.COM/a')).toBe('example.com');
  });

  it('drops a leading www.', () => {
    expect(hostOf('https://www.example.com/a')).toBe('example.com');
  });

  it('treats http and https the same', () => {
    expect(hostOf('http://example.com/a')).toBe('example.com');
  });
});

describe('sampleByHost', () => {
  const rows = [...rowsOn('big.com', 1000, 1), ...rowsOn('mid.com', 100, 2000), ...rowsOn('tiny.com', 2, 3000)];

  it('returns nothing for no recipes', () => {
    expect(sampleByHost([], { total: 10, minPerHost: 3 })).toEqual([]);
  });

  it('takes every recipe of a host that has no more than the minimum', () => {
    expect(countOf(sampleByHost(rows, { total: 50, minPerHost: 3 }), 'tiny.com')).toBe(2);
  });

  it('takes at least the minimum from a small host', () => {
    const small = [...rowsOn('big.com', 1000, 1), ...rowsOn('small.com', 10, 2000)];
    expect(countOf(sampleByHost(small, { total: 20, minPerHost: 3 }), 'small.com')).toBeGreaterThanOrEqual(3);
  });

  it('takes more from a bigger host, in proportion to its size', () => {
    const sample = sampleByHost(rows, { total: 110, minPerHost: 3 });
    expect(countOf(sample, 'big.com')).toBe(100);
    expect(countOf(sample, 'mid.com')).toBe(10);
  });

  it('never takes more than a host has', () => {
    expect(sampleByHost(rows, { total: 100000, minPerHost: 3 })).toHaveLength(rows.length);
  });

  it('spreads its picks over the host instead of taking the first ones', () => {
    const picked = sampleByHost(rowsOn('big.com', 100, 1), { total: 4, minPerHost: 4 }).map((row) => row.recipeId);
    expect(picked).toEqual([1, 26, 51, 76]);
  });

  it('gives the same sample every time', () => {
    expect(sampleByHost(rows, { total: 60, minPerHost: 3 })).toEqual(sampleByHost([...rows].reverse(), { total: 60, minPerHost: 3 }));
  });

  it('lists the sample in recipe id order, each recipe once', () => {
    const ids = sampleByHost(rows, { total: 60, minPerHost: 3 }).map((row) => row.recipeId);
    expect(ids).toEqual([...new Set(ids)].sort((a, b) => a - b));
  });

  it('counts www and bare host names as one host', () => {
    const mixed = [
      { recipeId: 1, sourceUrl: 'https://www.a.com/1' },
      { recipeId: 2, sourceUrl: 'https://a.com/2' },
      { recipeId: 3, sourceUrl: 'https://www.a.com/3' },
      { recipeId: 4, sourceUrl: 'https://a.com/4' },
    ];
    expect(sampleByHost(mixed, { total: 1, minPerHost: 2 })).toHaveLength(2);
  });
});
