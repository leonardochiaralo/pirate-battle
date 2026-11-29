import { DEFAULT_ARENA, type ArenaDefinition } from '@/game/config/arena';
import { createConfigSnapshot, type GameplayConfig } from '@/game/config/gameplayConfig';
import { stepWorld } from '@/game/sim/step';
import { IDLE_INPUT, type MatchSetup, type PlayerInput, type SimEvent, type World } from '@/game/sim/types';
import { createWorld } from '@/game/sim/world';

export const OPEN_SEA: ArenaDefinition = { ...DEFAULT_ARENA, islands: [], rocks: [] };
export const baseConfig: GameplayConfig = createConfigSnapshot({ sessionSeconds: 60, spawnSeconds: 3 });

export function makeWorld(overrides: Partial<MatchSetup> = {}): World {
  return createWorld({ config: baseConfig, seed: 7, arena: OPEN_SEA, spawnEnabled: false, ...overrides });
}

export function run(world: World, ticks: number, input: Partial<PlayerInput> = {}): SimEvent[] {
  const events: SimEvent[] = [];
  for (let i = 0; i < ticks; i += 1) {
    stepWorld(world, { ...IDLE_INPUT, ...input });
    events.push(...world.events);
  }
  return events;
}

export const eventsOf = <T extends SimEvent['type']>(events: SimEvent[], type: T) =>
  events.filter((event): event is Extract<SimEvent, { type: T }> => event.type === type);
