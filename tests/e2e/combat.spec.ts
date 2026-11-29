import { CENTER, eventsOf, expect, hold, snapshot, startMatch, step, test, UP } from './support';

test.describe('movement', () => {
  test('sails forward and turns to both sides', async ({ page }) => {
    await startMatch(page);
    const before = (await snapshot(page)).player;
    await hold(page, ['w'], 1000);
    const sailed = (await snapshot(page)).player;
    expect(sailed.y).toBeLessThan(before.y - 60);
    await hold(page, ['a'], 400);
    const left = (await snapshot(page)).player;
    expect(left.heading).toBeLessThan(sailed.heading);
    await hold(page, ['ArrowRight'], 800);
    expect((await snapshot(page)).player.heading).toBeGreaterThan(left.heading);
  });

  test('stays inside the arena', async ({ page }) => {
    await startMatch(page, { playerStart: { x: 1650, y: 500, heading: 0 } });
    await hold(page, ['w'], 5000);
    const { player, arena } = await snapshot(page);
    expect(player.x + player.hull.halfLength + player.hull.radius).toBeLessThanOrEqual(arena.width + 0.01);
    expect(player.x).toBeGreaterThan(1700);
  });

  test('is blocked by islands', async ({ page }) => {
    // The first island spans x 256 to 512 and y 192 to 448.
    await startMatch(page, { openSea: false, playerStart: { x: 384, y: 640, heading: UP } });
    await hold(page, ['w'], 4000);
    const { player } = await snapshot(page);
    expect(player.y - player.hull.halfLength - player.hull.radius).toBeGreaterThan(448 - 8);
    expect(player.y).toBeLessThan(520);
  });
});

test.describe('weapons', () => {
  test('fires one frontal projectile and respects the cooldown', async ({ page }) => {
    await startMatch(page);
    expect(eventsOf(await hold(page, ['Space'], 400), 'shot')).toHaveLength(1);
    expect((await snapshot(page)).projectiles).toHaveLength(1);
    expect(eventsOf(await hold(page, ['Space'], 1000), 'shot')).toHaveLength(3);
  });

  test('fires three parallel projectiles to each side', async ({ page }) => {
    await startMatch(page);
    await hold(page, ['q'], 100);
    let { projectiles } = await snapshot(page);
    expect(projectiles).toHaveLength(3);
    expect(projectiles.every((shot) => shot.vx < 0 && Math.abs(shot.vy) < 1e-6)).toBe(true);
    await hold(page, ['e'], 100);
    ({ projectiles } = await snapshot(page));
    expect(projectiles.filter((shot) => shot.vx > 0)).toHaveLength(3);
  });

  test('moves and fires at the same time', async ({ page }) => {
    await startMatch(page);
    const events = await hold(page, ['w', 'd', 'Space', 'e'], 300);
    expect(eventsOf(events, 'shot').map((shot) => shot.slot).sort()).toEqual(['front', 'right']);
    const { player } = await snapshot(page);
    expect(player.heading).toBeGreaterThan(UP);
    expect(player.speed).toBeGreaterThan(0);
  });

  test('keeps a tap that is shorter than one frame', async ({ page }) => {
    await startMatch(page);
    await page.keyboard.press('Space');
    expect(eventsOf(await step(page, 50), 'shot')).toHaveLength(1);
  });

  test('damages once per projectile and scores each enemy once', async ({ page }) => {
    await startMatch(page, {
      enemies: [{ kind: 'shooter', x: CENTER.x, y: CENTER.y - 220, heading: UP, health: 40 }],
    });
    const first = await hold(page, ['Space'], 400);
    const second = await hold(page, ['Space'], 600);
    const events = [...first, ...second];
    expect(eventsOf(events, 'hit').filter((hit) => hit.kind === 'shooter')).toHaveLength(1);
    expect(eventsOf(events, 'destroyed')).toHaveLength(1);
    expect(eventsOf(events, 'scored')).toHaveLength(1);
    await hold(page, ['Space'], 1500);
    await expect(page.getByTestId('hud-score')).toHaveText('1');
  });

  test('a broadside volley scores a single point', async ({ page }) => {
    await startMatch(page, { enemies: [{ kind: 'shooter', x: CENTER.x - 130, y: CENTER.y, heading: Math.PI / 2, health: 5 }] });
    await hold(page, ['q'], 600);
    expect((await snapshot(page)).score).toBe(1);
  });

  test('islands stop projectiles', async ({ page }) => {
    await startMatch(page, {
      openSea: false,
      playerStart: { x: 384, y: 540, heading: UP },
      enemies: [{ kind: 'shooter', x: 384, y: 110, health: 5, heading: 0 }],
    });
    const events = await hold(page, ['Space'], 600);
    expect(eventsOf(events, 'obstacle_hit').length).toBeGreaterThan(0);
    expect((await snapshot(page)).score).toBe(0);
  });
});

test.describe('enemies', () => {
  test('Chaser pursues, explodes on impact and gives no points', async ({ page }) => {
    await startMatch(page, { enemies: [{ kind: 'chaser', x: CENTER.x + 400, y: CENTER.y }] });
    await step(page, 1000);
    const { enemies } = await snapshot(page);
    expect(enemies[0]?.x).toBeLessThan(CENTER.x + 350);
    const events = await step(page, 4000);
    expect(eventsOf(events, 'rammed')).toHaveLength(1);
    const after = await snapshot(page);
    expect(after.enemies).toHaveLength(0);
    expect(after.score).toBe(0);
    await expect(page.getByTestId('hud-health')).toHaveText('80 / 100');
    await step(page, 1000);
    await expect(page.getByTestId('hud-health')).toHaveText('80 / 100');
  });

  test('Shooter approaches and only fires inside its range', async ({ page }) => {
    await startMatch(page, { enemies: [{ kind: 'shooter', x: CENTER.x, y: 60 }] });
    expect(eventsOf(await step(page, 500), 'shot')).toHaveLength(0);
    const events = await step(page, 6000);
    const shots = eventsOf(events, 'shot');
    expect(shots.length).toBeGreaterThan(0);
    for (const shot of shots) expect(Math.hypot(shot.x - CENTER.x, shot.y - CENTER.y)).toBeLessThanOrEqual(362);
    await step(page, 1000);
    expect((await snapshot(page)).player.health).toBeLessThan(100);
  });

  test('spawns both types at every configured interval', async ({ page }) => {
    await startMatch(page, { openSea: false, spawnEnabled: true });
    await step(page, 2900);
    expect((await snapshot(page)).spawnedCount).toBe(0);
    await step(page, 200);
    expect((await snapshot(page)).spawnedCount).toBe(1);
    const events = await step(page, 12_000);
    const kinds = eventsOf(events, 'spawned').map((event) => event.kind);
    expect(kinds).toHaveLength(4);
    expect(new Set(kinds)).toEqual(new Set(['chaser', 'shooter']));
  });
});
