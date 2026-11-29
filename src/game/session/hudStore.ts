export type SessionPhase = 'running' | 'paused' | 'ended';

export interface HudSnapshot {
  readonly phase: SessionPhase;
  readonly health: number;
  readonly maxHealth: number;
  readonly score: number;
  readonly remainingSeconds: number;
}

/** External store for React. Subscribers are only notified when a visible value changes. */
export class HudStore {
  private snapshot: HudSnapshot;
  private readonly listeners = new Set<() => void>();

  constructor(initial: HudSnapshot) {
    this.snapshot = initial;
  }

  readonly getSnapshot = (): HudSnapshot => this.snapshot;

  readonly subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  publish(next: HudSnapshot): void {
    const current = this.snapshot;
    const changed = (Object.keys(next) as (keyof HudSnapshot)[]).some((key) => next[key] !== current[key]);
    if (!changed) return;
    this.snapshot = next;
    this.listeners.forEach((listener) => listener());
  }
}
