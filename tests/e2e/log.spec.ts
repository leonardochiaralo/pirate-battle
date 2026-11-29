import type { Page } from '@playwright/test';
import { CENTER, expect, finishByTime, goToMenu, hold, openHistory, playButton, rows, seedStorage, setNetwork, startMatch, test, useNetwork } from './support';

const status = 'submission-status';

test.describe('ranking and history', () => {
  test('lists and paginates the ranking in order', async ({ page }) => {
    await page.goto('/');
    await expect(rows(page)).toHaveCount(5);
    const scores = (await rows(page).locator('td:nth-child(3)').allTextContents()).map(Number);
    expect(scores).toEqual([...scores].sort((a, b) => b - a));
    await page.getByRole('button', { name: 'Next page' }).click();
    await expect(page.getByText('Page 2 of 3')).toBeVisible();
    await expect(rows(page).first()).toContainText('06');
    await page.getByRole('button', { name: 'Previous page' }).click();
    await expect(page.getByRole('button', { name: 'Previous page' })).toBeDisabled();
  });

  test('paginates the history in the multi-page scenario', async ({ page }) => {
    await useNetwork(page, 'multi-page');
    await page.goto('/');
    await expect(page.getByText('Page 1 of 12')).toBeVisible();
    await openHistory(page);
    await expect(page.getByText('Page 1 of 3')).toBeVisible();
    await page.getByRole('button', { name: 'Next page' }).click();
    await page.getByRole('button', { name: 'Next page' }).click();
    await expect(rows(page)).toHaveCount(3);
    await expect(page.getByRole('button', { name: 'Next page' })).toBeDisabled();
  });

  test('shows loading and empty states', async ({ page }) => {
    await useNetwork(page, 'slow');
    await page.goto('/');
    await expect(page.getByText('Loading...')).toBeVisible();
    await setNetwork(page, 'empty');
    await openHistory(page);
    await expect(page.getByText('You have not finished any battle yet.')).toBeVisible();
    await page.getByRole('tab', { name: 'Ranking' }).click();
    await expect(page.getByText('No captain has been ranked yet.')).toBeVisible();
  });

  for (const [scenario, message] of [
    ['http-4xx', 'rejected the request (400)'],
    ['http-5xx', 'unavailable right now'],
    ['offline', 'Could not reach the server'],
    ['timeout', 'took too long'],
  ] as const) {
    test(`shows an error and recovers from ${scenario}`, async ({ page }) => {
      await useNetwork(page, scenario);
      await page.goto('/');
      const alert = page.getByRole('tabpanel').getByRole('alert');
      await expect(alert).toContainText(message, { timeout: 15_000 });
      await setNetwork(page, 'success');
      await alert.getByRole('button', { name: 'Try Again' }).click();
      await expect(rows(page)).toHaveCount(5);
    });
  }

  test('a ranking failure does not affect the history or the game', async ({ page }) => {
    await useNetwork(page, 'ranking-failure');
    await page.goto('/');
    await expect(page.getByRole('tabpanel').getByRole('alert')).toBeVisible();
    await openHistory(page);
    await expect(page.getByText('You have not finished any battle yet.')).toBeVisible();
    await expect(playButton(page)).toBeEnabled();
  });

  test('a history failure does not affect the ranking', async ({ page }) => {
    await useNetwork(page, 'history-failure');
    await page.goto('/');
    await expect(rows(page)).toHaveCount(5);
    await openHistory(page);
    await expect(page.getByRole('tabpanel').getByRole('alert')).toBeVisible();
  });

  test('tabs follow the keyboard pattern', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('tab', { name: 'Ranking' }).focus();
    await page.keyboard.press('ArrowRight');
    await expect(page.getByRole('tab', { name: 'Match History' })).toBeFocused();
    await expect(page.getByRole('tab', { name: 'Match History' })).toHaveAttribute('aria-selected', 'true');
  });

  test('selects a scenario in the interface and by URL, and resets', async ({ page }) => {
    await page.goto('/?scenario=empty');
    await expect(page.getByText('No captain has been ranked yet.')).toBeVisible();
    await page.getByRole('button', { name: /Network scenarios/ }).click();
    const dialog = page.getByRole('dialog', { name: 'Network scenarios' });
    await dialog.getByLabel('Scenario').selectOption('multi-page');
    await dialog.getByRole('button', { name: 'Close' }).click();
    await expect(page.getByRole('button', { name: /Network scenarios/ })).toBeFocused();
    await expect(page.getByText('Page 1 of 12')).toBeVisible();
    await page.getByRole('button', { name: /Network scenarios/ }).click();
    await dialog.getByRole('button', { name: 'Reset Data' }).click();
    await page.keyboard.press('Escape');
    await expect(page.getByText('Page 1 of 3')).toBeVisible();
  });
});

test.describe('recording matches', () => {
  const battle = { enemies: [{ kind: 'shooter' as const, x: CENTER.x, y: CENTER.y - 200, health: 5 }] };

  async function playAndFinish(page: Page) {
    await startMatch(page, battle);
    await hold(page, ['Space'], 600);
    await finishByTime(page);
  }

  /** Asks for one large page, because the local player may be on any visible page. */
  async function countOwnRanking(page: Page): Promise<number> {
    return page.evaluate(async () => {
      const profile = JSON.parse(localStorage.getItem('pirate-battle:v1:profile') ?? '{}') as { playerId: string };
      const { config } = JSON.parse(localStorage.getItem('pirate-battle:v1:last-result') ?? '{}') as { config: Record<string, string> };
      const query = new URLSearchParams({ ...config, page: '1', pageSize: '50' });
      const response = await fetch(`/api/rankings?${query.toString()}`);
      const body = (await response.json()) as { items: { playerId: string }[] };
      return body.items.filter((item) => item.playerId === profile.playerId).length;
    });
  }

  async function verify(page: Page) {
    await goToMenu(page);
    await expect(rows(page)).toHaveCount(5);
    expect(await countOwnRanking(page)).toBe(1);
    await openHistory(page);
    await expect(rows(page)).toHaveCount(1);
    await expect(rows(page).first()).toContainText('02:00');
    await expect(rows(page).first()).toContainText('Time up');
  }

  test('records once and updates both tabs', async ({ page }) => {
    await page.goto('/');
    await expect(rows(page)).toHaveCount(5);
    await playAndFinish(page);
    await expect(page.getByTestId(status)).toContainText('Match recorded');
    await verify(page);
  });

  test('recovers after a timeout that happened after the commit', async ({ page }) => {
    await useNetwork(page, 'timeout-after-commit');
    await playAndFinish(page);
    await expect(page.getByTestId(status)).toContainText('Recording');
    await expect(page.getByTestId(status)).toContainText('Match recorded', { timeout: 15_000 });
    await verify(page);
  });

  test('keeps the match during an outage and records it on a manual retry', async ({ page }) => {
    await useNetwork(page, 'outage-at-match-end');
    await playAndFinish(page);
    await expect(page.getByTestId(status)).toContainText('not recorded yet', { timeout: 15_000 });
    await page.getByRole('button', { name: 'Try Again' }).dblclick();
    await expect(page.getByTestId(status)).toContainText('Match recorded');
    await verify(page);
  });

  test('recovers a pending match after a refresh', async ({ page }) => {
    await useNetwork(page, 'http-5xx');
    await playAndFinish(page);
    await expect(page.getByTestId(status)).toContainText('not recorded yet', { timeout: 15_000 });
    await setNetwork(page, 'success');
    await page.reload();
    await expect(page.getByTestId(status)).toContainText('Match recorded');
    await verify(page);
  });

  test('allows a new match while a record is pending', async ({ page }) => {
    await useNetwork(page, 'http-5xx');
    await playAndFinish(page);
    await page.getByRole('button', { name: 'Play Again' }).click();
    await expect(page.locator('canvas')).toBeVisible();
    await finishByTime(page);
    await goToMenu(page);
    await expect(page.getByTestId('pending-notice')).toContainText('2 matches', { timeout: 15_000 });
    await setNetwork(page, 'success');
    await expect(async () => {
      const send = page.getByRole('button', { name: 'Send now' });
      if (await send.isVisible()) await send.click({ timeout: 1000 });
      await expect(page.getByTestId('pending-notice')).toBeHidden({ timeout: 1000 });
    }).toPass({ timeout: 15_000 });
    await openHistory(page);
    await expect(rows(page)).toHaveCount(2);
  });

  test('keeps a rejected record for a manual retry', async ({ page }) => {
    await useNetwork(page, 'http-4xx');
    await playAndFinish(page);
    await expect(page.getByTestId(status)).toContainText('could not be recorded');
    await setNetwork(page, 'success');
    await page.getByRole('button', { name: 'Try Again' }).click();
    await expect(page.getByTestId(status)).toContainText('Match recorded');
    await verify(page);
  });

  test('late responses do not replace newer data', async ({ page }) => {
    await seedStorage(page, { scenario: 'slow' });
    await startMatch(page, battle);
    await page.keyboard.press('Escape');
    await goToMenu(page);
    await openHistory(page);
    await expect(page.getByText('Loading...')).toBeVisible();
    // The slow read above was answered before this match existed.
    await playButton(page).click();
    await page.waitForFunction(() => '__PB_TEST__' in window);
    await setNetwork(page, 'success');
    await finishByTime(page);
    await expect(page.getByTestId(status)).toContainText('Match recorded');
    await goToMenu(page);
    await openHistory(page);
    await expect(rows(page)).toHaveCount(1);
    await page.waitForTimeout(2800);
    await expect(rows(page)).toHaveCount(1);
  });

  test('out-of-order responses show the requested page', async ({ page }) => {
    await useNetwork(page, 'out-of-order');
    await page.goto('/');
    await expect(page.getByText('Page 1 of 3')).toBeVisible();
    await page.getByRole('button', { name: 'Next page' }).click();
    await expect(page.getByText('Page 2 of 3')).toBeVisible();
    await page.waitForTimeout(1500);
    await expect(page.getByText('Page 2 of 3')).toBeVisible();
    await expect(rows(page).first()).toContainText('06');
  });
});
