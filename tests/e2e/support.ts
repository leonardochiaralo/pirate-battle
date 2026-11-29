import { test as base, expect, type Page } from '@playwright/test';
import type { EnemyPlacement, Projectile, Ship, SimEvent } from '@/game/sim/types';
import type { Obstacle } from '@/game/sim/geometry';

export { expect };

export interface Snapshot {
  tick: number;
  score: number;
  spawnedCount: number;
  endReason: string | null;
  phase: string;
  arena: { width: number; height: number };
  player: Ship;
  enemies: Ship[];
  projectiles: Projectile[];
  obstacles: Obstacle[];
}

export interface Scenario {
  seed?: number;
  openSea?: boolean;
  playerStart?: { x: number; y: number; heading: number };
  enemies?: EnemyPlacement[];
  spawnEnabled?: boolean;
  frozen?: boolean;
}

/** Browser-level notices of simulated network failures, not application errors. */
const EXPECTED_CONSOLE = /Failed to load resource|unknown error occurred when fetching the script/;
const PREFIX = 'pirate-battle:v1:';

export const UP = -Math.PI / 2;
export const CENTER = { x: 896, y: 552 };

/** Every test runs in a fresh context and fails on unhandled errors. */
export const test = base.extend<{ consoleErrors: string[] }>({
  consoleErrors: [
    async ({ page }, use) => {
      const errors: string[] = [];
      page.on('pageerror', (error) => errors.push(error.message));
      page.on('console', (message) => {
        if (message.type() === 'error' && !EXPECTED_CONSOLE.test(message.text())) errors.push(message.text());
      });
      await use(errors);
      expect(errors, 'unhandled console errors').toEqual([]);
    },
    { auto: true },
  ],
});

/** Seeds localStorage once per context, so reloads keep what the app wrote. */
export async function seedStorage(page: Page, values: Record<string, unknown>): Promise<void> {
  await page.addInitScript(
    ({ entries, prefix }) => {
      if (sessionStorage.getItem('seeded')) return;
      sessionStorage.setItem('seeded', '1');
      for (const [key, value] of entries) localStorage.setItem(prefix + key, JSON.stringify(value));
    },
    { entries: Object.entries(values), prefix: PREFIX },
  );
}

export const useNetwork = (page: Page, scenario: string) => seedStorage(page, { scenario });

export async function setNetwork(page: Page, scenario: string): Promise<void> {
  await page.evaluate(
    ([key, value]) => localStorage.setItem(key ?? '', JSON.stringify(value)),
    [`${PREFIX}scenario`, scenario],
  );
}

export async function prepare(page: Page, scenario: Scenario): Promise<void> {
  await page.addInitScript((value) => {
    (window as unknown as { __PB_SCENARIO__: unknown }).__PB_SCENARIO__ = value;
  }, scenario);
}

export const playButton = (page: Page) => page.getByRole('button', { name: 'Play', exact: true });

export async function waitForMatch(page: Page): Promise<void> {
  await page.waitForFunction(() => '__PB_TEST__' in window);
  await expect(page.getByTestId('arena').locator('canvas')).toBeVisible();
}

export async function startMatch(page: Page, scenario: Scenario = {}): Promise<void> {
  await prepare(page, { frozen: true, spawnEnabled: false, openSea: true, ...scenario });
  await page.goto('/');
  await playButton(page).click();
  await waitForMatch(page);
}

type Bridge = { snapshot(): Snapshot; step(ms: number): SimEvent[]; setFrozen(value: boolean): void };
type BridgeWindow = { __PB_TEST__: Bridge };

export const snapshot = (page: Page): Promise<Snapshot> =>
  page.evaluate(() => (window as unknown as BridgeWindow).__PB_TEST__.snapshot());

export const step = (page: Page, ms: number): Promise<SimEvent[]> =>
  page.evaluate((value) => (window as unknown as BridgeWindow).__PB_TEST__.step(value), ms);

export const setFrozen = (page: Page, frozen: boolean): Promise<void> =>
  page.evaluate((value) => (window as unknown as BridgeWindow).__PB_TEST__.setFrozen(value), frozen);

/** Holds real keys while the simulation clock advances. */
export async function hold(page: Page, keys: string[], ms: number): Promise<SimEvent[]> {
  for (const key of keys) await page.keyboard.down(key);
  const events = await step(page, ms);
  for (const key of keys) await page.keyboard.up(key);
  return events;
}

export const eventsOf = <T extends SimEvent['type']>(events: SimEvent[], type: T) =>
  events.filter((event): event is Extract<SimEvent, { type: T }> => event.type === type);

/** Ends the match through its real time limit. */
export async function finishByTime(page: Page): Promise<void> {
  await step(page, 181_000);
  await expect(page).toHaveURL(/\/result$/);
}

export const openHistory = (page: Page) => page.getByRole('tab', { name: 'Match History' }).click();
export const rows = (page: Page) => page.getByRole('tabpanel').locator('tbody tr');
export const goToMenu = (page: Page) => page.getByRole('button', { name: 'Main Menu' }).click();
