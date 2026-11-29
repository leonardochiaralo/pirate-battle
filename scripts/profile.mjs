// Profiles a three-minute battle and the memory of five play cycles on an optimized build.
// Usage: npm run build:e2e && npm run preview:e2e, then node scripts/profile.mjs [--headed]
import { mkdir, writeFile } from 'node:fs/promises';
import os from 'node:os';
import { chromium } from '@playwright/test';

const URL = process.env.PROFILE_URL ?? 'http://localhost:4174';
const SESSION_SECONDS = 180;
const SPAWN_SECONDS = Number(process.env.PROFILE_SPAWN ?? 3);
const CYCLES = 5;
const CYCLE_SECONDS = 12;
const VIEWPORT = { width: 1280, height: 800 };

const browser = await chromium.launch({
  headless: !process.argv.includes('--headed'),
  args: ['--enable-gpu', '--ignore-gpu-blocklist', ...(process.env.PROFILE_ARGS?.split(' ') ?? [])],
});
const context = await browser.newContext({ viewport: VIEWPORT });
const page = await context.newPage();
await page.addInitScript((options) => {
  localStorage.setItem('pirate-battle:v1:options', JSON.stringify(options));
}, { sessionSeconds: SESSION_SECONDS, spawnSeconds: SPAWN_SECONDS });
await page.goto(`${URL}/?profile=1`);

const gpu = await page.evaluate(() => {
  const gl = document.createElement('canvas').getContext('webgl2');
  const info = gl?.getExtension('WEBGL_debug_renderer_info');
  return info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : 'unknown';
});

const play = async (name) => {
  await page.getByRole('button', { name, exact: true }).click();
  await page.waitForFunction(() => '__PB_TEST__' in window);
};

/** Aims at the nearest enemy with real keys, reading the instrumented snapshot. */
async function fight(seconds) {
  const pressed = new Set();
  const set = async (key, down) => {
    if (down === pressed.has(key)) return;
    await page.keyboard[down ? 'down' : 'up'](key);
    if (down) pressed.add(key);
    else pressed.delete(key);
  };
  const deadline = Date.now() + seconds * 1000;
  while (Date.now() < deadline) {
    const error = await page.evaluate(() => {
      const world = window.__PB_TEST__?.snapshot();
      if (!world || world.endReason) return null;
      const { player, enemies } = world;
      const nearest = enemies.sort((a, b) =>
        Math.hypot(a.x - player.x, a.y - player.y) - Math.hypot(b.x - player.x, b.y - player.y))[0];
      if (!nearest) return 0;
      const delta = Math.atan2(nearest.y - player.y, nearest.x - player.x) - player.heading;
      return Math.atan2(Math.sin(delta), Math.cos(delta));
    });
    if (error === null) break;
    await set('a', error < -0.05);
    await set('d', error > 0.05);
    await set('Space', Math.abs(error) < 0.2);
    await page.waitForTimeout(40);
  }
  for (const key of [...pressed]) await set(key, false);
}

// The window covers loading and the closing explosion; the match itself ends by its own rules.
await play('Play');
await fight(SESSION_SECONDS + 30);
await page.waitForURL('**/result');
const frames = JSON.parse(await page.getByTestId('profile-report').textContent());
const result = {
  score: await page.getByTestId('result-score').textContent(),
  reason: await page.getByTestId('result-reason').textContent(),
  time: await page.getByTestId('result-time').textContent(),
};

const cdp = await context.newCDPSession(page);
const measure = async () => {
  for (let i = 0; i < 3; i += 1) await cdp.send('HeapProfiler.collectGarbage');
  await page.waitForTimeout(500);
  const { usedSize } = await cdp.send('Runtime.getHeapUsage');
  const { documents, nodes, jsEventListeners } = await cdp.send('Memory.getDOMCounters');
  return { heapMB: +(usedSize / 1048576).toFixed(2), documents, nodes, jsEventListeners };
};

await page.getByRole('button', { name: 'Main Menu' }).click();
await page.waitForTimeout(1500);
const memory = [{ cycle: 0, ...(await measure()) }];
for (let cycle = 1; cycle <= CYCLES; cycle += 1) {
  await play('Play');
  await fight(CYCLE_SECONDS);
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Main Menu' }).click();
  await page.waitForTimeout(1500);
  memory.push({ cycle, ...(await measure()) });
}

const report = {
  date: new Date().toISOString(),
  environment: {
    cpu: os.cpus()[0]?.model,
    memoryGB: Math.round(os.totalmem() / 2 ** 30),
    os: `${os.type()} ${os.release()}`,
    browser: `Chromium ${browser.version()}`,
    gpu,
    viewport: VIEWPORT,
    devicePixelRatio: await page.evaluate(() => devicePixelRatio),
  },
  match: { sessionSeconds: SESSION_SECONDS, spawnSeconds: SPAWN_SECONDS, ...result },
  frames,
  memory,
};
await browser.close();
await mkdir('reports/profiling', { recursive: true });
const file = `reports/profiling/${process.env.PROFILE_NAME ?? 'profile'}.json`;
await writeFile(file, `${JSON.stringify(report, null, 2)}\n`);
console.log(JSON.stringify(report, null, 2));
