export interface HullConfig {
  /** Capsule radius in world units. */
  readonly radius: number;
  /** Half of the capsule axis, from the center to each cap center. */
  readonly halfLength: number;
}

export interface ShipConfig {
  readonly maxHealth: number;
  /** World units per second. */
  readonly maxSpeed: number;
  /** World units per second squared, used to speed up and to slow down. */
  readonly acceleration: number;
  /** Radians per second. */
  readonly turnRate: number;
  readonly hull: HullConfig;
}

export interface WeaponConfig {
  readonly cooldownSeconds: number;
  readonly damage: number;
  readonly projectileSpeed: number;
  /** A projectile expires at whichever comes first: range or lifetime. */
  readonly range: number;
  readonly lifetimeSeconds: number;
  readonly projectileRadius: number;
}

export interface BroadsideConfig extends WeaponConfig {
  readonly projectileCount: number;
  readonly spacing: number;
}

export interface GameplayConfig {
  readonly match: { readonly durationSeconds: number };
  readonly spawn: {
    readonly intervalSeconds: number;
    /** Entries per shuffle bag: every bag contains exactly these counts. */
    readonly distribution: { readonly chaser: number; readonly shooter: number };
    readonly minDistanceFromPlayer: number;
    readonly edgeBand: number;
    readonly clearance: number;
  };
  readonly player: ShipConfig & {
    readonly frontCannon: WeaponConfig;
    readonly broadside: BroadsideConfig;
  };
  readonly chaser: ShipConfig & { readonly impactDamage: number };
  readonly shooter: ShipConfig & {
    readonly cannon: WeaponConfig;
    readonly attackRange: number;
    /** The Shooter slows down inside this distance to hold its firing position. */
    readonly preferredRange: number;
    readonly aimToleranceRadians: number;
  };
}

const SHIP_HULL: HullConfig = { radius: 19, halfLength: 25 };

/** Every balance value lives here; the systems never hardcode gameplay numbers. */
export const DEFAULT_GAMEPLAY_CONFIG: GameplayConfig = {
  match: { durationSeconds: 120 },
  spawn: {
    intervalSeconds: 3,
    distribution: { chaser: 3, shooter: 2 },
    minDistanceFromPlayer: 430,
    edgeBand: 150,
    clearance: 24,
  },
  player: {
    maxHealth: 100,
    maxSpeed: 165,
    acceleration: 260,
    turnRate: 2.5,
    hull: SHIP_HULL,
    frontCannon: {
      cooldownSeconds: 0.45,
      damage: 20,
      projectileSpeed: 520,
      range: 520,
      lifetimeSeconds: 1.2,
      projectileRadius: 5,
    },
    broadside: {
      cooldownSeconds: 1.3,
      damage: 20,
      projectileSpeed: 460,
      range: 380,
      lifetimeSeconds: 1,
      projectileRadius: 5,
      projectileCount: 3,
      spacing: 18,
    },
  },
  chaser: {
    maxHealth: 40,
    maxSpeed: 115,
    acceleration: 160,
    turnRate: 1.7,
    hull: SHIP_HULL,
    impactDamage: 20,
  },
  shooter: {
    maxHealth: 60,
    maxSpeed: 85,
    acceleration: 120,
    turnRate: 1.4,
    hull: SHIP_HULL,
    cannon: {
      cooldownSeconds: 2.2,
      damage: 8,
      projectileSpeed: 300,
      range: 420,
      lifetimeSeconds: 1.6,
      projectileRadius: 5,
    },
    attackRange: 360,
    preferredRange: 270,
    aimToleranceRadians: 0.12,
  },
};

export interface MatchOptions {
  readonly sessionSeconds: number;
  readonly spawnSeconds: number;
}

export const OPTION_LIMITS = {
  sessionSeconds: { min: 60, max: 180, step: 10, fallback: 120 },
  spawnSeconds: { min: 1, max: 10, step: 1, fallback: 3 },
} as const;

export const DEFAULT_OPTIONS: MatchOptions = {
  sessionSeconds: OPTION_LIMITS.sessionSeconds.fallback,
  spawnSeconds: OPTION_LIMITS.spawnSeconds.fallback,
};

function deepFreeze<T>(value: T): T {
  if (typeof value === 'object' && value !== null && !Object.isFrozen(value)) {
    Object.freeze(value);
    Object.values(value).forEach(deepFreeze);
  }
  return value;
}

/** Immutable snapshot used by one match; later option changes never reach it. */
export function createConfigSnapshot(
  options: MatchOptions,
  base: GameplayConfig = DEFAULT_GAMEPLAY_CONFIG,
): GameplayConfig {
  const copy = structuredClone(base);
  return deepFreeze({
    ...copy,
    match: { ...copy.match, durationSeconds: options.sessionSeconds },
    spawn: { ...copy.spawn, intervalSeconds: options.spawnSeconds },
  });
}

function stableStringify(value: unknown): string {
  if (typeof value !== 'object' || value === null) return JSON.stringify(value);
  const entries = Object.entries(value).sort(([a], [b]) => (a < b ? -1 : 1));
  return `{${entries.map(([k, v]) => `${k}:${stableStringify(v)}`).join(',')}}`;
}

/** Identifies comparable matches: options are readable, the balance is hashed (FNV-1a). */
export function createConfigKey(config: GameplayConfig): string {
  let hash = 0x811c9dc5;
  for (const char of stableStringify(config)) {
    hash = Math.imul(hash ^ (char.codePointAt(0) ?? 0), 0x01000193) >>> 0;
  }
  const { durationSeconds } = config.match;
  return `t${durationSeconds}-s${config.spawn.intervalSeconds}-${hash.toString(16).padStart(8, '0')}`;
}
