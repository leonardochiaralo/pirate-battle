export interface FrameReport {
  readonly frames: number;
  readonly seconds: number;
  readonly averageFps: number;
  readonly p95FrameMs: number;
  readonly maxFrameMs: number;
  readonly peakEntities: number;
  readonly averageEntities: number;
}

const BUCKET_MS = 0.1;
const BUCKETS = 5000;

/** Fixed-size histogram, so profiling a long match does not grow memory. */
export class FrameStats {
  private readonly histogram = new Uint32Array(BUCKETS + 1);
  private frames = 0;
  private totalMs = 0;
  private maxMs = 0;
  private peak = 0;
  private entitySum = 0;

  record(frameMs: number, entities: number): void {
    const bucket = Math.min(BUCKETS, Math.floor(frameMs / BUCKET_MS));
    this.histogram[bucket] = (this.histogram[bucket] ?? 0) + 1;
    this.frames += 1;
    this.totalMs += frameMs;
    this.maxMs = Math.max(this.maxMs, frameMs);
    this.peak = Math.max(this.peak, entities);
    this.entitySum += entities;
  }

  report(): FrameReport {
    const frames = Math.max(1, this.frames);
    return {
      frames: this.frames,
      seconds: this.totalMs / 1000,
      averageFps: this.totalMs > 0 ? (this.frames * 1000) / this.totalMs : 0,
      p95FrameMs: this.percentile(0.95),
      maxFrameMs: this.maxMs,
      peakEntities: this.peak,
      averageEntities: this.entitySum / frames,
    };
  }

  private percentile(fraction: number): number {
    const target = this.frames * fraction;
    let seen = 0;
    for (let i = 0; i <= BUCKETS; i += 1) {
      seen += this.histogram[i] ?? 0;
      if (seen >= target) return (i + 1) * BUCKET_MS;
    }
    return this.maxMs;
  }
}
