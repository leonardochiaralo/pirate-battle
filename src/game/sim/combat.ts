import type { WeaponConfig } from '../config/gameplayConfig';
import { distanceToCapsule, obstacleDistance, type Capsule, type Point } from './geometry';
import { TICK_RATE, TICK_SECONDS, type DamageSource, type PlayerInput, type Projectile, type Ship, type WeaponSlot, type World } from './types';

/** Longest distance a projectile advances between collision checks. */
const PROJECTILE_STEP = 4;

export const asCapsule = (ship: Ship): Capsule => ({
  x: ship.x,
  y: ship.y,
  heading: ship.heading,
  radius: ship.hull.radius,
  halfLength: ship.hull.halfLength,
});

/** Single entry point for damage, so the alive to destroyed transition happens exactly once. */
export function applyDamage(
  world: World,
  ship: Ship,
  amount: number,
  source: DamageSource,
  at: Point = ship,
): void {
  if (!ship.alive) return;
  ship.health = Math.max(0, ship.health - amount);
  if (ship.health > 0) {
    world.events.push({ type: 'hit', shipId: ship.id, kind: ship.kind, x: at.x, y: at.y });
    return;
  }
  ship.alive = false;
  ship.speed = 0;
  world.events.push({ type: 'destroyed', shipId: ship.id, kind: ship.kind, x: ship.x, y: ship.y });
  if (ship.team === 'enemy' && source === 'player_projectile') {
    world.score += 1;
    world.events.push({ type: 'scored', score: world.score });
  }
}

function launch(world: World, ship: Ship, weapon: WeaponConfig, x: number, y: number, heading: number): void {
  world.projectiles.push({
    id: world.nextId,
    team: ship.team,
    damage: weapon.damage,
    radius: weapon.projectileRadius,
    vx: Math.cos(heading) * weapon.projectileSpeed,
    vy: Math.sin(heading) * weapon.projectileSpeed,
    x,
    y,
    prevX: x,
    prevY: y,
    remainingRange: weapon.range,
    remainingSeconds: weapon.lifetimeSeconds,
    active: true,
  });
  world.nextId += 1;
}

function startCooldown(ship: Ship, slot: WeaponSlot, weapon: WeaponConfig): void {
  ship.cooldowns[slot] = Math.round(weapon.cooldownSeconds * TICK_RATE);
}

export function tickCooldowns(ship: Ship): void {
  ship.cooldowns.front = Math.max(0, ship.cooldowns.front - 1);
  ship.cooldowns.left = Math.max(0, ship.cooldowns.left - 1);
  ship.cooldowns.right = Math.max(0, ship.cooldowns.right - 1);
}

export function fireFront(world: World, ship: Ship, weapon: WeaponConfig): boolean {
  if (!ship.alive || ship.cooldowns.front > 0) return false;
  const offset = ship.hull.halfLength + ship.hull.radius;
  const x = ship.x + Math.cos(ship.heading) * offset;
  const y = ship.y + Math.sin(ship.heading) * offset;
  launch(world, ship, weapon, x, y, ship.heading);
  startCooldown(ship, 'front', weapon);
  world.events.push({ type: 'shot', slot: 'front', shooter: ship.kind, x, y, heading: ship.heading });
  return true;
}

export function fireBroadside(world: World, ship: Ship, side: 'left' | 'right'): boolean {
  if (!ship.alive || ship.cooldowns[side] > 0) return false;
  const weapon = world.config.player.broadside;
  const heading = ship.heading + (side === 'left' ? -Math.PI / 2 : Math.PI / 2);
  const centerX = ship.x + Math.cos(heading) * ship.hull.radius;
  const centerY = ship.y + Math.sin(heading) * ship.hull.radius;
  for (let i = 0; i < weapon.projectileCount; i += 1) {
    const along = (i - (weapon.projectileCount - 1) / 2) * weapon.spacing;
    const x = centerX + Math.cos(ship.heading) * along;
    const y = centerY + Math.sin(ship.heading) * along;
    launch(world, ship, weapon, x, y, heading);
  }
  startCooldown(ship, side, weapon);
  world.events.push({ type: 'shot', slot: side, shooter: ship.kind, x: centerX, y: centerY, heading });
  return true;
}

export function firePlayerWeapons(world: World, input: Readonly<PlayerInput>): void {
  const { player, config } = world;
  if (input.fireFront) fireFront(world, player, config.player.frontCannon);
  if (input.fireLeft) fireBroadside(world, player, 'left');
  if (input.fireRight) fireBroadside(world, player, 'right');
}

function hitsObstacle(world: World, projectile: Projectile): boolean {
  return world.obstacles.some(
    (obstacle) => obstacleDistance(obstacle, projectile.x, projectile.y) < projectile.radius,
  );
}

function findTarget(world: World, projectile: Projectile): Ship | null {
  const targets = projectile.team === 'player' ? world.enemies : [world.player];
  for (const ship of targets) {
    if (!ship.alive) continue;
    if (distanceToCapsule(asCapsule(ship), projectile.x, projectile.y) < projectile.radius) return ship;
  }
  return null;
}

function isOutside(world: World, projectile: Projectile): boolean {
  const { width, height } = world.arena;
  return projectile.x < 0 || projectile.y < 0 || projectile.x > width || projectile.y > height;
}

/** Resolves the projectile at its current position. Returns true when it is consumed. */
function resolveProjectile(world: World, projectile: Projectile): boolean {
  if (isOutside(world, projectile)) return true;
  if (hitsObstacle(world, projectile)) {
    world.events.push({ type: 'obstacle_hit', x: projectile.x, y: projectile.y });
    return true;
  }
  const target = findTarget(world, projectile);
  if (!target) return false;
  const source = projectile.team === 'player' ? 'player_projectile' : 'enemy_projectile';
  applyDamage(world, target, projectile.damage, source, projectile);
  return true;
}

function advanceProjectile(world: World, projectile: Projectile): void {
  projectile.prevX = projectile.x;
  projectile.prevY = projectile.y;
  const speed = Math.hypot(projectile.vx, projectile.vy);
  const seconds = Math.min(TICK_SECONDS, projectile.remainingSeconds);
  const distance = Math.min(speed * seconds, projectile.remainingRange);
  const steps = Math.max(1, Math.ceil(distance / PROJECTILE_STEP));
  const stepX = (projectile.vx / speed) * (distance / steps);
  const stepY = (projectile.vy / speed) * (distance / steps);

  // The starting point is checked too, so point-blank shots never skip a target.
  for (let i = 0; i <= steps; i += 1) {
    if (i > 0) {
      projectile.x += stepX;
      projectile.y += stepY;
    }
    if (resolveProjectile(world, projectile)) {
      projectile.active = false;
      return;
    }
  }

  projectile.remainingRange -= distance;
  projectile.remainingSeconds -= TICK_SECONDS;
  if (projectile.remainingRange <= 1e-6 || projectile.remainingSeconds <= 1e-6) {
    projectile.active = false;
    world.events.push({ type: 'splash', x: projectile.x, y: projectile.y });
  }
}

export function updateProjectiles(world: World): void {
  for (const projectile of world.projectiles) {
    if (projectile.active) advanceProjectile(world, projectile);
  }
}
