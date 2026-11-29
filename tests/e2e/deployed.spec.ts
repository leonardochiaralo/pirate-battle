import { expect, playButton, rows, test } from './support';

/** Runs only with E2E_BASE_URL, against the published build (no test instrumentation). */
for (const path of ['/', '/options', '/play', '/result', '/?scenario=multi-page']) {
  test(`opens and reloads ${path}`, async ({ page }) => {
    expect((await page.goto(path))?.status()).toBe(200);
    expect((await page.reload())?.status()).toBe(200);
    await expect(page.getByRole('main')).toBeVisible();
  });
}

test('runs the mocks and a match without test hooks', async ({ page }) => {
  await page.goto('/');
  await expect(rows(page)).toHaveCount(5);
  await playButton(page).click();
  await expect(page.locator('canvas')).toBeVisible();
  await expect(page.getByTestId('hud-time')).toHaveText(/01:5\d/);
  expect(await page.evaluate(() => '__PB_TEST__' in window)).toBe(false);
});
