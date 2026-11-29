import { z } from 'zod';
import { readStored, removeStored, writeStored } from '@/storage/localStore';

export const SCENARIOS = {
  success: 'Everything works',
  empty: 'Empty ranking and history',
  'multi-page': 'Many pages in both tabs',
  slow: 'Slow responses (2.5 s)',
  'variable-latency': 'Variable latency (seeded, 0.1 to 1.5 s)',
  'out-of-order': 'Responses arrive out of order',
  timeout: 'Every request times out',
  offline: 'Connection failure',
  'http-4xx': 'HTTP 400 on every request',
  'http-5xx': 'HTTP 503 on every request',
  'ranking-failure': 'Only the ranking fails',
  'history-failure': 'Only the match history fails',
  'timeout-after-commit': 'Match is saved but the reply times out',
  'outage-at-match-end': 'Saving fails three times, then recovers',
} as const;

export type ScenarioId = keyof typeof SCENARIOS;

const STORAGE_KEY = 'scenario';
const scenarioSchema = z.enum(Object.keys(SCENARIOS) as [ScenarioId, ...ScenarioId[]]);

export const isScenarioId = (value: unknown): value is ScenarioId =>
  scenarioSchema.safeParse(value).success;
export const getScenario = (): ScenarioId => readStored(STORAGE_KEY, scenarioSchema) ?? 'success';
export const setScenario = (id: ScenarioId): boolean => writeStored(STORAGE_KEY, id);
export const clearScenario = (): void => removeStored(STORAGE_KEY);

/** `?scenario=slow` selects a scenario on load, making a failure reproducible by URL. */
export function applyScenarioFromUrl(): void {
  const requested = new URLSearchParams(window.location.search).get('scenario');
  if (isScenarioId(requested)) setScenario(requested);
}
