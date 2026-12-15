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

## Task 05 · Gameplay polish and interaction

- **Baseline verified:** Crop planting and harvesting by tap and swipe, deliveries, bakery placement and relocation, and orchard and pet actions passed five focused Chromium checks before changes.
- **Farming and animals:** The last seed is a local preference. Crop actions use a short tile highlight and existing sound cues. Growing plots display a countdown, and full storage leaves ripe crops ready. Swipe across Feed or Collect buttons in a pen to act on several animals, or collect ready products together. Pens and pets show feed stock and cycle or cooldown status. Animation stays independent of game rules.
- **Production, inventory and orders:** Machines show status on the map and queue timing, ingredient quantities and recipe availability in the sheet. Ready jobs can be collected in sequence. Stock can be searched in either language, filtered and sorted. Bulk transactions show their total and require a second inline confirmation at 100 coins or more. Orders show fulfillment state, missing quantities and shortcuts to their sources. Economy, recipe and order generation rules retain their existing values.
- **Placement and compatibility:** Tap a tile for a preview, then drag its footprint to reposition it. Overlap invalidates the preview. The existing purchase and relocation commands run only on confirmation. IndexedDB schema 1 and the Pages base path remain compatible with earlier builds.
- **Pending:** Physical Android/iOS gameplay, installed-PWA behavior and phone GPU, battery and thermal checks require devices. Publishing the Pages artifact requires approval.
- **Regression:** 24/24 Vitest and 23/23 Chromium Playwright checks passed, including multi-animal touch actions, bulk buying and selling, full-storage recovery, preview dragging, prior-save restore, PWA update and offline production. Inspected Thai and English farm, animal and market screenshots at 568×320, 640×360, 844×390 and 932×430. Both production builds passed. A separate Pages preview test used the scoped service worker at `/FarmingGameHD/`, reloaded an existing crop offline, harvested it and confirmed the remembered seed and inventory.
- **Profile:** In the 844×390 Chromium pan check, peak draw calls per sample were 12 for the starter farm and 32 for the 345-object fixture. Sampled frame callback p95 was 16.7 ms for both. These measurements cover headless Chromium on Cloud.

## Task 06 · Graphics and art overhaul

- The baseline showed repeated tile diamonds, generic crop and orchard shapes, overlapping pen rails, near-identical inventory silhouettes, and a shared sprite ID for the sugar mill and sugar item.
- Reworked the ground, furrows, meadow edges, scenery and connected dirt and clay roads. Repainted 25 crops across three growth stages, added optional breeze frames to four mature crops, and painted eight orchards with separate ripe canopies. Reworked left- and right-facing poses for 11 species and retained the chicken rig and its source PNGs. Nine animal and pet shelters now use separate foreground rails.
- Reworked 26 structures, including all 15 machines, and all 60 decorations. Reviewed 96 goods thumbnails and 25 crop thumbnails. Sugar has a separate inventory icon while the machine retains its existing sprite and both keep their original content IDs. Existing placement, production, saves, crop timing and Task 05 interactions retain their existing rules.
- The manifest records 443 original CC0 PNGs, up from 349. Of the previous PNGs, 304 changed and 45 were retained byte-for-byte, including the chicken poses. The single 2,048 × 2,048 RGBA atlas holds 347 padded frames, up from 254, and still estimates 16 MiB of uncompressed scene texture memory. Only the atlas is requested by the map. The cache omits 215 individual PNGs that are referenced only through the atlas. See [ASSETS.md](ASSETS.md) and the [sprite license](public/assets/LICENSE.txt).
- Before and after captures are in `/workspace/art-task-06/before/` and `/workspace/art-task-06/after/`. The fixture uses identical save states and camera controls. It covers the starter farm, an expanded farm, 568×320, 640×360, 740×360, 844×390, 932×430 and 1024×768, both zoom limits, Thai and English inventory, and the Canvas 2D fallback. Contact sheets next to these captures cover all art categories.
- Physical device GPU and battery performance remain unverified. Dense farms still prefer a subset of labels where the viewport cannot place them without collisions. Farm object art uses one static atlas resolution and softens at maximum magnification. Production publication requires approval.
- **Measured:** The same pan capture on the starter farm and 345-object dense fixture submitted four WebGL draw calls per rendered frame before and after. Headless Chromium frame callback p95 was 16.7 ms for starter and dense baseline, and 16.8 ms starter / 16.7 ms dense after the overhaul. Offline precache changed from 378 entries at 3,188 KiB to 257 entries at 3,577 KiB in the Pages build.
- **Verified:** 24/24 Vitest and 24/24 consolidated Chromium regressions passed. The final terrain filtering and chicken atlas pivot refinements then passed eight targeted browser checks, including path decoration placement, all six screenshot viewports, Canvas 2D and crop swipes. The Pages build at `/FarmingGameHD/` reloaded offline and matched SHA-256 for the atlas and new sugar, crop and house thumbnails. Harvesting the existing offline save still worked.

## Task 07 · Mobile UI and responsive polish

- The compact sheet previously left little room for stock, recipes and order requirements once the header and filters were visible. Settings mixed preferences with save actions, and the HUD rebuilt alongside the farm clock.
- The game now shares sheet headers, item rows, tabs, status labels, meters and sprite thumbnails. The compact HUD groups resources on the left and tools on the right. Opening a side sheet moves the camera controls above the dock and gives the scrollable sheet the full lower edge. The landscape canvas, paint depth, pointer interactions and portrait gate remain in their existing architecture.
- The planting tray shows seed count, duration and selection. The animal and pet sheets differentiate feed, growth and collection states. Production shows queue slots, recipe output, required and owned ingredients, timing and availability. The warehouse uses a responsive grid with category, search and sort controls. The market keeps quantity adjustments and total price review, and expensive animal, land and capacity purchases now have inline confirmation.
- The order board puts rewards and available delivery actions ahead of item requirements. Missions show progress bars and rewards, and tapping the HUD level badge opens current experience and upcoming unlocks. A short level-up notice shows the earned level reward. Construction shows footprint, cost and placement validity beside confirm and cancel. Settings groups graphics, accessibility, audio, language, saves and updates, and shows the imported farm summary before replacement.
- The HUD subscribes to resource values directly, and the map snapshot advances at the next crop, animal, orchard or production transition. Panel countdowns share the existing wall clock. The renderer, texture atlas, save schema, simulation and pricing use the existing systems.
- Matched Chromium screenshots are in `/workspace/ui-task-07/before/` and `/workspace/ui-task-07/after/`. They include all ten requested landscape viewport sizes in Thai and English, plus the desktop sizes in the project test matrix. Additional captures cover seed selection, pets, awards, placement, level-up, progression and portrait.
- Physical Android and iOS touch, safe-area behavior and installed PWA performance still require device testing. Game panels use internal scrolling for long lists on short landscape screens. Production publication requires approval.
- Both production build modes passed. Vitest passed 24/24 and the consolidated Chromium suite passed 26/26, including rotation, viewport bounds, camera gestures, crop and animal swipes, placement, save recovery and PWA update. The final unlock notice also passed the two focused UI browser checks. Safe-area offsets were simulated at 568×320. On the Pages preview under `/FarmingGameHD/`, Chromium reloaded the Thai warehouse offline, loaded the bundled Thai font and atlas, and resumed a saved harvest across an offline reload.
- In the 844×390 headless Chromium pan profile, both the starter farm and 345-object fixture submitted four WebGL draw calls per frame, with p95 frame callback intervals of 16.8 ms. The Pages precache holds 257 entries at approximately 3.6 MiB. Vite reported a chunk size warning for the roughly 517 kB minified entry bundle.

## Task 08 · Animation, game feel and audio

- Planting and harvest swipes trigger bounded dust and crop bursts. Growth-stage transitions and selected foliage have subtle motion. Harvested items travel to the warehouse meter, with rapid actions grouped into a single flight where possible. Plot actions, recipes, queue timers and rewards still run through the existing simulation.
- All eight livestock species use staggered, pen-bound presentation for feeding, walking, resting and production, with ready states shown on the map. The existing chicken gait and peck sprites are preserved. Four pet species have directional eating and resting poses. All 15 production machines have activity keyed to their actual queues. Ready machines show the first collectible product. Visible scenery uses lightweight local motion and the renderer skips offscreen machine effects.
- Transactions, construction, expansion, collection, missions, level-ups and invalid actions have immediate feedback. Deliveries animate the truck, cargo and actual awarded coin and XP totals. Motion is non-blocking, responds to reduced-motion settings and pauses when the game is hidden.
- Added 30 original CC0 sprites (16 pet frames, eight windmill sail frames, five effects and one mill body). The manifest now records 473 PNGs, with every previous source PNG unchanged. The 377-frame atlas stays at 2,048 × 2,048 and approximately 16 MiB decoded. Added two original CC0 WAV loops and synthesized action cues with separate persisted master, music, effects and ambience levels plus mute. See [AUDIO_DESIGN.md](AUDIO_DESIGN.md) and the [audio license](public/audio/LICENSE.txt).
- Matched 844×390 headless Chromium pan profiles sustained four draw calls per rendered frame on both a starter farm and the 345-object fixture. Sampled frame callback intervals were 16.7 ms p95 in both baseline scenes and 16.7–16.8 ms after the changes. The Pages precache increased from 257 entries (about 3.6 MiB) to 260 entries (4,737 KiB), largely from the two offline audio files.
- Captured and reviewed landscape gameplay at 568×320, 640×360, 844×390, 932×430 and 1024×768, including mill, feeding and Canvas 2D pet sequences. Chromium verified gesture-gated loop playback, separate mixer controls, settings persistence, background suspension and resumption, and reduced motion. The Pages preview reloaded offline at `/FarmingGameHD/`, restored and completed a saved feed-mill job under IndexedDB schema 1, verified the atlas and WAV hashes, and decoded both audio loops offline.
- **Final regression:** 26/26 Vitest and 29/29 Chromium tests passed. The compact panel test also passed three consecutive focused runs. The root and Pages production builds passed. Panel transitions use opacity to preserve safe-area bounds and remove the outgoing panel when another opens.
- Physical-device frame rate, power use, touch and mobile audio interruptions still require Android and iOS testing. The Vite chunk-size advisory remains. Production publishing awaits approval.

## Task 09 · Economy and progression balance

- Added `npm run audit:economy` to verify the current tables using the game's pricing, order and progression rules. It reports per-item input costs, batch margins, XP, profit per minute and investment recovery for 25 crops, eight orchards, eight livestock species, 15 machines and 80 recipes. All recipes earn positive direct-sale margins. All 121 goods are obtainable at their listed level with the relevant investments.
- Tomato Pie went from a 23-coin loss to a 27-coin profit per batch. Cake and Strawberry Pie margins also increased. Lower prices bring six slower-payback machines below 650 minutes of theoretical continuous production at unlock. Reduced alpaca shelter and silkworm setup costs. Newly fed silkworms take 25 minutes.
- Kept short starter cycles and early level requirements. The XP total through level 50 fell from 649,250 to 526,010. Scaled collection rewards for longer cycles and raised later achievement XP. Staged warehouse unlocks and reduced late land costs. Direct sale and order premium rules are documented in [ECONOMY.md](ECONOMY.md) and [PROGRESSION.md](PROGRESSION.md).
- Capped new order quantities for longer activities. Verified no supply-to-order arbitrage at market prices, no unavailable or circular ingredient paths, and viable zero-coin, zero-stock recovery. The Market offers recovery when other routes are exhausted and lets players clear existing inventory when storage is full.
- Schema 1 remains usable. Verified banked XP carryover, prior order quotes, an existing warehouse upgrade, uncollected queues and an animal finishing on its original timer. The earlier Task 05–08 player interactions remain covered by regression tests.
- Tested five representative levels (1, 10, 20, 35 and 50). Playwright recovered a zero-coin imported farm through the Market, then touch-planted and harvested. Extended play is still needed to measure actual pacing against the theoretical investment estimates. No production deployment.
- **Final regression:** 20/20 focused domain checks and 7/7 focused browser checks passed. The full suite passed 31/31 Vitest and 30/30 Chromium checks, including offline queues, save recovery and the service-worker update path. The root and GitHub Pages production builds passed.

## Task 10 · Gameplay expansion

- Continued from Task 09 commit `95883c6`. The pre-change baseline passed 31/31 Vitest and 3/3 targeted Chromium checks for farming, offline queues and single-writer saves.
- Added three activities under **Coast & trade**. The fishing cove has three rod tiers, two baits, persisted catches and cooldowns, six fish species and four recipes in the existing machines. Fish are available to inventory, direct sales, NPC orders and progression. The catalogue now has 84 recipes.
- Boat shipments accept partial loading and manual dispatch. Expired full boats settle once even after offline play. Expired partial boats preserve loaded goods at the dock and return them within warehouse capacity. The roadside shop has bounded unit prices, up to four local listings, offline NPC sales, cancellation and claimable proceeds.
- The four existing pets retain feeding and shelter rules and add play, resting poses, affection and claimable gifts. Day-night and optional rain are cosmetic settings. Low quality and reduced motion keep the new effects static.
- Schema 1 retains optional coastal and pet fields. Unit and browser checks exercise saved cooldowns, stock limits, old imports, partial returns, offline sales, receipt claims and repeat actions.
- Added 16 original CC0 PNG sprites through the existing Pillow pipeline and an 8-second CC0 rain loop. The scene atlas and all 473 existing sprite records stay byte-identical. The Pages precache now contains 277 entries at about 5,095 KiB. The Pages subpath `/FarmingGameHD/` served the cove and rain tile offline and scheduled the rain loop after a gesture.
- Reviewed Chromium captures at 568×320, 844×390 and 932×430 for fishing, a loaded boat, roadside sales, pets and the Thai menu with rain. Physical-device touch and audio interruption behavior remain unverified. The Vite chunk-size advisory remains. No production deployment.
- **Final regression:** 36/36 Vitest and 32/32 consolidated Chromium checks passed. Both the standard and Pages production builds and the economy audit passed. In the 844×390 headless Chromium profile, the starter and 345-object farms rendered at four WebGL draws per frame with 16.8 ms p95 sampled frame intervals.
