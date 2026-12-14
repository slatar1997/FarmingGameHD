# Farm Village implementation status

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
| Final verification | In progress | Run full post-P2 regression, save recovery/update checks, visual review and dense-scene measurements. |

Kenney's candidate source returned proxy HTTP 403. The initial sprites were authored for this project and are recorded in the local asset manifest. Touch pinch and device profiling remain final regression checks. Device profiling and production deployment have not run.
