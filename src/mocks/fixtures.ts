import type { MatchConfig, MatchRecord } from '@/api/contracts';
import { Rng } from '@/game/sim/rng';

const CAPTAINS = [
  'Captain Flint', 'Red Sparrow', 'Storm Rider', 'Sea Wolf', 'Iron Maeve', 'Salty Pete',
  'Black Coral', 'Anne Tempest', 'Old Barnacle', 'Mad Morgan', 'Silver Tide', 'Dusk Corsair',
] as const;
const FIRST_DAY = Date.UTC(2026, 8, 1, 12);
const HOUR = 3_600_000;
const DEFAULT_COUNT = 12;
const MANY_COUNT = 47;

function seedOf(text: string): number {
  let hash = 17;
  for (const char of text) hash = (Math.imul(hash, 31) + (char.codePointAt(0) ?? 0)) >>> 0;
  return hash;
}

function createFixture(index: number, rng: Rng, config: MatchConfig, id: string, player: { id: string; name: string }): MatchRecord {
  const spawned = config.sessionSeconds / config.spawnSeconds;
  const survived = rng.next() > 0.35;
  const durationMs = survived
    ? config.sessionSeconds * 1000
    : Math.round(config.sessionSeconds * 1000 * rng.range(0.3, 0.95));
  const score = Math.floor(spawned * rng.range(0.1, 0.8) * (durationMs / (config.sessionSeconds * 1000)));
  return {
    matchId: `${id}-${config.configKey}-${index}`,
    playerId: player.id,
    playerName: player.name,
    finishedAt: new Date(FIRST_DAY + index * 7 * HOUR).toISOString(),
    score,
    durationMs,
    endReason: survived ? 'time_up' : 'player_destroyed',
    config,
  };
}

/** Rivals exist for every configuration and are always the same for the same one. */
export function rivalFixtures(config: MatchConfig, many: boolean): MatchRecord[] {
  const rng = new Rng(seedOf(config.configKey));
  return Array.from({ length: many ? MANY_COUNT : DEFAULT_COUNT }, (_, index) => {
    const slot = index % CAPTAINS.length;
    return createFixture(index, rng, config, 'rival', { id: `rival-${slot}`, name: CAPTAINS[slot] ?? 'Unknown' });
  });
}

/** Earlier matches of the local player, present in both tabs in the multi-page scenario. */
export function playerFixtures(config: MatchConfig, playerId: string, name: string): MatchRecord[] {
  const rng = new Rng(seedOf(`player-${config.configKey}`));
  return Array.from({ length: 13 }, (_, index) =>
    createFixture(index, rng, config, 'past', { id: playerId, name }),
  );
}
