export interface Point {
  x: number;
  y: number;
}

export interface Capsule {
  readonly x: number;
  readonly y: number;
  readonly heading: number;
  readonly radius: number;
  readonly halfLength: number;
}

/** Axis-aligned box whose corners are rounded; a circle is a box with zero extents. */
export interface Obstacle {
  readonly x: number;
  readonly y: number;
  readonly halfWidth: number;
  readonly halfHeight: number;
  readonly radius: number;
}

export interface Contact {
  /** Unit normal pointing away from the other shape. */
  readonly nx: number;
  readonly ny: number;
  readonly depth: number;
}

export const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value));

export function angleDelta(from: number, to: number): number {
  const delta = (to - from) % (Math.PI * 2);
  if (delta > Math.PI) return delta - Math.PI * 2;
  if (delta < -Math.PI) return delta + Math.PI * 2;
  return delta;
}

/** Signed distance from a point to the obstacle surface (negative inside). */
export function obstacleDistance(obstacle: Obstacle, x: number, y: number): number {
  const dx = Math.abs(x - obstacle.x) - obstacle.halfWidth;
  const dy = Math.abs(y - obstacle.y) - obstacle.halfHeight;
  const outside = Math.hypot(Math.max(dx, 0), Math.max(dy, 0));
  return outside + Math.min(Math.max(dx, dy), 0) - obstacle.radius;
}

export function circleObstacleContact(
  x: number,
  y: number,
  radius: number,
  obstacle: Obstacle,
): Contact | null {
  const distance = obstacleDistance(obstacle, x, y);
  if (distance >= radius) return null;
  const localX = x - obstacle.x;
  const localY = y - obstacle.y;
  const offsetX = localX - clamp(localX, -obstacle.halfWidth, obstacle.halfWidth);
  const offsetY = localY - clamp(localY, -obstacle.halfHeight, obstacle.halfHeight);
  const length = Math.hypot(offsetX, offsetY);
  const depth = radius - distance;
  if (length > 1e-6) return { nx: offsetX / length, ny: offsetY / length, depth };
  // The center is inside the core box: leave through the nearest side.
  const exitX = obstacle.halfWidth - Math.abs(localX);
  const exitY = obstacle.halfHeight - Math.abs(localY);
  return exitX < exitY
    ? { nx: localX < 0 ? -1 : 1, ny: 0, depth }
    : { nx: 0, ny: localY < 0 ? -1 : 1, depth };
}

/** Circles along the capsule axis. Adjacent circles overlap, so there are no usable gaps. */
export const CAPSULE_SAMPLES = [-1, -0.5, 0, 0.5, 1] as const;

export function closestPointOnAxis(capsule: Capsule, x: number, y: number): Point {
  const ax = Math.cos(capsule.heading);
  const ay = Math.sin(capsule.heading);
  const along = (x - capsule.x) * ax + (y - capsule.y) * ay;
  const t = clamp(along, -capsule.halfLength, capsule.halfLength);
  return { x: capsule.x + ax * t, y: capsule.y + ay * t };
}

export function distanceToCapsule(capsule: Capsule, x: number, y: number): number {
  const closest = closestPointOnAxis(capsule, x, y);
  return Math.hypot(x - closest.x, y - closest.y) - capsule.radius;
}

/** Contact normal pushes `a` away from `b`. */
export function capsuleContact(a: Capsule, b: Capsule): Contact | null {
  const reach = a.halfLength + a.radius + b.halfLength + b.radius;
  if (Math.hypot(a.x - b.x, a.y - b.y) >= reach) return null;

  const ua = { x: Math.cos(a.heading), y: Math.sin(a.heading) };
  const ub = { x: Math.cos(b.heading), y: Math.sin(b.heading) };
  const rx = a.x - b.x;
  const ry = a.y - b.y;
  const dot = ua.x * ub.x + ua.y * ub.y;
  const da = ua.x * rx + ua.y * ry;
  const db = ub.x * rx + ub.y * ry;
  const denominator = 1 - dot * dot;
  let s = denominator > 1e-6 ? (dot * db - da) / denominator : 0;
  s = clamp(s, -a.halfLength, a.halfLength);
  const t = clamp(dot * s + db, -b.halfLength, b.halfLength);
  s = clamp(dot * t - da, -a.halfLength, a.halfLength);

  const dx = rx + ua.x * s - ub.x * t;
  const dy = ry + ua.y * s - ub.y * t;
  const distance = Math.hypot(dx, dy);
  const depth = a.radius + b.radius - distance;
  if (depth <= 0) return null;
  if (distance > 1e-6) return { nx: dx / distance, ny: dy / distance, depth };
  const separation = Math.hypot(rx, ry);
  return separation > 1e-6
    ? { nx: rx / separation, ny: ry / separation, depth }
    : { nx: -ua.y, ny: ua.x, depth };
}

/** Marches along the segment; the obstacles are far larger than the step. */
export function isPathClear(
  from: Point,
  to: Point,
  radius: number,
  obstacles: readonly Obstacle[],
): boolean {
  const length = Math.hypot(to.x - from.x, to.y - from.y);
  const steps = Math.max(1, Math.ceil(length / 10));
  for (let i = 0; i <= steps; i += 1) {
    const x = from.x + ((to.x - from.x) * i) / steps;
    const y = from.y + ((to.y - from.y) * i) / steps;
    if (obstacles.some((obstacle) => obstacleDistance(obstacle, x, y) < radius)) return false;
  }
  return true;
}
