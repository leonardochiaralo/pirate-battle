import { DEFAULT_ARENA, type ArenaDefinition } from '@/game/config/arena';
import type { GameSession } from '@/game/session/gameSession';
import type { EnemyPlacement, MatchSetup, SimEvent } from '@/game/sim/types';

/** Initial match conditions injected by E2E tests before the page loads. */
interface TestScenario {
  seed?: number;
  openSea?: boolean;
  playerStart?: ArenaDefinition['playerStart'];
  enemies?: EnemyPlacement[];
  spawnEnabled?: boolean;
  frozen?: boolean;
}

interface TestBridge {
  snapshot(): unknown;
  step(milliseconds: number): SimEvent[];
  setFrozen(frozen: boolean): void;
}

declare global {
  interface Window {
    __PB_SCENARIO__?: TestScenario;
    __PB_TEST__?: TestBridge;
  }
}

/** Only the `e2e` build contains the bridge; other builds drop these branches. */
const ENABLED = import.meta.env.MODE === 'e2e';

export function applyTestScenario(setup: MatchSetup): MatchSetup {
  const scenario = ENABLED ? window.__PB_SCENARIO__ : undefined;
  if (!scenario) return setup;
  const base = scenario.openSea ? { ...DEFAULT_ARENA, islands: [], rocks: [] } : DEFAULT_ARENA;
  return {
    ...setup,
    seed: scenario.seed ?? 7,
    arena: { ...base, playerStart: scenario.playerStart ?? base.playerStart },
    enemies: scenario.enemies ?? [],
    spawnEnabled: scenario.spawnEnabled ?? true,
  };
}

export const startsFrozen = (): boolean => ENABLED && window.__PB_SCENARIO__?.frozen === true;

export function connectTestBridge(session: GameSession): void {
  if (!ENABLED) return;
  window.__PB_TEST__ = {
    snapshot: () => {
      const { world } = session;
      return structuredClone({
        tick: world.tick,
        score: world.score,
        spawnedCount: world.spawnedCount,
        endReason: world.endReason,
        phase: session.hud.getSnapshot().phase,
        arena: { width: world.arena.width, height: world.arena.height },
        player: world.player,
        enemies: world.enemies,
        projectiles: world.projectiles,
        obstacles: world.obstacles,
      });
    },
    step: (milliseconds) => session.stepFrozen(milliseconds),
    setFrozen: (frozen) => session.setFrozen(frozen),
  };
}

export function disconnectTestBridge(): void {
  if (ENABLED) delete window.__PB_TEST__;
}
