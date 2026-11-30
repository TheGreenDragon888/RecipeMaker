// TOOLING (not shipped in the app): space out requests to the same site, so a run is polite.
// Each host has its own schedule; different hosts don't slow each other down.

export class HostPacer {
  private readonly nextFreeAt = new Map<string, number>();
  private readonly delayMs: number;
  private readonly now: () => number;
  private readonly sleep: (ms: number) => Promise<void>;

  // Written without constructor parameter properties: Node runs these files as they are (it only strips
  // type annotations) and does not accept that shorthand.
  constructor(
    delayMs: number,
    now: () => number = Date.now,
    sleep: (ms: number) => Promise<void> = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  ) {
    this.delayMs = delayMs;
    this.now = now;
    this.sleep = sleep;
  }

  /** Resolves when it is this caller's turn to make a request to `host`. */
  async wait(host: string): Promise<void> {
    const now = this.now();
    const turn = Math.max(now, this.nextFreeAt.get(host) ?? 0);
    // Reserve the slot before waiting, so callers that ask at the same moment line up one delay apart.
    this.nextFreeAt.set(host, turn + this.delayMs);
    if (turn > now) await this.sleep(turn - now);
  }
}
