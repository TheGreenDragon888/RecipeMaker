// TOOLING (not shipped in the app): choose the same small, spread-out set of recipes every time,
// with a few from every source site, so a trial run shows how each site behaves.

export interface SourceRow {
  recipeId: number;
  sourceUrl: string;
}

export interface SampleOptions {
  /** About how many recipes to pick overall (small sites round this up to the minimum). */
  total: number;
  /** At least this many from each host, or all of them when it has fewer. */
  minPerHost: number;
}

/** The site a URL belongs to: lower case, without a leading "www.". */
export function hostOf(url: string): string {
  return new URL(url).hostname.toLowerCase().replace(/^www\./, '');
}

export function sampleByHost(rows: SourceRow[], { total, minPerHost }: SampleOptions): SourceRow[] {
  const byHost = new Map<string, SourceRow[]>();
  for (const row of [...rows].sort((a, b) => a.recipeId - b.recipeId)) {
    const host = hostOf(row.sourceUrl);
    byHost.set(host, [...(byHost.get(host) ?? []), row]);
  }

  const picked: SourceRow[] = [];
  for (const hostRows of byHost.values()) {
    const share = Math.round((hostRows.length * total) / rows.length);
    const count = Math.min(hostRows.length, Math.max(minPerHost, share));
    for (let i = 0; i < count; i++) picked.push(hostRows[Math.floor((i * hostRows.length) / count)]);
  }
  return picked.sort((a, b) => a.recipeId - b.recipeId);
}
