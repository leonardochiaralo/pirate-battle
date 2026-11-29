import { CENTER, expect, finishByTime, goToMenu, hold, openHistory, playButton, rows, seedStorage, setFrozen, snapshot, startMatch, step, test, waitForMatch } from './support';

const lethal = Array.from({ length: 6 }, (_, i) => ({
  kind: 'chaser' as const,
  x: CENTER.x + Math.cos(i) * 300,
  y: CENTER.y + Math.sin(i) * 300,
}));

test('ends by time and shows the result', async ({ page }) => {
  await seedStorage(page, { options: { sessionSeconds: 60, spawnSeconds: 3 } });
  await startMatch(page);
  await step(page, 59_000);
  await expect(page.getByTestId('hud-time')).toHaveText('00:01');
  await step(page, 5000);
  await expect(page).toHaveURL(/\/result$/);
  await expect(page.getByTestId('result-reason')).toHaveText('Time up');
  await expect(page.getByTestId('result-time')).toHaveText('01:00');
});

test('ends by destruction, stops the simulation and restarts clean', async ({ page }) => {
  await startMatch(page, { enemies: lethal });
  await step(page, 15_000);
  const ended = await snapshot(page);
  expect(ended.endReason).toBe('player_destroyed');
  await step(page, 5000);
  expect((await snapshot(page)).tick).toBe(ended.tick);
  await expect(page).toHaveURL(/\/result$/);
  await expect(page.getByTestId('result-reason')).toHaveText('Ship destroyed');
  await page.getByRole('button', { name: 'Play Again' }).click();
  await waitForMatch(page);
  const fresh = await snapshot(page);
  expect(fresh).toMatchObject({ tick: 0, score: 0, endReason: null, phase: 'running' });
  expect(fresh.player.health).toBe(100);
  expect(fresh.enemies).toHaveLength(lethal.length);
  expect(fresh.projectiles).toHaveLength(0);
  await expect(page.getByTestId('hud-time')).toHaveText('02:00');
});

test('keeps the result after a refresh', async ({ page }) => {
  await startMatch(page, { enemies: [{ kind: 'shooter', x: CENTER.x, y: CENTER.y - 200, health: 5 }] });
  await hold(page, ['Space'], 600);
  await finishByTime(page);
  await expect(page.getByTestId('result-score')).toHaveText('1');
  await page.reload();
  await expect(page.getByTestId('result-score')).toHaveText('1');
  await expect(page.getByTestId('result-reason')).toHaveText('Time up');
  await expect(page.getByTestId('submission-status')).toContainText('recorded');
});

test.describe('pause', () => {
  test('suspends time manually and resumes without catching up', async ({ page }) => {
    await startMatch(page);
    await setFrozen(page, false);
    await expect.poll(async () => (await snapshot(page)).tick).toBeGreaterThan(10);
    await page.getByRole('button', { name: 'Pause' }).click();
    const dialog = page.getByRole('dialog', { name: 'Paused' });
    await expect(dialog).toBeVisible();
    await expect(page.getByRole('button', { name: 'Resume' })).toBeFocused();
    const before = (await snapshot(page)).tick;
    await page.waitForTimeout(1500);
    expect((await snapshot(page)).tick).toBe(before);
    // Resume and freeze inside the same task, so only the resume itself can advance time.
    await setFrozen(page, true);
    await page.getByRole('button', { name: 'Resume' }).click();
    await expect(dialog).toBeHidden();
    expect((await snapshot(page)).tick).toBe(before);
  });

  test('suspends cooldowns and drops keys held before the pause', async ({ page }) => {
    await startMatch(page);
    await page.keyboard.down('Space');
    await page.keyboard.down('w');
    await step(page, 100);
    const { player } = await snapshot(page);
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toBeVisible();
    await step(page, 5000);
    expect((await snapshot(page)).player.cooldowns).toEqual(player.cooldowns);
    await page.getByRole('button', { name: 'Resume' }).click();
    await step(page, 1000);
    const after = await snapshot(page);
    expect(after.projectiles.length).toBeLessThanOrEqual(1);
    expect(after.player.speed).toBe(0);
  });

  test('pauses when the window loses focus and waits for an explicit resume', async ({ page }) => {
    await startMatch(page);
    await page.evaluate(() => window.dispatchEvent(new Event('blur')));
    await expect(page.getByRole('dialog', { name: 'Paused' })).toBeVisible();
    await page.evaluate(() => window.dispatchEvent(new Event('focus')));
    await step(page, 2000);
    expect((await snapshot(page)).tick).toBe(0);
    await page.keyboard.press('Enter');
    await step(page, 1000);
    expect((await snapshot(page)).tick).toBe(60);
  });

  test('pauses when the tab is hidden', async ({ page }) => {
    await startMatch(page);
    await page.evaluate(() => {
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await expect(page.getByRole('dialog', { name: 'Paused' })).toBeVisible();
  });

  test('restart creates a new match', async ({ page }) => {
    await startMatch(page);
    await hold(page, ['w'], 2000);
    await page.keyboard.press('p');
    await page.getByRole('button', { name: 'Restart' }).click();
    await expect.poll(async () => (await snapshot(page).catch(() => null))?.tick).toBe(0);
    expect((await snapshot(page)).player.y).toBeCloseTo(CENTER.y);
    await expect(page.locator('canvas')).toHaveCount(1);
  });
});

test.describe('abandoning', () => {
  test('leaving does not record the match', async ({ page }) => {
    await startMatch(page);
    await step(page, 3000);
    await page.keyboard.press('Escape');
    await goToMenu(page);
    await openHistory(page);
    await expect(page.getByText('You have not finished any battle yet.')).toBeVisible();
    await page.goto('/result');
    await expect(page).toHaveURL(/\/$/);
  });

  test('refreshing the battle returns to the menu without recording', async ({ page }) => {
    await startMatch(page);
    await step(page, 3000);
    await page.reload();
    await expect(page).toHaveURL(/\/$/);
    await openHistory(page);
    await expect(page.getByText('You have not finished any battle yet.')).toBeVisible();
  });

  test('opening the battle URL directly returns to the menu', async ({ page }) => {
    await page.goto('/play');
    await expect(playButton(page)).toBeVisible();
  });

  test('survives repeated navigation between screens', async ({ page }) => {
    await startMatch(page);
    for (let i = 0; i < 5; i += 1) {
      await page.keyboard.press('Escape');
      await goToMenu(page);
      await expect(page.locator('canvas')).toHaveCount(0);
      await playButton(page).click();
      await waitForMatch(page);
      await expect(page.locator('canvas')).toHaveCount(1);
    }
    await hold(page, ['w'], 500);
    expect((await snapshot(page)).tick).toBe(30);
  });
});

test('options changed later only apply to new matches', async ({ page }) => {
  await startMatch(page);
  await page.evaluate(() =>
    localStorage.setItem('pirate-battle:v1:options', JSON.stringify({ sessionSeconds: 60, spawnSeconds: 5 })),
  );
  await step(page, 70_000);
  expect((await snapshot(page)).endReason).toBeNull();
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Restart' }).click();
  await expect(page.getByTestId('hud-time')).toHaveText('01:00');
});

test('game keys are only captured during gameplay', async ({ page }) => {
  await page.goto('/options');
  await page.getByLabel('Captain name').fill('');
  await page.getByLabel('Captain name').pressSequentially('wasd qe p');
  await expect(page.getByLabel('Captain name')).toHaveValue('wasd qe p');
  await expect(rows(page)).toHaveCount(0);
});
