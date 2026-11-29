import { fireFront } from './combat';
import { angleDelta, clamp, isPathClear, type Point } from './geometry';
import { steerShip } from './movement';
import type { Ship, World } from './types';
import { headingTo } from './world';

const SEPARATION_RADIUS = 110;
const SEPARATION_WEIGHT = 0.9;
/** Turn response: full rudder above this heading error, proportional below it. */
const FULL_RUDDER_ANGLE = 0.25;
const MIN_THROTTLE = 0.25;
const HOLD_THROTTLE = 0.12;
const SAILING_CLEARANCE = 8;

const distanceBetween = (a: Point, b: Point): number => Math.hypot(a.x - b.x, a.y - b.y);

/** Straight to the player when the way is open, otherwise along the flow field. */
function navigationTarget(world: World, enemy: Ship): Point {
  const clearance = enemy.hull.radius + SAILING_CLEARANCE;
  if (isPathClear(enemy, world.player, clearance, world.obstacles)) return world.player;
  return world.flowField.waypoint(enemy) ?? world.player;
}

function separationVector(world: World, enemy: Ship): Point {
  const force = { x: 0, y: 0 };
  for (const other of world.enemies) {
    if (other === enemy || !other.alive) continue;
    const distance = distanceBetween(enemy, other);
    if (distance >= SEPARATION_RADIUS || distance < 1e-6) continue;
    const strength = 1 - distance / SEPARATION_RADIUS;
    force.x += ((enemy.x - other.x) / distance) * strength;
    force.y += ((enemy.y - other.y) / distance) * strength;
  }
  return force;
}

function steerToward(enemy: Ship, heading: number, throttle: number): void {
  const error = angleDelta(enemy.heading, heading);
  const alignment = Math.max(MIN_THROTTLE, Math.cos(error));
  steerShip(enemy, throttle * alignment, clamp(error / FULL_RUDDER_ANGLE, -1, 1));
}

function sail(world: World, enemy: Ship): void {
  const target = navigationTarget(world, enemy);
  const toTarget = headingTo(enemy, target);
  const separation = separationVector(world, enemy);
  const x = Math.cos(toTarget) + separation.x * SEPARATION_WEIGHT;
  const y = Math.sin(toTarget) + separation.y * SEPARATION_WEIGHT;
  steerToward(enemy, Math.atan2(y, x), 1);
}

function hasFiringLine(world: World, enemy: Ship): boolean {
  const { cannon } = world.config.shooter;
  return isPathClear(enemy, world.player, cannon.projectileRadius + 2, world.obstacles);
}

function updateShooter(world: World, enemy: Ship): void {
  const { shooter } = world.config;
  const distance = distanceBetween(enemy, world.player);
  const inAttackRange = distance <= shooter.attackRange;
  const canAim = inAttackRange && hasFiringLine(world, enemy);
  if (!canAim) {
    sail(world, enemy);
    return;
  }
  const aim = headingTo(enemy, world.player);
  steerToward(enemy, aim, distance <= shooter.preferredRange ? HOLD_THROTTLE : 1);
  if (Math.abs(angleDelta(enemy.heading, aim)) <= shooter.aimToleranceRadians) {
    fireFront(world, enemy, shooter.cannon);
  }
}

export function updateEnemies(world: World): void {
  for (const enemy of world.enemies) {
    if (!enemy.alive) continue;
    if (enemy.kind === 'shooter') updateShooter(world, enemy);
    else sail(world, enemy);
  }
}
