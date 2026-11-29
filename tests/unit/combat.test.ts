import { describe, expect, it } from 'vitest';
import { createConfigSnapshot, type GameplayConfig } from '@/game/config/gameplayConfig';
import { applyDamage } from '@/game/sim/combat';
import { createObstacles } from '@/game/sim/world';
import { baseConfig, eventsOf, makeWorld, OPEN_SEA, run } from './helpers';

const start = OPEN_SEA.playerStart;

describe('player weapons', () => {
  it('fires one frontal projectile along the heading and respects the cooldown', () => {
    const world = makeWorld();
    run(world, 1, { fireFront: true });
    expect(world.projectiles).toHaveLength(1);
    expect(world.projectiles[0]?.vy).toBeLessThan(0);
    const cooldownTicks = Math.round(baseConfig.player.frontCannon.cooldownSeconds * 60);
    expect(eventsOf(run(world, cooldownTicks - 1, { fireFront: true }), 'shot')).toHaveLength(0);
    expect(eventsOf(run(world, 1, { fireFront: true }), 'shot')).toHaveLength(1);
  });

  it.each([['fireLeft', -1], ['fireRight', 1]] as const)('%s launches three parallel projectiles', (key, sign) => {
    const world = makeWorld();
    run(world, 1, { [key]: true });
    expect(world.projectiles).toHaveLength(3);
    for (const projectile of world.projectiles) {
      expect(Math.sign(projectile.vx)).toBe(sign);
      expect(projectile.vy).toBeCloseTo(0);
    }
    const ys = world.projectiles.map((p) => p.y).sort((a, b) => a - b);
    expect((ys[1] ?? 0) - (ys[0] ?? 0)).toBeCloseTo(baseConfig.player.broadside.spacing);
  });

  it('expires by range and by lifetime', () => {
    const world = makeWorld();
    run(world, 1, { fireFront: true });
    const shot = world.projectiles[0];
    const from = start.y - 44;
    run(world, 120);
    expect(world.projectiles).toHaveLength(0);
    expect(from - (shot?.y ?? 0)).toBeLessThanOrEqual(baseConfig.player.frontCannon.range + 1e-6);

    const cannon = { ...baseConfig.player.frontCannon, lifetimeSeconds: 0.1 };
    const short = makeWorld({ config: { ...baseConfig, player: { ...baseConfig.player, frontCannon: cannon } } });
    run(short, 1, { fireFront: true });
    run(short, 6);
    expect(short.projectiles).toHaveLength(0);
  });
});

describe('damage and scoring', () => {
  it('applies each projectile once and scores each enemy once', () => {
    const world = makeWorld({ enemies: [{ kind: 'shooter', x: start.x, y: start.y - 250, health: 40, heading: -Math.PI / 2 }] });
    const events = run(world, 200, { fireFront: true });
    expect(eventsOf(events, 'hit').filter((e) => e.kind === 'shooter')).toHaveLength(1);
    expect(eventsOf(events, 'destroyed')).toHaveLength(1);
    expect(world.score).toBe(1);
    expect(world.enemies).toHaveLength(0);
  });

  it('counts a kill once even when several projectiles arrive together', () => {
    const world = makeWorld({ enemies: [{ kind: 'shooter', x: start.x - 120, y: start.y, heading: Math.PI / 2, health: 5 }] });
    const events = run(world, 60, { fireLeft: true });
    expect(eventsOf(events, 'scored')).toHaveLength(1);
    expect(world.score).toBe(1);
  });

  it('does not tunnel through ships at extreme projectile speeds', () => {
    const frontCannon = { ...baseConfig.player.frontCannon, projectileSpeed: 30000, range: 5000 };
    const config: GameplayConfig = { ...baseConfig, player: { ...baseConfig.player, frontCannon } };
    const world = makeWorld({ config, enemies: [{ kind: 'chaser', x: start.x, y: start.y - 300, health: 20 }] });
    run(world, 2, { fireFront: true });
    expect(world.score).toBe(1);
  });

  it('stops projectiles at islands', () => {
    const arena = { ...OPEN_SEA, rocks: [{ tile: 49, x: start.x, y: start.y - 150, radius: 22 }] };
    expect(createObstacles(arena)).toHaveLength(1);
    const world = makeWorld({ arena, enemies: [{ kind: 'shooter', x: start.x, y: start.y - 330, health: 20 }] });
    const events = run(world, 25, { fireFront: true });
    expect(eventsOf(events, 'obstacle_hit').length).toBeGreaterThan(0);
    expect(world.score).toBe(0);
  });

  it('does not score a Chaser self-destruction and damages the player once', () => {
    const world = makeWorld({ enemies: [{ kind: 'chaser', x: start.x + 160, y: start.y }] });
    const events = run(world, 240);
    expect(eventsOf(events, 'rammed')).toHaveLength(1);
    expect(world.player.health).toBe(baseConfig.player.maxHealth - baseConfig.chaser.impactDamage);
    expect(world.score).toBe(0);
    expect(world.enemies).toHaveLength(0);
  });

  it('ignores damage on ships that were already destroyed', () => {
    const world = makeWorld({ enemies: [{ kind: 'chaser', x: 100, y: 100 }] });
    const enemy = world.enemies[0];
    if (!enemy) throw new Error('missing enemy');
    applyDamage(world, enemy, 999, 'player_projectile');
    applyDamage(world, enemy, 999, 'player_projectile');
    expect(world.score).toBe(1);
  });
});

describe('match end', () => {
  it('ends by time and freezes the simulation', () => {
    const world = makeWorld({ config: createConfigSnapshot({ sessionSeconds: 60, spawnSeconds: 3 }) });
    run(world, 3599);
    expect(world.endReason).toBeNull();
    run(world, 1);
    expect(world.endReason).toBe('time_up');
    const before = JSON.stringify([world.player, world.tick, world.score]);
    run(world, 100, { thrust: true, fireFront: true });
    expect(JSON.stringify([world.player, world.tick, world.score])).toBe(before);
    expect(world.projectiles).toHaveLength(0);
  });

  it('ends when the player is destroyed, which wins over the time limit', () => {
    const world = makeWorld();
    run(world, 3599);
    applyDamage(world, world.player, 999, 'enemy_projectile');
    run(world, 1);
    expect(world.endReason).toBe('player_destroyed');
  });
});
