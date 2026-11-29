import { expect, playButton, prepare, snapshot, test, waitForMatch } from './support';

test('mounts, leaves and mounts again under React Strict Mode', async ({ page }) => {
  await prepare(page, { spawnEnabled: false });
  await page.goto('/');
  for (let i = 0; i < 3; i += 1) {
    await playButton(page).click();
    await waitForMatch(page);
    await expect(page.locator('canvas')).toHaveCount(1);
    await expect.poll(async () => (await snapshot(page)).tick).toBeGreaterThan(5);
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Main Menu' }).click();
    await expect(page.locator('canvas')).toHaveCount(0);
  }
});
