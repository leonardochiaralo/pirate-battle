# Pirate Battle

A top-down 2D naval shooter built with React, TypeScript and PixiJS for the
[Jungle Gaming game developer challenge](https://github.com/junglegaming/game-developer-challenge).
Sail between islands, sink Chasers and Shooters, and score until the time runs out.

- **Play online:** <https://pirate-battle-red.vercel.app>
- **Estimated delivery:** 2 days
- **Architecture and decisions:** [ARCHITECTURE.md](ARCHITECTURE.md)
- **Assets and licenses:** [CREDITS.md](CREDITS.md)
- **Test and profiling reports:** [reports/](reports/README.md)

## Setup

Requires Node.js 22.12 or newer. No private service is needed.

```bash
npm ci
npm run dev
```

| Command | Purpose |
| --- | --- |
| `npm run dev` | Development server (React Strict Mode) |
| `npm run build` / `npm run preview` | Optimized build and local preview |
| `npm run lint` / `npm run typecheck` | ESLint and strict TypeScript |
| `npm run test:unit` | Simulation rules (Vitest) |
| `npm run test:e2e` | Playwright on Chromium desktop, mobile and Strict Mode |
| `npm run test:visual` | Visual regression with the local Chromium |
| `npm run test:visual:docker` | Visual regression in the official Playwright image, where the baselines were made |
| `npm run assets:build` | Regenerates `public/assets` from `assets/` |

Before the first E2E run, install the browser with `npx playwright install chromium`
(`--with-deps` on a bare machine). Reports go to `playwright-report/`; traces of failures go to
`test-results/`. To update baselines, run
`npm run test:visual:docker -- --update-snapshots`. To check a published version, run
`E2E_BASE_URL=https://pirate-battle-red.vercel.app npx playwright test --project=deployed`.

## Environment variables

| Variable | Default | Purpose |
| --- | --- | --- |
| `VITE_API_TIMEOUT_MS` | `4000` | Timeout of the ranking and history requests |
| `E2E_BASE_URL` | none | URL tested by the `deployed` Playwright project |

Copy `.env.example` to `.env` to change build variables. `.env.e2e` belongs to the test build.

## Controls

| Action | Keyboard | Touch |
| --- | --- | --- |
| Sail forward | `W` or `↑` | Arrow, left side |
| Turn | `A` `D` or `←` `→` | Curved arrows, left side |
| Front cannon (1 shot) | `Space` | Center button, right side |
| Left / right broadside (3 shots) | `Q` / `E` | Outer buttons, right side |
| Pause | `P` or `Esc` | Pause button |

Moving and firing can be combined, and keys can be held. On touch devices the battle runs in
**landscape**; portrait pauses it. Menus work in both orientations.

## Gameplay configuration

Every balance value is in
[`src/game/config/gameplayConfig.ts`](src/game/config/gameplayConfig.ts): duration, spawn interval
and distribution, health, speeds, damage, range, projectile speed and lifetime, cooldowns and the
Shooter's ranges. Systems read it and hardcode none of it. The arena layout is in `arena.ts`.

| Option | Limits | Default |
| --- | --- | --- |
| Game session time | 60 to 180 s, whole numbers | 120 s |
| Enemy spawn time | 1 to 10 s, steps of 0.5 s | 3 s |

The lower spawn limit keeps the arena playable; the upper one guarantees several enemies in the
shortest match. Each match keeps a frozen snapshot of the configuration.

## Network scenarios

Ranking and history are simulated by MSW in every build, including the published one. Choose a
scenario in **Network scenarios** at the bottom of the main menu, or by URL, for example
`/?scenario=http-5xx`. The choice is kept after a refresh. **Reset Data** restores the initial state:
it removes recorded and pending matches and selects `success`.

| Scenario | Behavior |
| --- | --- |
| `success` | Default fixtures |
| `empty`, `multi-page` | No records; many pages in both tabs |
| `slow`, `variable-latency` | 2.5 s; seeded latency between 0.1 and 1.5 s |
| `out-of-order` | Alternates late and early responses |
| `timeout`, `offline` | Requests never answered; connection failure |
| `http-4xx`, `http-5xx` | 400 and 503 on every request |
| `ranking-failure`, `history-failure` | Only one resource fails |
| `timeout-after-commit` | The first submission is stored, but its reply never arrives |
| `outage-at-match-end` | The first three submissions of a match fail with 503 |

### Reproducing failures

1. **Timeout without duplication:** open `/?scenario=timeout-after-commit` and finish a match. The
   automatic retry recovers the stored record; both tabs show it once.
2. **Outage at the end:** open `/?scenario=outage-at-match-end` and finish a match. After the
   automatic attempts, use **Try Again**.
3. **Pending after a refresh:** open `/?scenario=http-5xx`, finish a match, select `success` in the
   menu and reload. The pending match is sent.
4. **Asset failure:** block `/assets/ships.json` in the browser DevTools, press **Play**, unblock it
   and press **Retry**.

With `timeout`, an error appears after three attempts of `VITE_API_TIMEOUT_MS` each.

## Deployment

`vercel.json` serves the Vite build and falls back to `index.html` for application routes only. API
paths, assets and the workers are excluded, so a missing file is never answered with HTML.
