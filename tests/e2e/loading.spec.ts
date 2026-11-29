import { expect, playButton, prepare, snapshot, test, waitForMatch } from './support';

for (const pattern of ['**/assets/ships.json', '**/assets/tiles.webp', '**/assets/water.webp']) {
  test(`reports a failure of ${pattern} and recovers on retry`, async ({ page, context }) => {
    let failing = true;
    let attempts = 0;
    await context.route(pattern, (route) => {
      attempts += 1;
      return failing ? route.abort() : route.continue();
    });
    await prepare(page, { frozen: true });
    await page.goto('/');
    await playButton(page).click();
    await expect(page.getByRole('alert')).toContainText('Could not load the battle');
    expect(attempts).toBeGreaterThan(0);
    await expect(page.locator('canvas')).toHaveCount(0);
    await page.getByRole('button', { name: 'Retry' }).click();
    await expect(page.getByRole('alert')).toContainText('Could not load the battle');
    failing = false;
    await page.getByRole('button', { name: 'Retry' }).click();
    await waitForMatch(page);
    expect((await snapshot(page)).phase).toBe('running');
  });
}

test('shows loading progress and allows leaving while loading', async ({ page, context }) => {
  let release = () => {};
  const gate = new Promise<void>((resolve) => { release = resolve; });
  await context.route('**/assets/ships.webp', async (route) => {
    await gate;
    await route.continue().catch(() => undefined);
  });
  await page.goto('/');
  await playButton(page).click();
  await expect(page.getByRole('progressbar', { name: 'Loading assets' })).toBeVisible();
  await page.getByRole('button', { name: 'Main Menu' }).click();
  release();
  await expect(playButton(page)).toBeVisible();
  await expect(page.locator('canvas')).toHaveCount(0);
});

test('the game works when the mock API cannot start', async ({ page, context }) => {
  await context.route('**/mockServiceWorker.js', (route) => route.abort());
  await prepare(page, { frozen: true });
  await page.goto('/');
  await expect(page.getByRole('tabpanel').getByRole('alert')).toBeVisible({ timeout: 15_000 });
  await playButton(page).click();
  await waitForMatch(page);
});
