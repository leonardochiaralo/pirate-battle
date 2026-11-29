import type { MatchRecord } from '@/api/contracts';
import { DEFAULT_ARENA } from '@/game/config/arena';
import { createConfigKey, createConfigSnapshot } from '@/game/config/gameplayConfig';
import type { MatchOutcome } from '@/game/session/gameSession';
import type { MatchSetup } from '@/game/sim/types';
import { loadOptions, loadProfile } from '@/storage/preferences';
import { applyTestScenario } from '@/testing/testBridge';

export interface Match {
  readonly matchId: string;
  readonly setup: MatchSetup;
  readonly toRecord: (outcome: MatchOutcome) => MatchRecord;
}

/** Takes the snapshot of options and player that this match keeps until it ends. */
export function createMatch(): Match {
  const matchId = crypto.randomUUID();
  const options = loadOptions();
  const profile = loadProfile();
  const config = createConfigSnapshot(options);
  const seed = crypto.getRandomValues(new Uint32Array(1))[0] ?? 1;
  return {
    matchId,
    setup: applyTestScenario({ config, seed, arena: DEFAULT_ARENA }),
    toRecord: (outcome) => ({
      matchId,
      playerId: profile.playerId,
      playerName: profile.name,
      finishedAt: new Date().toISOString(),
      ...outcome,
      config: { configKey: createConfigKey(config), ...options },
    }),
  };
}
