# Reports

## Tests

`playwright/index.html` is the HTML report of the last full run. Traces are kept for failures only.

## Profiling

| | Default battle | Stress |
| --- | --- | --- |
| Configuration | 180 s, spawn every 3 s | 180 s, spawn every 1 s |
| Played | 03:00, time up, 58 points | 00:18, ship destroyed, 7 points |
| Average FPS | 59.8 | 59.1 |
| 95th percentile frame time | 16.8 ms | 16.8 ms |
| Longest frame | 316.6 ms | 166.7 ms |
| Entities (average / peak) | 7.5 / 17 | 12.9 / 28 |

Entities are ships, projectiles and effects on screen. The environment is an Intel Core i5-1335U with
Iris Xe graphics (D3D12), 8 GB available to WSL2, headless Chromium 149 and 1280 x 800 at 1x. Raw
data: `profiling/*.json`.

Heap after forced garbage collection, per cycle of play (12 s) and exit:

| Cycle | 0 | 1 | 2 | 3 | 4 | 5 |
| --- | --- | --- | --- | --- | --- | --- |
| MB | 8.03 | 8.42 | 8.72 | 8.85 | 9.06 | 9.12 |

DOM nodes (212) and listeners (216) are constant. The growth was investigated with 25 cycles and a
heap snapshot comparison. It slows down (9.35 MB at cycle 10, 9.70 MB at cycle 25), and most of it is
code compiled by V8; no game or Pixi object accumulates. The comparison revealed that MSW retained
messages and ports for every asset request, which was fixed by limiting the worker to `/api`.

Limitations: the 60 Hz frame rate limits the measurement, the longest frames were not isolated, the
bot stays in place while it aims, and the snapshots it reads add some work to the page.

To reproduce, run `npm run build:e2e`, `npm run preview:e2e` and, in another terminal,
`node scripts/profile.mjs`. Under WSL2, set `GALLIUM_DRIVER=d3d12 LD_LIBRARY_PATH=/usr/lib/wsl/lib` to
use the GPU. `PROFILE_SPAWN=1` and `PROFILE_NAME=...` select the stress run. In any build, opening
`/?profile=1` shows the frame report on the result screen.
