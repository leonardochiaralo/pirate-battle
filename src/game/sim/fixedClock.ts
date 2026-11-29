import { TICK_SECONDS } from './types';

/** Longest frame converted into simulation time; longer stalls slow the match instead. */
export const MAX_FRAME_SECONDS = 0.25;

/** Converts variable frame times into whole simulation ticks. */
export class FixedClock {
  private accumulator = 0;

  advance(frameSeconds: number): number {
    this.accumulator += Math.min(Math.max(frameSeconds, 0), MAX_FRAME_SECONDS);
    const ticks = Math.floor(this.accumulator / TICK_SECONDS + 1e-9);
    this.accumulator = Math.max(0, this.accumulator - ticks * TICK_SECONDS);
    return ticks;
  }

  /** Fraction of the next tick already elapsed, used for render interpolation. */
  get alpha(): number {
    return Math.min(1, this.accumulator / TICK_SECONDS);
  }

  reset(): void {
    this.accumulator = 0;
  }
}
