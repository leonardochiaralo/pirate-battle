# Architecture

## Layers

| Folder | Responsibility | Must not know about |
| --- | --- | --- |
| `src/game/config` | Typed balance, options limits, arena layout | Everything else |
| `src/game/sim` | Rules: movement, combat, collisions, AI, spawns, match end | Pixi, React, DOM, real time |
| `src/game/render` | Pixi views that read the world | Rules, React |
| `src/game/input` | Keyboard and touch merged into one `PlayerInput` | Rules, Pixi |
| `src/game/session` | One match: wires the above with the browser lifecycle | React |
| `src/api`, `src/mocks` | Contracts, Axios, TanStack Query, outbox; MSW | The running match |
| `src/features`, `src/ui` | React screens | Entities and frames |

ESLint enforces the simulation boundary: no Pixi, React or browser globals, and no `Math.random`
or `Date.now`.

## Simulation cycle

`FixedClock` turns frame times into whole 60 Hz ticks, and `stepWorld` advances exactly one tick.
Time, cooldowns and spawns are counted in ticks, so nothing depends on the frame rate. Views
interpolate between the last two poses. A frame longer than 250 ms is clamped: a stalled device
slows the match instead of jumping.

Order of a tick: previous poses and cooldowns, player and enemy movement, ship separation and Chaser
contact detection, confinement to open water, player weapons, projectiles, Chaser impacts, removals,
match end, spawns. Consequences:

- A Chaser shot down in the tick it touches the player deals no damage.
- Destruction wins when the player dies in the tick in which time runs out.
- A finished world ignores further steps.

`applyDamage` is the only way to lose health, so a ship is destroyed, and scored, once. The seed,
the configuration and the inputs fully determine a match.

## Collisions

- **Ships** are capsules. Against islands, five overlapping circles along the axis are pushed out in
  up to four iterations. A ship that is still pinched returns to its previous pose.
- **Islands and rocks** are rounded boxes, slightly smaller than their art.
- **Projectiles** advance in steps of at most 4 units, checking bounds, obstacles and targets from
  their starting point, so speed never makes them skip a target.
- **Arena:** the capsule extents are clamped. The world is always 1792 x 1024 and fully visible.

## Enemies

Both types sail straight when the way is open. Otherwise they follow a distance field over a 32 unit
grid with inflated obstacles, refreshed four times per second, and they avoid each other. A Shooter
fires only within range, aligned and with a clear line; inside its preferred range it slows down.

Spawns draw from a seeded shuffle bag, so both types always appear. A point must be clear of
obstacles and ships, reachable, and at least 430 units from the player. With no valid point, the
spawn waits for the next tick.

## React and PixiJS

`useGameSession` creates a `GameSession` inside an effect, and disposal is idempotent. When React
unmounts during texture loading or `app.init()`, the pending session is destroyed instead of started;
this covers Strict Mode and fast navigation. Pixi is used imperatively, so React never renders
entities.

The HUD reads `HudStore` with `useSyncExternalStore`. It notifies only when health, score, phase or
the displayed second changes, so React does not render on every frame. Screen reader announcements
are limited to milestones.

Pausing (button, key, blur, hidden tab or portrait) stops the clock, clears the inputs and resets the
accumulator on resume. Held keys must be pressed again.

## Resources

- Textures load once and are shared for the lifetime of the app. A failed load clears Pixi's promise
  cache, so **Retry** really requests again.
- Ships, projectiles and effects are pooled. `GameRenderer.destroy` destroys the display objects, the
  generated texture, the observer, the canvas and the WebGL context, keeping the shared atlases.
- `GameSession.dispose` cancels the frame loop and removes every listener. There are no timers.
- The game and Pixi are in a separate chunk, downloaded when a match starts.
- `npm run assets:build` packs only the used tiles with extruded edges (no seams), converts images to
  WebP and downmixes the ambience loop. Resolution is capped at 2x.

## Routes and local persistence

`/play` needs an in-memory intent created by **Play** or **Play Again**, so reloading it abandons the
match. `/result` reopens the last completed match. All keys are under `pirate-battle:v1:` in
localStorage and validated by Zod; corrupted values fall back to defaults.

| Key | Content |
| --- | --- |
| `options`, `profile`, `muted` | Preferences and local identity |
| `last-result` | Last completed match |
| `outbox:<id>`, `confirmed:<id>` | Pending submissions; last confirmation |
| `server:match:<id>`, `server:attempts:<id>`, `server-epoch`, `scenario` | Mock server |

One key per record keeps tabs from overwriting each other.

## Ranking and history

| Operation | Contract |
| --- | --- |
| `GET /api/rankings?configKey&sessionSeconds&spawnSeconds&page&pageSize` | `RankingPage` |
| `GET /api/players/:playerId/matches?page&pageSize` | `HistoryPage` |
| `PUT /api/matches/:matchId` | `201` created, `200` existing, `409` different payload |

Schemas are in `src/api/contracts.ts` and validate every response. `configKey` contains the two
options and a hash of the whole balance: only matches with equal rules are compared. Order: score
(desc), duration (desc), date (asc), match id. The ranking lists matches, not best scores per player.

**Cache.** Tabs unmount when hidden and refetch on mount (`refetchOnMount: 'always'`), showing cached
data meanwhile. Reads and writes retry twice with exponential backoff on network errors, timeouts,
408, 429 and 5xx. Other 4xx are not retried.

**Late responses.** Reads receive an `AbortSignal`; a confirmed write cancels in-flight reads before
invalidating both tabs; and each page carries a growing `revision`, so one older than the newest seen
is rejected and requested again.

**Recovery.** In the tick that ends a match, the result and an outbox entry are stored before any
request. `matchId`, created with the match, is the idempotency key. Concurrent submissions of one
match share a promise. Pending entries are sent on load, when entering the menu, on `online`, and by
button. Rejected entries wait for a manual retry. A new match can start at any time.

**MSW.** The app renders without waiting for the worker; only API calls wait. If it cannot start, the
tabs show errors and the game works. `mockApiWorker.js` wraps the generated worker so that only
`/api` is intercepted. Profiling showed that passing every asset through MSW retained messages and
ports in the page.

## Testing

The `e2e` build exposes `window.__PB_TEST__` (snapshot, freeze, step); other builds drop it. Tests
choose a match's initial conditions and advance its clock, but act through real keys and touches and
never edit a running match.

## Balance

The front cannon is accurate and long ranged; the broadside is stronger, shorter and slower. A Chaser
takes two hits and a Shooter three. Enemies are slower than the player, so escaping is possible.
With simple bots over five seeds at the default interval, an idle ship lasted about 19 s, circling
while firing 38 to 92 s, and a perfect aim survived 180 s with 58 points.

## Limitations

- Sound uses a subset of the provided effects. A match needs WebGL.
- Health bars grow on small screens, but ships stay small on phones because the arena is always
  entirely visible.
- With storage blocked, results and pending submissions last until the page closes.
- Profiling used Chromium under WSL2 on an integrated GPU; see `reports/README.md`.
- Automated touch tests use Chromium emulation. A physical phone was only checked manually.
- The balance was tuned with bots.
