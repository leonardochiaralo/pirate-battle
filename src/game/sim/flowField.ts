import { obstacleDistance, type Obstacle, type Point } from './geometry';

const CELL = 32;
const UNREACHABLE = Number.POSITIVE_INFINITY;
const NEIGHBORS = [
  [1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1],
] as const;

/** Distance field toward the player, shared by every enemy to sail around islands. */
export class FlowField {
  private readonly columns: number;
  private readonly rows: number;
  private readonly blocked: Uint8Array;
  private readonly cost: Float64Array;
  private target = -1;

  constructor(width: number, height: number, obstacles: readonly Obstacle[], clearance: number) {
    this.columns = Math.ceil(width / CELL);
    this.rows = Math.ceil(height / CELL);
    this.blocked = new Uint8Array(this.columns * this.rows);
    this.cost = new Float64Array(this.columns * this.rows).fill(UNREACHABLE);
    for (let i = 0; i < this.blocked.length; i += 1) {
      const { x, y } = this.centerOf(i);
      const nearEdge =
        x < clearance || y < clearance || x > width - clearance || y > height - clearance;
      if (nearEdge || obstacles.some((o) => obstacleDistance(o, x, y) < clearance)) {
        this.blocked[i] = 1;
      }
    }
  }

  update(target: Point): void {
    const start = this.nearestFree(this.indexAt(target.x, target.y));
    if (start === this.target) return;
    this.target = start;
    this.cost.fill(UNREACHABLE);
    if (start < 0) return;

    // Bellman-Ford style queue: the grid is small and the weights are nearly uniform.
    this.cost[start] = 0;
    const queue = [start];
    for (let head = 0; head < queue.length; head += 1) {
      const current = queue[head] as number;
      const base = this.cost[current] as number;
      for (const [dx, dy] of NEIGHBORS) {
        const next = this.neighbor(current, dx, dy);
        if (next < 0) continue;
        const total = base + (dx !== 0 && dy !== 0 ? Math.SQRT2 : 1);
        if (total < (this.cost[next] as number) - 1e-9) {
          this.cost[next] = total;
          queue.push(next);
        }
      }
    }
  }

  isReachable(point: Point): boolean {
    const index = this.indexAt(point.x, point.y);
    return (this.cost[index] ?? UNREACHABLE) < UNREACHABLE;
  }

  /** Point a few cells ahead on the shortest path, or null when there is no path. */
  waypoint(from: Point, lookahead = 3): Point | null {
    let current = this.indexAt(from.x, from.y);
    if (!this.isReachable(from)) current = this.nearestFree(current);
    if (current < 0 || this.cost[current] === UNREACHABLE) return null;
    for (let step = 0; step < lookahead; step += 1) {
      let best = current;
      for (const [dx, dy] of NEIGHBORS) {
        const next = this.neighbor(current, dx, dy);
        if (next >= 0 && (this.cost[next] as number) < (this.cost[best] as number)) best = next;
      }
      if (best === current) break;
      current = best;
    }
    return this.centerOf(current);
  }

  private neighbor(index: number, dx: number, dy: number): number {
    const column = (index % this.columns) + dx;
    const row = Math.floor(index / this.columns) + dy;
    if (column < 0 || row < 0 || column >= this.columns || row >= this.rows) return -1;
    const next = row * this.columns + column;
    if (this.blocked[next]) return -1;
    // Diagonals must not cut blocked corners.
    if (dx !== 0 && dy !== 0) {
      if (this.blocked[index + dx] || this.blocked[index + dy * this.columns]) return -1;
    }
    return next;
  }

  private nearestFree(index: number): number {
    if (!this.blocked[index]) return index;
    const origin = this.centerOf(index);
    let best = -1;
    let bestDistance = UNREACHABLE;
    for (let i = 0; i < this.blocked.length; i += 1) {
      if (this.blocked[i]) continue;
      const center = this.centerOf(i);
      const distance = Math.hypot(center.x - origin.x, center.y - origin.y);
      if (distance < bestDistance) {
        bestDistance = distance;
        best = i;
      }
    }
    return best;
  }

  private indexAt(x: number, y: number): number {
    const column = Math.min(this.columns - 1, Math.max(0, Math.floor(x / CELL)));
    const row = Math.min(this.rows - 1, Math.max(0, Math.floor(y / CELL)));
    return row * this.columns + column;
  }

  private centerOf(index: number): Point {
    return {
      x: ((index % this.columns) + 0.5) * CELL,
      y: (Math.floor(index / this.columns) + 0.5) * CELL,
    };
  }
}
