import { clamp, obstacleDistance, type Point } from './geometry';
import type { EnemyKind, World } from './types';
import { addEnemy } from './world';

const RANDOM_ATTEMPTS = 40;
const SCAN_STEP = 48;

function drawKind(world: World): EnemyKind {
  if (world.spawnBag.length === 0) {
    const { chaser, shooter } = world.config.spawn.distribution;
    const bag: EnemyKind[] = [
      ...Array<EnemyKind>(chaser).fill('chaser'),
      ...Array<EnemyKind>(shooter).fill('shooter'),
    ];
    world.spawnBag.push(...world.rng.shuffle(bag));
  }
  return world.spawnBag.pop() ?? 'chaser';
}

export function isValidSpawn(world: World, point: Point, kind: EnemyKind): boolean {
  const { spawn } = world.config;
  const { hull } = world.config[kind];
  const extent = hull.halfLength + hull.radius;
  const room = extent + spawn.clearance;
  const { width, height } = world.arena;
  if (point.x < extent || point.y < extent || point.x > width - extent || point.y > height - extent) {
    return false;
  }
  const toPlayer = Math.hypot(point.x - world.player.x, point.y - world.player.y);
  if (toPlayer < spawn.minDistanceFromPlayer) return false;
  if (world.obstacles.some((o) => obstacleDistance(o, point.x, point.y) < room)) return false;
  const blockedByShip = world.enemies.some(
    (enemy) => enemy.alive && Math.hypot(point.x - enemy.x, point.y - enemy.y) < room + extent,
  );
  return !blockedByShip && world.flowField.isReachable(point);
}

function randomEdgePoint(world: World, extent: number): Point {
  const { width, height } = world.arena;
  const depth = extent + world.rng.next() * Math.max(0, world.config.spawn.edgeBand - extent);
  const along = world.rng.next();
  switch (Math.floor(world.rng.next() * 4)) {
    case 0:
      return { x: clamp(along * width, extent, width - extent), y: depth };
    case 1:
      return { x: clamp(along * width, extent, width - extent), y: height - depth };
    case 2:
      return { x: depth, y: clamp(along * height, extent, height - extent) };
    default:
      return { x: width - depth, y: clamp(along * height, extent, height - extent) };
  }
}

function findSpawnPoint(world: World, kind: EnemyKind): Point | null {
  const { hull } = world.config[kind];
  const extent = hull.halfLength + hull.radius;
  for (let i = 0; i < RANDOM_ATTEMPTS; i += 1) {
    const point = randomEdgePoint(world, extent);
    if (isValidSpawn(world, point, kind)) return point;
  }
  // A crowded border falls back to a full scan before the spawn is deferred.
  for (let y = extent; y <= world.arena.height - extent; y += SCAN_STEP) {
    for (let x = extent; x <= world.arena.width - extent; x += SCAN_STEP) {
      if (isValidSpawn(world, { x, y }, kind)) return { x, y };
    }
  }
  return null;
}

export function updateSpawner(world: World): void {
  if (!world.spawnEnabled) return;
  if (world.tick % world.spawnIntervalTicks === 0) world.pendingSpawns += 1;
  while (world.pendingSpawns > 0) {
    const kind = drawKind(world);
    const point = findSpawnPoint(world, kind);
    if (!point) {
      world.spawnBag.push(kind);
      return;
    }
    const enemy = addEnemy(world, { kind, ...point });
    world.pendingSpawns -= 1;
    world.spawnedCount += 1;
    world.events.push({ type: 'spawned', shipId: enemy.id, kind });
  }
}
