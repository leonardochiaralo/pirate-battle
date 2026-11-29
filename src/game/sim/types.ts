import type { ArenaDefinition } from '../config/arena';
import type { GameplayConfig, HullConfig, ShipConfig } from '../config/gameplayConfig';
import type { FlowField } from './flowField';
import type { Obstacle } from './geometry';
import type { Rng } from './rng';

export const TICK_RATE = 60;
export const TICK_SECONDS = 1 / TICK_RATE;

export type EnemyKind = 'chaser' | 'shooter';
export type ShipKind = 'player' | EnemyKind;
export type Team = 'player' | 'enemy';
export type EndReason = 'time_up' | 'player_destroyed';
export type WeaponSlot = 'front' | 'left' | 'right';

export interface Ship {
  readonly id: number;
  readonly kind: ShipKind;
  readonly team: Team;
  readonly config: ShipConfig;
  readonly hull: HullConfig;
  x: number;
  y: number;
  heading: number;
  speed: number;
  prevX: number;
  prevY: number;
  prevHeading: number;
  health: number;
  alive: boolean;
  /** Remaining cooldown, in ticks, for each weapon. */
  readonly cooldowns: Record<WeaponSlot, number>;
}

export interface Projectile {
  readonly id: number;
  readonly team: Team;
  readonly damage: number;
  readonly radius: number;
  readonly vx: number;
  readonly vy: number;
  x: number;
  y: number;
  prevX: number;
  prevY: number;
  remainingRange: number;
  remainingSeconds: number;
  active: boolean;
}

export interface PlayerInput {
  thrust: boolean;
  /** -1 turns to port, 1 turns to starboard. */
  turn: number;
  fireFront: boolean;
  fireLeft: boolean;
  fireRight: boolean;
}

export const IDLE_INPUT: Readonly<PlayerInput> = {
  thrust: false,
  turn: 0,
  fireFront: false,
  fireLeft: false,
  fireRight: false,
};

export type DamageSource = 'player_projectile' | 'enemy_projectile' | 'chaser_impact' | 'self_destruct';

export type SimEvent =
  | { type: 'shot'; slot: WeaponSlot; shooter: ShipKind; x: number; y: number; heading: number }
  | { type: 'hit'; shipId: number; kind: ShipKind; x: number; y: number }
  | { type: 'splash'; x: number; y: number }
  | { type: 'obstacle_hit'; x: number; y: number }
  | { type: 'destroyed'; shipId: number; kind: ShipKind; x: number; y: number }
  | { type: 'rammed'; x: number; y: number }
  | { type: 'spawned'; shipId: number; kind: EnemyKind }
  | { type: 'scored'; score: number }
  | { type: 'ended'; reason: EndReason };

export interface EnemyPlacement {
  readonly kind: EnemyKind;
  readonly x: number;
  readonly y: number;
  readonly heading?: number;
  readonly health?: number;
}

/** Initial conditions of a match. Test scenarios only use this data, never mid-match edits. */
export interface MatchSetup {
  readonly config: GameplayConfig;
  readonly seed: number;
  readonly arena: ArenaDefinition;
  readonly enemies?: readonly EnemyPlacement[];
  readonly spawnEnabled?: boolean;
}

export interface World {
  readonly config: GameplayConfig;
  readonly arena: ArenaDefinition;
  readonly obstacles: readonly Obstacle[];
  readonly rng: Rng;
  readonly flowField: FlowField;
  readonly spawnEnabled: boolean;
  readonly durationTicks: number;
  readonly spawnIntervalTicks: number;
  readonly player: Ship;
  readonly enemies: Ship[];
  readonly projectiles: Projectile[];
  /** Events produced by the last step; consumed by rendering and audio. */
  readonly events: SimEvent[];
  readonly spawnBag: EnemyKind[];
  tick: number;
  spawnedCount: number;
  pendingSpawns: number;
  score: number;
  nextId: number;
  endReason: EndReason | null;
}
