import { Rng } from '@/game/sim/rng';

const SEED = 2026;

/** Seeded, so latencies repeat in the same order after a reload or a reset. */
class NetworkState {
  private rng = new Rng(SEED);
  private reads = 0;

  nextLatency(): number {
    return this.rng.range(100, 1500);
  }

  /** Alternates late and early responses, starting with a late one. */
  isLateRead(): boolean {
    this.reads += 1;
    return this.reads % 2 === 1;
  }

  reset(): void {
    this.rng = new Rng(SEED);
    this.reads = 0;
  }
}

export const networkState = new NetworkState();
