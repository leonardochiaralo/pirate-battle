import type { CDPSession, Locator } from '@playwright/test';
import { eventsOf, expect, snapshot, startMatch, step, test, UP } from './support';

test.skip(({ hasTouch }) => !hasTouch, 'requires a touch device');

async function centerOf(locator: Locator) {
  const box = await locator.boundingBox();
  if (!box) throw new Error('control is not visible');
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

const touch = (cdp: CDPSession, type: 'touchStart' | 'touchEnd', points: { x: number; y: number; id: number }[]) =>
  cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points });

test('sails, turns and fires at the same time with several fingers', async ({ page, context }) => {
  await startMatch(page);
  const cdp = await context.newCDPSession(page);
  const sail = { ...(await centerOf(page.getByRole('button', { name: 'Sail forward' }))), id: 1 };
  const turn = { ...(await centerOf(page.getByRole('button', { name: 'Turn right' }))), id: 2 };
  const fire = { ...(await centerOf(page.getByRole('button', { name: 'Fire front cannon' }))), id: 3 };
  await touch(cdp, 'touchStart', [sail]);
  await touch(cdp, 'touchStart', [sail, turn]);
  await touch(cdp, 'touchStart', [sail, turn, fire]);
  const events = await step(page, 300);
  expect(eventsOf(events, 'shot')).toHaveLength(1);
  const { player } = await snapshot(page);
  expect(player.speed).toBeGreaterThan(0);
  expect(player.heading).toBeGreaterThan(UP);
  await touch(cdp, 'touchEnd', []);
  await step(page, 2000);
  expect((await snapshot(page)).player.speed).toBe(0);
});

test('fires both broadsides with taps', async ({ page }) => {
  await startMatch(page);
  await page.getByRole('button', { name: 'Fire left broadside' }).tap();
  await page.getByRole('button', { name: 'Fire right broadside' }).tap();
  expect(eventsOf(await step(page, 50), 'shot').map((shot) => shot.slot).sort()).toEqual(['left', 'right']);
});

test('arena, HUD and controls fit the screen', async ({ page }) => {
  await startMatch(page);
  const viewport = page.viewportSize();
  if (!viewport) throw new Error('missing viewport');
  const names = ['Sail forward', 'Turn left', 'Turn right', 'Fire front cannon', 'Fire left broadside', 'Fire right broadside', 'Pause'];
  for (const target of [page.locator('canvas'), ...names.map((name) => page.getByRole('button', { name }))]) {
    const box = await target.boundingBox();
    if (!box) throw new Error('element is not visible');
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.y).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(viewport.width + 1);
    expect(box.y + box.height).toBeLessThanOrEqual(viewport.height + 1);
  }
  const canvas = await page.locator('canvas').boundingBox();
  expect((canvas?.width ?? 0) / (canvas?.height ?? 1)).toBeCloseTo(1792 / 1024, 1);
});

test('portrait pauses the match and blocks resuming until landscape', async ({ page }) => {
  await startMatch(page);
  const before = await snapshot(page);
  await page.setViewportSize({ width: 412, height: 800 });
  await expect(page.getByText('Rotate your device')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Resume' })).toBeDisabled();
  await page.setViewportSize({ width: 863, height: 360 });
  await page.getByRole('button', { name: 'Resume' }).click();
  const after = await snapshot(page);
  expect(after.phase).toBe('running');
  expect(after.arena).toEqual(before.arena);
});
