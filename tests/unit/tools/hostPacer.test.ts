// TOOLING: keeping requests to one site spaced out (tools/recipe-images/hostPacer.ts).
import { HostPacer } from '../../../tools/recipe-images/hostPacer';

/**
 * A pacer on a clock we control; `sleeps` records how long it was asked to wait each time.
 * The fake sleep returns at once and does not move the clock: a test moves it with `advance`.
 */
function makePacer(delayMs: number) {
  let time = 10_000;
  const sleeps: number[] = [];
  const pacer = new HostPacer(
    delayMs,
    () => time,
    async (ms) => {
      sleeps.push(ms);
    },
  );
  return { pacer, sleeps, advance: (ms: number) => (time += ms) };
}

describe('HostPacer', () => {
  it('lets the first request to a host go straight away', async () => {
    const { pacer, sleeps } = makePacer(1000);
    await pacer.wait('a.com');
    expect(sleeps).toEqual([]);
  });

  it('makes a second request right after the first wait the full delay', async () => {
    const { pacer, sleeps } = makePacer(1000);
    await pacer.wait('a.com');
    await pacer.wait('a.com');
    expect(sleeps).toEqual([1000]);
  });

  it('waits only for what is left of the delay', async () => {
    const { pacer, sleeps, advance } = makePacer(1000);
    await pacer.wait('a.com');
    advance(400);
    await pacer.wait('a.com');
    expect(sleeps).toEqual([600]);
  });

  it('does not wait when the delay has already passed', async () => {
    const { pacer, sleeps, advance } = makePacer(1000);
    await pacer.wait('a.com');
    advance(5000);
    await pacer.wait('a.com');
    expect(sleeps).toEqual([]);
  });

  it('keeps each host on its own schedule', async () => {
    const { pacer, sleeps } = makePacer(1000);
    await pacer.wait('a.com');
    await pacer.wait('b.com');
    expect(sleeps).toEqual([]);
  });

  it('lines up requests that ask at the same moment, one delay apart', async () => {
    const { pacer, sleeps } = makePacer(1000);
    await Promise.all([pacer.wait('a.com'), pacer.wait('a.com'), pacer.wait('a.com')]);
    expect(sleeps.sort((x, y) => x - y)).toEqual([1000, 2000]);
  });
});
