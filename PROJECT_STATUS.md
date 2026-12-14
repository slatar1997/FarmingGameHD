# Farm Village implementation status

## P0 checkpoints

| Phase | State | Evidence |
| --- | --- | --- |
| 1. Setup, catalogue and sprites | Complete | Locked React/Vite/Three.js toolchain. 3 crops, 1 species, 2 machines, 2 recipes and 30 original CC0 PNG sprites. Catalogue and asset-integrity tests 2/2, production build passed. |
| 2. Renderer and touch | Complete | Three.js map renders 2,500 logical tiles. Grid tests 2/2, landscape render/pick/drag/rotate browser smoke 1/1, production build passed. Inspected 844×390 Chromium screenshot. |
| 3. Core simulation | Complete | Timestamped crops, chickens, feed mill and bakery commands. Unit tests 3/3 cover atomic failures, full storage, duplicate actions and sequential offline queue collection. Build passed. |
| 4. Management | In progress | Orders, market, positioning, progression and playable screens. |
| 5–6. Persistence and regression | Pending | Saves, PWA and complete browser verification. |
| P1 / P2 | Pending after verified playable P0 | Initial tables and full catalogue. |

Kenney's candidate source returned proxy HTTP 403. The initial sprites were authored for this project and are recorded in the local asset manifest. Touch pinch and device profiling remain final regression checks. Device profiling and production deployment have not run.
