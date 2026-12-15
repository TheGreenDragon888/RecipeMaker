// TOOLING: judging the feasibility sample (tools/recipe-images/sampleReport.ts).
import { formatReport, markRepeatedImages, summarizeSample, type SampleResult } from '../../../tools/recipe-images/sampleReport';

const ok = (recipeId: number, host: string, sha256 = `hash-${recipeId}`): SampleResult => ({
  recipeId,
  host,
  outcome: { status: 'ok', width: 800, height: 600, sha256 },
});
const failed = (recipeId: number, host: string, status: 'no-image' | 'blocked-robots' | 'too-small'): SampleResult => ({
  recipeId,
  host,
  outcome: { status },
});

describe('markRepeatedImages', () => {
  it('marks an image that two different recipes share as repeated', () => {
    const marked = markRepeatedImages([ok(1, 'a.com', 'logo'), ok(2, 'a.com', 'logo'), ok(3, 'a.com', 'photo')]);
    expect(marked.map((r) => r.outcome.status)).toEqual(['repeated', 'repeated', 'ok']);
  });

  it('marks a repeated image even when the recipes are on different hosts', () => {
    const marked = markRepeatedImages([ok(1, 'a.com', 'same'), ok(2, 'b.com', 'same')]);
    expect(marked.every((r) => r.outcome.status === 'repeated')).toBe(true);
  });

  it('leaves results that are not ok alone', () => {
    const marked = markRepeatedImages([failed(1, 'a.com', 'no-image'), ok(2, 'a.com')]);
    expect(marked.map((r) => r.outcome.status)).toEqual(['no-image', 'ok']);
  });

  it('does not change the list it was given', () => {
    const results = [ok(1, 'a.com', 'logo'), ok(2, 'a.com', 'logo')];
    markRepeatedImages(results);
    expect(results[0].outcome.status).toBe('ok');
  });
});

describe('summarizeSample', () => {
  it('counts usable results per host and overall', () => {
    const summary = summarizeSample([ok(1, 'a.com'), failed(2, 'a.com', 'no-image'), ok(3, 'b.com'), ok(4, 'b.com')]);
    expect(summary.overall).toEqual({ total: 4, usable: 3, rate: 0.75 });
    expect(summary.hosts.map((h) => [h.host, h.usable, h.total])).toEqual([
      ['a.com', 1, 2],
      ['b.com', 2, 2],
    ]);
  });

  it('counts each kind of failure for a host', () => {
    const summary = summarizeSample([failed(1, 'a.com', 'no-image'), failed(2, 'a.com', 'no-image'), failed(3, 'a.com', 'blocked-robots')]);
    expect(summary.hosts[0].problems).toEqual({ 'no-image': 2, 'blocked-robots': 1 });
  });

  it('lists the hosts with the most recipes first, then by name', () => {
    const summary = summarizeSample([ok(1, 'z.com'), ok(2, 'b.com'), ok(3, 'b.com'), ok(4, 'a.com')]);
    expect(summary.hosts.map((h) => h.host)).toEqual(['b.com', 'a.com', 'z.com']);
  });

  it('says to use a host that gives images for at least a fifth of its recipes', () => {
    const results = [ok(1, 'a.com'), ...[2, 3, 4, 5].map((id) => failed(id, 'a.com', 'no-image'))];
    expect(summarizeSample(results).hosts[0].verdict).toBe('use');
  });

  it('says to skip a host that gives images for under a fifth of its recipes', () => {
    const results = [ok(1, 'a.com'), ...[2, 3, 4, 5, 6].map((id) => failed(id, 'a.com', 'no-image'))];
    expect(summarizeSample(results).hosts[0].verdict).toBe('skip');
  });

  it('says go when at least half of all recipes give an image', () => {
    expect(summarizeSample([ok(1, 'a.com'), failed(2, 'a.com', 'no-image')]).verdict).toBe('go');
  });

  it('says stop when under half of all recipes give an image', () => {
    expect(summarizeSample([ok(1, 'a.com'), failed(2, 'a.com', 'no-image'), failed(3, 'a.com', 'too-small')]).verdict).toBe('stop');
  });

  it('says stop for an empty sample', () => {
    const summary = summarizeSample([]);
    expect(summary.overall).toEqual({ total: 0, usable: 0, rate: 0 });
    expect(summary.verdict).toBe('stop');
  });
});

describe('formatReport', () => {
  const summary = summarizeSample([ok(1, 'a.com'), failed(2, 'a.com', 'no-image'), failed(3, 'b.com', 'blocked-robots')]);
  const text = formatReport(summary);

  it('shows the overall count, percentage and verdict', () => {
    expect(text).toContain('1 of 3');
    expect(text).toContain('33%');
    expect(text).toContain('STOP');
  });

  it('shows a line for each host with its counts and verdict', () => {
    expect(text).toMatch(/a\.com\s+1\/2\s+50%\s+use/);
    expect(text).toMatch(/b\.com\s+0\/1\s+0%\s+skip/);
  });

  it('names the failures for a host', () => {
    expect(text).toContain('blocked-robots: 1');
  });
});
