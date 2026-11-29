import { TILE_SIZE, type ArenaDefinition } from '../config/arena';
import type { GameplayConfig, ShipConfig } from '../config/gameplayConfig';
import { FlowField } from './flowField';
import type { Obstacle } from './geometry';
import { Rng } from './rng';
import { TICK_RATE, type EnemyPlacement, type MatchSetup, type Ship, type ShipKind, type World } from './types';

/** Islands are slightly smaller than their tiles because the art has wavy, rounded shores. */
const SHORE_INSET = 4;
const SHORE_RADIUS = 36;

export function createObstacles(arena: ArenaDefinition): Obstacle[] {
  const islands = arena.islands.map((island): Obstacle => {
    const halfWidth = (island.columns * TILE_SIZE) / 2;
    const halfHeight = (island.rows * TILE_SIZE) / 2;
    return {
      x: island.column * TILE_SIZE + halfWidth,
      y: island.row * TILE_SIZE + halfHeight,
      halfWidth: halfWidth - SHORE_INSET - SHORE_RADIUS,
      halfHeight: halfHeight - SHORE_INSET - SHORE_RADIUS,
      radius: SHORE_RADIUS,
    };
  });
  const rocks = arena.rocks.map(
    (rock): Obstacle => ({ x: rock.x, y: rock.y, halfWidth: 0, halfHeight: 0, radius: rock.radius }),
  );
  return [...islands, ...rocks];
}

function shipConfigOf(config: GameplayConfig, kind: ShipKind): ShipConfig {
  return config[kind];
}

export function createShip(
  id: number,
  kind: ShipKind,
  config: GameplayConfig,
  pose: { x: number; y: number; heading: number },
  health?: number,
): Ship {
  const shipConfig = shipConfigOf(config, kind);
  return {
    id,
    kind,
    team: kind === 'player' ? 'player' : 'enemy',
    config: shipConfig,
    hull: shipConfig.hull,
    ...pose,
    prevX: pose.x,
    prevY: pose.y,
    prevHeading: pose.heading,
    speed: 0,
    health: health ?? shipConfig.maxHealth,
    alive: true,
    cooldowns: { front: 0, left: 0, right: 0 },
  };
}

export function headingTo(from: { x: number; y: number }, to: { x: number; y: number }): number {
  return Math.atan2(to.y - from.y, to.x - from.x);
}

export function addEnemy(world: World, placement: EnemyPlacement): Ship {
  const heading = placement.heading ?? headingTo(placement, world.player);
  const pose = { x: placement.x, y: placement.y, heading };
  const enemy = createShip(world.nextId, placement.kind, world.config, pose, placement.health);
  world.nextId += 1;
  world.enemies.push(enemy);
  return enemy;
}

export function createWorld(setup: MatchSetup): World {
  const { config, arena } = setup;
  const obstacles = createObstacles(arena);
  const flowField = new FlowField(arena.width, arena.height, obstacles, config.chaser.hull.radius + 14);
  const world: World = {
    config,
    arena,
    obstacles,
    rng: new Rng(setup.seed),
    flowField,
    spawnEnabled: setup.spawnEnabled ?? true,
    durationTicks: Math.round(config.match.durationSeconds * TICK_RATE),
    spawnIntervalTicks: Math.max(1, Math.round(config.spawn.intervalSeconds * TICK_RATE)),
    player: createShip(1, 'player', config, { ...arena.playerStart }),
    enemies: [],
    projectiles: [],
    events: [],
    spawnBag: [],
    tick: 0,
    spawnedCount: 0,
    pendingSpawns: 0,
    score: 0,
    nextId: 2,
    endReason: null,
  };
  flowField.update(world.player);
  setup.enemies?.forEach((placement) => addEnemy(world, placement));
  return world;
}

export const elapsedSeconds = (world: World): number => world.tick / TICK_RATE;
export const remainingSeconds = (world: World): number =>
  Math.max(0, (world.durationTicks - world.tick) / TICK_RATE);
