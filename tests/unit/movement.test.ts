import { describe, expect, it } from 'vitest';
import { DEFAULT_ARENA } from '@/game/config/arena';
import { CAPSULE_SAMPLES, obstacleDistance } from '@/game/sim/geometry';
import type { Ship, World } from '@/game/sim/types';
import { makeWorld, OPEN_SEA, run } from './helpers';

function deepestPenetration(world: World, ship: Ship): number {
  return Math.max(
    ...CAPSULE_SAMPLES.flatMap((sample) =>
      world.obstacles.map((obstacle) => {
        const x = ship.x + Math.cos(ship.heading) * sample * ship.hull.halfLength;
        const y = ship.y + Math.sin(ship.heading) * sample * ship.hull.halfLength;
        return ship.hull.radius - obstacleDistance(obstacle, x, y);
      }),
    ),
  );
}

describe('movement', () => {
  it('sails forward along the heading and stops when thrust is released', () => {
    const world = makeWorld();
    const { x, y } = world.player;
    run(world, 60, { thrust: true });
    expect(world.player.y).toBeLessThan(y - 80);
    expect(world.player.x).toBeCloseTo(x);
    run(world, 120);
    expect(world.player.speed).toBe(0);
  });

  it('turns to both sides at the configured rate', () => {
    const world = makeWorld();
    const start = world.player.heading;
    run(world, 30, { turn: 1 });
    expect(world.player.heading - start).toBeCloseTo(world.player.config.turnRate * 0.5);
    run(world, 60, { turn: -1 });
    expect(world.player.heading - start).toBeCloseTo(-world.player.config.turnRate * 0.5);
  });

  it.each([0, Math.PI / 2, Math.PI, -Math.PI / 2, 0.7, 2.4])('stays inside the arena heading %f', (heading) => {
    const world = makeWorld({ arena: { ...OPEN_SEA, playerStart: { x: 500, y: 500, heading } } });
    for (let i = 0; i < 900; i += 1) {
      run(world, 1, { thrust: true });
      const { player } = world;
      const ex = Math.abs(Math.cos(player.heading)) * player.hull.halfLength + player.hull.radius;
      const ey = Math.abs(Math.sin(player.heading)) * player.hull.halfLength + player.hull.radius;
      expect(player.x - ex).toBeGreaterThanOrEqual(-1e-6);
      expect(player.y - ey).toBeGreaterThanOrEqual(-1e-6);
      expect(player.x + ex).toBeLessThanOrEqual(world.arena.width + 1e-6);
      expect(player.y + ey).toBeLessThanOrEqual(world.arena.height + 1e-6);
    }
  });

  it('never enters an island while sailing and turning erratically', () => {
    for (let seed = 1; seed <= 12; seed += 1) {
      const world = makeWorld({ arena: DEFAULT_ARENA, seed });
      for (let i = 0; i < 1500; i += 1) {
        run(world, 1, { thrust: i % 7 !== 0, turn: Math.sign(Math.sin(i / (20 + seed * 3))) });
        expect(deepestPenetration(world, world.player)).toBeLessThanOrEqual(0.51);
      }
    }
  });
});
