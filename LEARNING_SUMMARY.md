# Farm Village v0.3 learning and readiness assessment

Reviewed all 25 files in the design pack, including the 21 sections of `FARM_VILLAGE_SKILLS.md` and the upstream index in `SKILL_SOURCES.md`. The pack contains enough technical guidance for this assessment. No upstream fetch was needed. The GDD supplies the canonical starting state and initial tables, `WORKFLOW.md` sets phase order, and the extension documents supply later content and system rules. The one-day P0 goal is a planning target.

## Architecture

Farm Village is a static, single-player PWA for landscape play, with Thai and English UI. React owns the HUD and menus. One imperative Three.js renderer owns the map canvas. Strict TypeScript domain commands own the rules, with Zustand distributing state to the UI and renderer through narrow subscriptions. Store static content separately from mutable save data using stable IDs. Validate content references, unlock chains, recipe inputs and local asset mappings before shipping. Run the simulation without React, WebGL or browser storage so tests can inject a clock and seeded RNG.

The core loop is plant → harvest → feed or craft → sell or deliver → earn XP → unlock and expand. Inventory is counted in units. Validate every command before changing stock, currency, occupancy, XP or rewards. Store absolute timestamps for crops, animals, machine jobs and order refills. Jobs reserve ingredients at enqueue, run in sequence, and occupy slots until collected. A full warehouse leaves ready output available. Saving and reloading preserves scheduled jobs and generated orders. Time away completes existing work without starting new cycles.

Start with the unlocked center of a 50×50 logical grid divided into 10×10 zones. Project each tile to screen coordinates `((x-y)*W/2, (x+y)*H/2)` with a 2:1 diamond, then invert the screen Y axis for Three.js. Use a front-facing orthographic camera, textured sprites or unlit planes, and a stable painter sort based on footprint contact points. Keep terrain, objects and markers in separate layers. Invert the camera and grid transforms for pointer picking. Keep placement and occupancy in the simulation.

Persist versioned durable state to IndexedDB with a transactional primary snapshot and last-known-good backup. Serialize saves, validate imports before confirmation, and retain existing data on migration failure. Prevent competing tabs from overwriting saves. Clamp elapsed time against the last observed timestamp. Use a versioned service worker to cache the app shell and all runtime assets, then show offline readiness after caching succeeds. Save before applying an update and retain IndexedDB across cache changes.

## Skills reviewed

| Skill | Practical application |
| --- | --- |
| S01 Architecture and TypeScript | Isolate atomic domain commands and versioned data from UI, rendering and storage. |
| S02 Game design and progression | Teach the farming loop through reachable unlocks, guided actions and a recovery path for stranded players. |
| S03 Farm simulation and production | Derive readiness from timestamps, preserve unclaimed output and prevent duplicate harvests or queue collections. |
| S04 Economy and balancing | Audit opportunity cost and profit per machine minute. Verify order rewards, seed recovery and early-to-late progression with a deterministic clock. |
| S05 Isometric grid and placement | Use integer footprints, inverse projection and one occupancy map. Validate both placement previews and committed moves. |
| S06 Three.js sprites | Use unlit flat art, explicit layer order, shared textures, render invalidation and resource disposal. |
| S07 Mobile input and camera | Use Pointer Events and capture. Track drag and pinch thresholds, cancel accidental taps, and visit each tile once in explicit sweep modes. |
| S08 Technical art | Compare a small representative scene for angle, scale, shadows, color and silhouette. Check license provenance before importing. |
| S09 Sprite processing | Trim and normalize PNG/WebP while retaining pivots, dimensions and footprint metadata. Add padded atlases only when useful. |
| S10 Game UI and UX | Keep the map primary, use a compact HUD and one contextual sheet at a time, and show costs, timers and disabled reasons. |
| S11 Typography and accessibility | Use local Mali and Noto Sans Thai, test Thai diacritics and long strings, and provide visible focus, accessible names and readable contrast. |
| S12 Landscape layout | Use dynamic viewport sizing, safe-area insets and scrollable panels. Block gameplay in portrait and preserve camera and selection across rotation. |
| S13 Feedback and motion | Make action feedback short and independent of game state. Respect reduced motion and cap simultaneous effects. |
| S14 Audio | Use local licensed cues, unlock playback on interaction, save sound preferences and pause audio when hidden. |
| S15 WebGL performance | Render on demand, cap DPR, stop while hidden and measure draw calls and frame times before batching or adding atlases. |
| S16 React and bundle performance | Use narrow selectors, isolate countdown rendering and keep camera gestures out of the React render loop. Inspect the build for excess assets and duplicated libraries. |
| S17 Persistence and offline simulation | Serialize versioned writes, test backup and migration paths, guard against stale tabs and derive readiness in constant time per entity. |
| S18 PWA lifecycle | Verify full precache, offline launch and a save-safe update using a production build. Treat orientation lock as browser-dependent. |
| S19 Automated QA | Use Vitest for domain invariants and Playwright for the actual gameplay, resize, reload and offline flow. |
| S20 Visual and device QA | Inspect rendered screenshots in both languages across the documented viewport matrix. Measure frame time, memory and long-session behavior on real devices. |
| S21 Build and release | Use the lockfile and verify `dist` through a production preview. Record evidence and keep production deployment subject to approval. |

## Development phases and exit checks

| Phase | Techniques and exit evidence |
| --- | --- |
| P0 · 1. Setup, schema and assets | Scaffold strict TypeScript and a locked dependency set. Encode only the enabled P0 data initially. Validate IDs, recipes and unlocks. Verify licenses and anchors for a small representative asset set. |
| P0 · 2. Renderer and touch | Build the orthographic sprite scene and camera, pointer picking, pan, pivoted pinch, resize and portrait gate. Test picking at zoom extremes, mixed footprints, rotation and pinch release. |
| P0 · 3. Core simulation | Deliver the crop, feed, chicken and bakery loop with injected time. Test rapid taps, inventory saturation, queue timing while away, and atomic failures. |
| P0 · 4. Orders and management | Add saved order slots, cooldowns, market, building placement and moves, and XP progression. Exercise the first order, unaffordable purchases, invalid placements and orders after reload. |
| P0 · 5. UI, save and PWA | Finish bilingual HUD and sheets, touch feedback and settings. Test restore, corrupt import, backup, tab contention, an offline reload and an update that keeps the save. |
| P0 · 6. Regression, build and preview | Run full domain and browser regression and a production build. Inspect bilingual screenshots across 568×320 through 1280×800 and the desktop layout. Track mobile GPU performance and installed PWA behavior separately from emulation. |
| P1 · Initial catalogue | Enable all initial GDD tables, 20 levels, expansion, tutorial and UI polish after the P0 play and save gates pass. Validate unlock reachability and exercise saves created in P0. |
| P2 · Full catalogue | Complete and validate the expanded data, recipes, systems and asset mappings. Test representative early, middle and late progression, all 24 expansion purchases and compatibility with earlier saves. |
| P3 · Optional polish | Revisit art, feedback and measured bottlenecks after the content gates. Keep the offline scope. |

Record completed work, remaining work, actual test results and blockers in `PROJECT_STATUS.md` at each future phase checkpoint.

## Conflicts, gaps and risks

| Finding | Impact and resolution needed |
| --- | --- |
| P0 names three crops without listing them. The GDD starts with wheat and corn and first unlocks carrot at L2. Some GDD missions belong to later phases. | Wheat, corn and carrot are the natural starter subset. Define which missions appear in P0 so disabled content stays out of the UI and order pool. |
| The GDD describes growth as 0–33%, 33–99% and ready at 100%. The graphics contract asks for 3–5 crop stages. | Separate visible stage thresholds from the ready check. Specify exact boundaries and confirm how many frames the licensed source supports. |
| The documented footprint sort and stable tie-breaker may still produce incorrect occlusion for overlapping multi-tile silhouettes. | Test diagonally adjacent large buildings against smaller objects at multiple zooms. Use additional ordering constraints only if the representative scene exposes incorrect occlusion. |
| Order eligibility is specified, but combined capacity budgeting, repeat avoidance and first-order difficulty are open. The recovery grant checks for pending output and other viable paths without defining all cases. | Define those predicates before implementing generation and recovery. Test insufficient capacity, locked ingredients, inaccessible production chains and low-coin states. |
| The pack calls for validated imports, backup and single-writer behavior without choosing save payload fields, tab arbitration or behavior when primary and backup are both corrupt. | Set these contracts before the first durable save ships. Test storage failures and interrupted writes on the supported browsers. A save format change between phases requires compatibility coverage. |
| P2 supplies 51 product names without full recipes. Pets, quests, achievements, decoration variants and NPCs also need concrete data such as feed, thresholds, rewards, unlocks and asset mappings. | P2 content completion is blocked on data design and balance validation. P0 and P1 can proceed with their documented gates. |
| Asset source listings are candidates and the pack contains no verified asset inventory. Earlier setup requests to the Kenney source pages were denied by the environment proxy. | Verify access, license notices, artwork geometry and Thai font coverage once implementation is authorized. Document temporary labeled art where needed. Polished release depends on verified art or approved substitutes. |
| `AGENTS.md` requires licensed local assets, while `ASSET_PIPELINE.md` allows temporary labeled geometry for missing art. | Treat placeholders as a development allowance. Record their scope, and obtain approval for substitutes before polished release. |
| Performance targets and orientation behavior are unmeasured. Palette colors and 44 CSS px targets also need checks on short landscape layouts. | Profile representative farms and test installed PWA behavior on Android and iOS. Desktop/headless emulation can cover UI bounds and offline flows, with real GPU and thermal results still pending. |

## Readiness

Ready to begin P0 foundation work when authorized. The design defines the gameplay loop, rendering model, phase order and test gates. The P0 decisions above can be resolved while validating the first content set and save contract. P1 depends on a playable P0 with verified save and reload. P2 depends on complete, validated content and asset mappings. Release readiness requires build, offline, visual and device evidence. This assessment involved no game code changes, asset downloads or test runs.
