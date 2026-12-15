// TOOLING (not shipped in the app): judge a feasibility sample. Which recipes gave a usable image,
// which sites are worth fetching, and whether the whole effort is worth continuing.

export type Problem = 'repeated' | 'no-image' | 'blocked-robots' | 'blocked-http' | 'page-error' | 'image-error' | 'too-small';

export type Outcome = { status: 'ok'; width: number; height: number; sha256: string } | { status: Problem; detail?: string };

export interface SampleResult {
  recipeId: number;
  host: string;
  outcome: Outcome;
}

/** A host that gives images for fewer than this share of its recipes is skipped. */
export const MIN_HOST_RATE = 0.2;
/** The whole effort goes ahead only when at least this share of the sample gives an image. */
export const MIN_OVERALL_RATE = 0.5;

export interface HostSummary {
  host: string;
  total: number;
  usable: number;
  rate: number;
  verdict: 'use' | 'skip';
  problems: Partial<Record<Problem, number>>;
}

export interface SampleSummary {
  overall: { total: number; usable: number; rate: number };
  hosts: HostSummary[];
  verdict: 'go' | 'stop';
}

/** An image that two or more different recipes share is a site logo or placeholder, not the dish. */
export function markRepeatedImages<T extends SampleResult>(results: T[]): T[] {
  const recipesByImage = new Map<string, Set<number>>();
  for (const { recipeId, outcome } of results) {
    if (outcome.status !== 'ok') continue;
    recipesByImage.set(outcome.sha256, (recipesByImage.get(outcome.sha256) ?? new Set()).add(recipeId));
  }
  return results.map((result) =>
    result.outcome.status === 'ok' && (recipesByImage.get(result.outcome.sha256)?.size ?? 0) >= 2
      ? { ...result, outcome: { status: 'repeated', detail: result.outcome.sha256 } }
      : result,
  );
}

export function summarizeSample(results: SampleResult[]): SampleSummary {
  const byHost = new Map<string, SampleResult[]>();
  for (const result of results) byHost.set(result.host, [...(byHost.get(result.host) ?? []), result]);

  const hosts: HostSummary[] = [...byHost.entries()].map(([host, hostResults]) => {
    const usable = hostResults.filter((r) => r.outcome.status === 'ok').length;
    const rate = usable / hostResults.length;
    const problems: Partial<Record<Problem, number>> = {};
    for (const { outcome } of hostResults) {
      if (outcome.status !== 'ok') problems[outcome.status] = (problems[outcome.status] ?? 0) + 1;
    }
    return { host, total: hostResults.length, usable, rate, verdict: rate < MIN_HOST_RATE ? 'skip' : 'use', problems };
  });
  hosts.sort((a, b) => b.total - a.total || a.host.localeCompare(b.host));

  const usable = results.filter((r) => r.outcome.status === 'ok').length;
  const rate = results.length === 0 ? 0 : usable / results.length;
  return { overall: { total: results.length, usable, rate }, hosts, verdict: rate >= MIN_OVERALL_RATE ? 'go' : 'stop' };
}

const percent = (rate: number) => `${Math.round(rate * 100)}%`;

export function formatReport({ overall, hosts, verdict }: SampleSummary): string {
  const width = Math.max(4, ...hosts.map((h) => h.host.length));
  const lines = [`Usable images: ${overall.usable} of ${overall.total} recipes (${percent(overall.rate)}). Verdict: ${verdict.toUpperCase()}`, ''];
  for (const host of hosts) {
    lines.push(`${host.host.padEnd(width)}  ${host.usable}/${host.total}  ${percent(host.rate)}  ${host.verdict}`);
    const problems = Object.entries(host.problems).map(([problem, count]) => `${problem}: ${count}`);
    if (problems.length > 0) lines.push(`${' '.repeat(width)}  ${problems.join(', ')}`);
  }
  return lines.join('\n');
}
