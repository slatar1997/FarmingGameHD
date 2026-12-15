# Farm Village v0.3 implementation status

## P0 checkpoints

| Phase | State | Evidence |
| --- | --- | --- |
| 1. Setup, catalogue and sprites | Complete | Locked React/Vite/Three.js toolchain. 3 crops, 1 species, 2 machines, 2 recipes and 30 original CC0 PNG sprites. Catalogue and asset-integrity tests 2/2, production build passed. |
| 2. Renderer and touch | Complete | Three.js map renders 2,500 logical tiles. Grid tests 2/2, landscape render/pick/drag/rotate browser smoke 1/1, production build passed. Inspected 844×390 Chromium screenshot. |
| 3. Core simulation | Complete | Timestamped crops, chickens, feed mill and bakery commands. Unit tests 3/3 cover atomic failures, full storage, duplicate actions and sequential offline queue collection. Build passed. |
| 4. Management | Complete | Market, inventory, deterministic orders, placements and production panels. Economic and placement tests 3/3, browser smoke 2/2 and build passed. Inspected the landscape mission panel after a delivery. |
| 5. Persistence and PWA | Complete | Versioned IndexedDB, transactional backup, confirmed import, export, write guard, local settings, audio cues and precached landscape PWA. Save validation 2/2 and production-browser offline queue and second-tab checks 2/2. |
| 6. Regression | Complete | 12/12 unit tests, 6/6 production-preview Chromium tests, 12 viewports in both locales, portrait and pinch gating, and offline queue restoration. Inspected English and Thai screenshots. Precache 57 files, 1,119 KiB. |
| P1. Initial catalogue | Complete | 10 crops, 4 productive species, 6 machines, 25 recipes, 20 decorations and 20 levels. Eight expansion steps and a replayable tutorial. Targeted tests 6/6, browser checks 3/3 and build passed. |
| P2. Full catalogue | Complete | 25 crops, 8 orchards, 8 productive species, 4 pet types, 15 machines, 80 recipes including 8 feed recipes, 60 decorations, 20 customers, 50 achievements and 50 levels. Includes daily quests, statistics and all 24 land purchases. P2 targeted tests 9/9, browser checks 2/2 and production build passed. |
| Final verification | Complete in Cloud Chromium | 20/20 Vitest and 14/14 Playwright checks. Production build passed. Android/iOS hardware and production approval are pending. |

## Final evidence

- `npm ci` succeeded from the lockfile. `npm test` passed 20 tests over eight files. `npm run build` compiled TypeScript and built the production bundle. The service worker precached 337 entries totaling 2,898.53 KiB.
- `npm run test:e2e` passed 14 tests in Debian Chromium 156. The checks covered planting, harvest, chicken feeding, eggs, deliveries, bakery construction and relocation, orchard harvest, pets, touch pinch, portrait gating, reload, invalid imports, tab contention, interrupted writes, backup recovery and a service worker update that retained the save.
- Captured 168 key-panel screenshots across 12 landscape viewports in Thai and English, plus market, dense farm and orchard examples. Inspected representative screens including the 568×320 Thai production and order panels.
- The 844×390 dense fixture uses 2,500 tiles and 345 placed objects. In headless Chromium, the initial peak was 1,408 WebGL draw calls per sampler interval. The final texture-atlas build measured a peak of 40 with the same fixture. Final sampled callback intervals were p50 16.7 ms and p95 16.73 ms. The 2048×2048 RGBA atlas is approximately 16 MiB before driver overhead.
- Verified all 25 canonical recipe records against the GDD. Specified and checked the 51 new non-feed recipes at a minimum 20% ingredient margin. Verified representative production routes at levels 1, 10, 20, 35 and 50. The original tomato pie price is 90 coins against 113 coins of ingredients. Its single-item delivery reward is 122 coins. The GDD price is preserved.
- The Kenney candidate URL returned proxy HTTP 403. The shipped set uses 308 original CC0 sprites and bundled Mali and Noto Sans Thai with their OFL notices. The scene atlas contains 213 frames. The P2 coffee recipe uses milk and sugar as sweet milk coffee, following the catalogue’s cocoa substitution rule.

## Pending verification and release

- Native Android and iOS Safari or installed-PWA checks, actual phone GPU frame times, memory pressure, battery and thermal behavior require physical devices. The Chromium profile above used headless rendering.
- The production build is serving on port 3000 inside Codex Cloud. The app page and worker returned HTTP 200. This environment exposes SSH and has no authenticated HTTP preview configured.
- The Cloud preview was the test environment before the GitHub Pages release below.

## Temporary Cloud preview

The preview on port 3000 has a Canvas 2D renderer for browsers where WebGL cannot start. It shares the sprite atlas, camera, pointer controls and simulation with the primary Three.js renderer. Verified rendering in Cloud Desktop Chromium and passed 3 targeted browser checks, including planting and harvesting with WebGL disabled.

## GitHub Pages

Run `npm run build:pages` for the static build at `/FarmingGameHD/`. Serve it with `npm run preview:pages` for local verification. The Pages artifact is `dist-pages/` and publishes from the root of `gh-pages`. Verified Chromium gameplay, asset URLs, the service worker scope and offline reload at the Pages subpath.

GitHub Pages published source commit `3684cfa` from artifact commit `fbcddd3` on `gh-pages`. GitHub reported a successful deployment and HTTPS enforcement. The Cloud network proxy denied a direct request to the public host. Browser gameplay and offline reload were verified against the same build at the Pages subpath before upload. [Farm Village](https://slatar1997.github.io/FarmingGameHD/) · [GitHub deployment](https://github.com/slatar1997/FarmingGameHD/actions/runs/49496456555)

## Farm readability update

Redesigned the 26 building sprites around their functions and revised the default layout for new farms. Saved building positions, occupancy rules and production state retain their existing data. Added localized, clickable map signs with collision avoidance and bounded animal motion inside pens. Movement respects reduced motion and stays outside the save and simulation state. Verified the updated map in landscape, including Thai and English signage, pen animations, and WebGL and Canvas 2D gameplay.

## Chicken animation update

Added wider pen-bound walking routes with staggered timing, directional sprites, alternating footsteps and stationary pecking poses. The visual changes are independent of animal production and save data. Verified five targeted unit checks, seven Chromium checks, and a 32-frame capture from the starter pen.

## Chicken gait refinement

Tied stepping to distance, separated the starter hens' lanes and added planted turns and a gradual single peck with new atlas poses. Settings suspends the background animation at its current pose while checking and applying updates. Verified 24 unit tests, both build targets, focused Chromium gameplay and an update that preserved the saved farm. Reviewed a 56-frame capture of the pen.

## Mobile harvest and simpler navigation

Ripe crops and orchard fruit can be tapped or swept directly on the map. A swipe beginning on a ripe tile samples the entire path, while an empty-space drag pans and a pinch zooms. Planting retains its seed picker and optional sweep mode. The dock now contains Plant, Orders and Menu, and the top storage meter opens the warehouse. Market, Build and Missions open from Menu. Plot details use a smaller sheet. Verified 24 unit tests, both production builds and nine focused Chromium checks, including touch swipes, pinch cancellation, bilingual layout and save recovery.

## Swipe planting

The planting tray lists available seeds and stock. Select a seed once, then tap or swipe across empty beds to plant directly on the farm. A swipe skips occupied beds and stops planting when stock runs out. Drags that start away from an empty bed pan the map, and pinch zoom remains available. Verified both builds and four focused Chromium checks covering swipe planting and harvesting, landscape layout, and the Thai tray at 568 × 320.
