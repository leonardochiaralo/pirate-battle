import { describe, expect, it } from 'vitest';
import { DEFAULT_ARENA } from '@/game/config/arena';
import { createConfigSnapshot } from '@/game/config/gameplayConfig';
import { FixedClock } from '@/game/sim/fixedClock';
import { obstacleDistance } from '@/game/sim/geometry';
import { TICK_SECONDS } from '@/game/sim/types';
import { baseConfig, eventsOf, makeWorld, OPEN_SEA, run } from './helpers';

describe('enemies', () => {
  it('Chaser sails around islands and reaches the player', () => {
    for (const [x, y] of [[90, 90], [1700, 90], [90, 930], [1700, 930]] as const) {
      const world = makeWorld({ arena: DEFAULT_ARENA, enemies: [{ kind: 'chaser', x, y }] });
      const events = run(world, 1500);
      expect(eventsOf(events, 'rammed'), `from ${x},${y}`).toHaveLength(1);
    }
  });

  it('Chaser reaches a player hiding behind each island', () => {
    for (const island of DEFAULT_ARENA.islands) {
      const x = (island.column + island.columns / 2) * 64;
      for (const y of [island.row * 64 - 50, (island.row + island.rows) * 64 + 50]) {
        const arena = { ...DEFAULT_ARENA, playerStart: { x, y, heading: 0 } };
        const world = makeWorld({ arena, enemies: [{ kind: 'chaser', x: 896, y: 512 }] });
        expect(eventsOf(run(world, 1800), 'rammed'), `player at ${x},${y}`).toHaveLength(1);
      }
    }
  });

  it('Shooter closes in, holds fire out of range and shoots inside it', () => {
    const far = makeWorld({ enemies: [{ kind: 'shooter', x: 896, y: 60 }] });
    const enemy = far.enemies[0];
    if (!enemy) throw new Error('missing enemy');
    const { attackRange } = baseConfig.shooter;
    let shots = 0;
    for (let i = 0; i < 900; i += 1) {
      const events = run(far, 1);
      const fired = eventsOf(events, 'shot').length;
      const distance = Math.hypot(enemy.x - far.player.x, enemy.y - far.player.y);
      if (fired > 0) expect(distance).toBeLessThanOrEqual(attackRange + 2);
      shots += fired;
    }
    expect(shots).toBeGreaterThan(1);
    expect(far.player.health).toBeLessThan(baseConfig.player.maxHealth);
  });

  it('Shooter does not fire through islands', () => {
    const arena = { ...OPEN_SEA, rocks: [{ tile: 49, x: 896, y: 400, radius: 60 }] };
    const world = makeWorld({ arena, enemies: [{ kind: 'shooter', x: 896, y: 290 }] });
    expect(eventsOf(run(world, 10), 'shot')).toHaveLength(0);
  });
});

describe('spawner', () => {
  it('spawns on every interval, with both types, at safe positions', () => {
    const config = createConfigSnapshot({ sessionSeconds: 60, spawnSeconds: 2 });
    const world = makeWorld({ config, arena: DEFAULT_ARENA, spawnEnabled: true });
    const spawnTicks: number[] = [];
    const kinds = new Set<string>();
    for (let i = 0; i < 1200 && !world.endReason; i += 1) {
      for (const event of eventsOf(run(world, 1), 'spawned')) {
        spawnTicks.push(world.tick);
        kinds.add(event.kind);
        const enemy = world.enemies.find((e) => e.id === event.shipId);
        if (!enemy) throw new Error('missing enemy');
        const distance = Math.hypot(enemy.x - world.player.x, enemy.y - world.player.y);
        expect(distance).toBeGreaterThanOrEqual(config.spawn.minDistanceFromPlayer);
        for (const obstacle of world.obstacles) {
          expect(obstacleDistance(obstacle, enemy.x, enemy.y)).toBeGreaterThan(44);
        }
      }
    }
    expect(spawnTicks.slice(0, 4)).toEqual([120, 240, 360, 480]);
    expect(kinds).toEqual(new Set(['chaser', 'shooter']));
  });
});

describe('determinism', () => {
  const play = () => {
    const world = makeWorld({ arena: DEFAULT_ARENA, spawnEnabled: true });
    run(world, 1200, { thrust: true, turn: 0.4, fireFront: true, fireRight: true });
    return JSON.stringify([world.tick, world.score, world.player, world.enemies]);
  };

  it('replays identically with the same seed', () => {
    expect(play()).toBe(play());
  });

  it.each([30, 60, 144])('produces the same number of ticks at %i FPS', (fps) => {
    const clock = new FixedClock();
    let ticks = 0;
    for (let i = 0; i < fps * 10; i += 1) ticks += clock.advance(1 / fps);
    expect(Math.abs(ticks - 600)).toBeLessThanOrEqual(1);
  });

  it('limits catch-up after a long stall', () => {
    expect(new FixedClock().advance(30)).toBe(Math.round(0.25 / TICK_SECONDS));
  });
});
