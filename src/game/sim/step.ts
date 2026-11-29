import { applyDamage, firePlayerWeapons, tickCooldowns, updateProjectiles } from './combat';
import { updateEnemies } from './enemyAi';
import { confineShip, separateShips, steerShip, storePreviousPose } from './movement';
import { updateSpawner } from './spawner';
import type { EndReason, PlayerInput, Ship, World } from './types';

const FLOW_FIELD_TICKS = 15;

function removeInactive<T>(items: T[], isActive: (item: T) => boolean): void {
  let kept = 0;
  for (const item of items) {
    if (isActive(item)) {
      items[kept] = item;
      kept += 1;
    }
  }
  items.length = kept;
}

function applyImpacts(world: World, chasers: readonly Ship[]): void {
  for (const chaser of chasers) {
    // A Chaser shot down earlier in this tick no longer deals impact damage.
    if (!chaser.alive || !world.player.alive) continue;
    world.events.push({ type: 'rammed', x: chaser.x, y: chaser.y });
    applyDamage(world, chaser, chaser.health, 'self_destruct');
    applyDamage(world, world.player, world.config.chaser.impactDamage, 'chaser_impact');
  }
}

function end(world: World, reason: EndReason): void {
  world.endReason = reason;
  world.projectiles.length = 0;
  world.events.push({ type: 'ended', reason });
}

/** Advances the match by exactly one fixed tick. A finished match never changes again. */
export function stepWorld(world: World, input: Readonly<PlayerInput>): void {
  world.events.length = 0;
  if (world.endReason) return;
  world.tick += 1;

  const { player } = world;
  for (const ship of [player, ...world.enemies]) {
    storePreviousPose(ship);
    tickCooldowns(ship);
  }
  if (world.tick % FLOW_FIELD_TICKS === 0) world.flowField.update(player);

  steerShip(player, input.thrust ? 1 : 0, input.turn);
  updateEnemies(world);
  const impacts = separateShips(world);
  confineShip(world, player);
  world.enemies.forEach((enemy) => confineShip(world, enemy));

  firePlayerWeapons(world, input);
  updateProjectiles(world);
  applyImpacts(world, impacts);

  removeInactive(world.enemies, (enemy) => enemy.alive);
  removeInactive(world.projectiles, (projectile) => projectile.active);

  // Destruction takes precedence when both conditions happen in the same tick.
  if (!player.alive) end(world, 'player_destroyed');
  else if (world.tick >= world.durationTicks) end(world, 'time_up');
  else updateSpawner(world);
}
