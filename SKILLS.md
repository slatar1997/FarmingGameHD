# Farm Village skill routing

Load the repository skills from `.agents/skills/` that match the current task. The table maps `WORKFLOW.md` phases to skill names and handbook sections. Read the handbook once before implementation and revisit sections when a skill or task requires detail. Use `SKILL_SOURCES.md` for upstream references when the project docs leave a gap.

| Workflow phase | Repository skills | Handbook coverage |
| --- | --- | --- |
| P0 · 1. Setup, schema and assets | `farm-simulation`, `farm-sprite-art` | S01, S02, S08, S09 |
| P0 · 2. Renderer and touch | `farm-isometric-renderer`, `farm-landscape-ui` for the rotation gate and layout | S05–S07, S12, S15 |
| P0 · 3. Core simulation | `farm-simulation`, `farm-offline-save` for timestamp behavior, `farm-playtest` for focused checks | S02–S04, S17, S19 |
| P0 · 4. Orders and management | `farm-simulation`, `farm-isometric-renderer` for placement, `farm-landscape-ui`, `farm-playtest` | S04, S05, S10, S19 |
| P0 · 5. UI, save and PWA | `farm-landscape-ui`, `farm-offline-save`, `farm-playtest` | S10–S14, S16–S19 |
| P0 · 6. Regression, build and preview | `farm-playtest`, `farm-isometric-renderer` for profiling, `farm-offline-save` for offline checks | S15, S18–S21 |
| P1 · Initial catalogue | `farm-simulation`, `farm-sprite-art`, `farm-isometric-renderer` for expansion placement, `farm-landscape-ui` for tutorial and polish, `farm-playtest` | Data, placement, tutorial and regression |
| P2 · Full catalogue | `farm-simulation`, `farm-sprite-art`, `farm-offline-save` for compatibility, `farm-playtest` | Expanded data, assets and targeted regression |
| P3 · Optional polish | Load the skill for the measured issue | Relevant QA, renderer, art or UI sections |

Use the primary skill for the subsystem being changed and load a second skill only for its own responsibilities. `farm-isometric-renderer` owns pointer and canvas behavior. `farm-landscape-ui` owns DOM layout, accessibility and React performance. `farm-simulation` owns rules and timed actions, and `farm-offline-save` owns persistence and cache behavior. Use `farm-playtest` for verification without duplicating the implementation guidance.

See [SKILL_STATUS.md](SKILL_STATUS.md) for paths, provenance, license checks and exclusions.
