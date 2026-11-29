import { asCapsule } from './combat';
import { CAPSULE_SAMPLES, capsuleContact, circleObstacleContact, clamp } from './geometry';
import { TICK_SECONDS, type Ship, type World } from './types';

const RESOLVE_ITERATIONS = 4;
const PENETRATION_TOLERANCE = 0.5;

/** Throttle is a fraction of the ship's max speed; turn is a fraction of its turn rate. */
export function steerShip(ship: Ship, throttle: number, turn: number): void {
  const targetSpeed = clamp(throttle, 0, 1) * ship.config.maxSpeed;
  const maxChange = ship.config.acceleration * TICK_SECONDS;
  ship.speed += clamp(targetSpeed - ship.speed, -maxChange, maxChange);
  ship.heading += clamp(turn, -1, 1) * ship.config.turnRate * TICK_SECONDS;
  ship.x += Math.cos(ship.heading) * ship.speed * TICK_SECONDS;
  ship.y += Math.sin(ship.heading) * ship.speed * TICK_SECONDS;
}

function pushOutOfObstacles(world: World, ship: Ship): number {
  let deepest = 0;
  for (const sample of CAPSULE_SAMPLES) {
    for (const obstacle of world.obstacles) {
      const offset = sample * ship.hull.halfLength;
      const x = ship.x + Math.cos(ship.heading) * offset;
      const y = ship.y + Math.sin(ship.heading) * offset;
      const contact = circleObstacleContact(x, y, ship.hull.radius, obstacle);
      if (!contact) continue;
      ship.x += contact.nx * contact.depth;
      ship.y += contact.ny * contact.depth;
      deepest = Math.max(deepest, contact.depth);
    }
  }
  return deepest;
}

function keepInsideArena(world: World, ship: Ship): void {
  const extentX = Math.abs(Math.cos(ship.heading)) * ship.hull.halfLength + ship.hull.radius;
  const extentY = Math.abs(Math.sin(ship.heading)) * ship.hull.halfLength + ship.hull.radius;
  ship.x = clamp(ship.x, extentX, world.arena.width - extentX);
  ship.y = clamp(ship.y, extentY, world.arena.height - extentY);
}

function penetratesObstacle(world: World, ship: Ship): boolean {
  return CAPSULE_SAMPLES.some((sample) => {
    const x = ship.x + Math.cos(ship.heading) * sample * ship.hull.halfLength;
    const y = ship.y + Math.sin(ship.heading) * sample * ship.hull.halfLength;
    return world.obstacles.some((obstacle) => {
      const contact = circleObstacleContact(x, y, ship.hull.radius, obstacle);
      return contact !== null && contact.depth > PENETRATION_TOLERANCE;
    });
  });
}

/** Keeps the ship in open water; a pinched ship returns to its last valid pose. */
export function confineShip(world: World, ship: Ship): void {
  for (let i = 0; i < RESOLVE_ITERATIONS; i += 1) {
    const depth = pushOutOfObstacles(world, ship);
    keepInsideArena(world, ship);
    if (depth === 0) break;
  }
  if (penetratesObstacle(world, ship)) {
    ship.x = ship.prevX;
    ship.y = ship.prevY;
    ship.heading = ship.prevHeading;
    ship.speed = 0;
  }
}

export function storePreviousPose(ship: Ship): void {
  ship.prevX = ship.x;
  ship.prevY = ship.y;
  ship.prevHeading = ship.heading;
}

/**
 * Separates overlapping ships and returns the Chasers touching the player. Their impact is
 * applied later in the tick, after projectiles had the chance to destroy them.
 */
export function separateShips(world: World): Ship[] {
  const ships = [world.player, ...world.enemies];
  const impacts: Ship[] = [];
  for (let i = 0; i < ships.length; i += 1) {
    for (let j = i + 1; j < ships.length; j += 1) {
      const a = ships[i] as Ship;
      const b = ships[j] as Ship;
      if (!a.alive || !b.alive) continue;
      const contact = capsuleContact(asCapsule(a), asCapsule(b));
      if (!contact) continue;
      if (a.kind === 'player' && b.kind === 'chaser') {
        impacts.push(b);
        continue;
      }
      const half = contact.depth / 2;
      a.x += contact.nx * half;
      a.y += contact.ny * half;
      b.x -= contact.nx * half;
      b.y -= contact.ny * half;
    }
  }
  return impacts;
}
