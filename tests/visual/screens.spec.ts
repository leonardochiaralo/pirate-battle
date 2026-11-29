import { CENTER, expect, finishByTime, hold, rows, startMatch, step, test } from '../e2e/support';

test('menu', async ({ page }) => {
  await page.goto('/');
  await expect(rows(page)).toHaveCount(5);
  await expect(page.getByText('Updating...')).toBeHidden();
  await page.evaluate(() => document.fonts.ready);
  await expect(page).toHaveScreenshot('menu.png');
});

test('arena', async ({ page }) => {
  await startMatch(page, {
    openSea: false,
    enemies: [
      { kind: 'chaser', x: 300, y: 560, health: 20 },
      { kind: 'shooter', x: CENTER.x + 330, y: 512, health: 12 },
    ],
  });
  await hold(page, ['q', 'e', 'Space'], 200);
  await page.evaluate(() => document.fonts.ready);
  await expect(page).toHaveScreenshot('arena.png');
});

test('result', async ({ page }) => {
  await startMatch(page, { enemies: [{ kind: 'shooter', x: CENTER.x, y: CENTER.y - 200, health: 5 }] });
  await hold(page, ['Space'], 600);
  await step(page, 1000);
  await finishByTime(page);
  await expect(page.getByTestId('submission-status')).toContainText('Match recorded');
  await page.evaluate(() => document.fonts.ready);
  await expect(page).toHaveScreenshot('result.png');
});
