# Farm Village skill status

The six repository skills below are versioned with the project. [SKILLS.md](SKILLS.md) routes them by phase, and [AGENTS.md](AGENTS.md) provides a direct-read fallback for sessions where automatic discovery is unavailable. A future Codex Cloud checkout needs a revision containing these files. The skills are task-scoped instructions and references. They require no runtime dependency installation for discovery or reading.

## Installed skills

| Skill and installation path | Source | Responsibility |
| --- | --- | --- |
| [farm-simulation](.agents/skills/farm-simulation/SKILL.md) | Project GDD, economy, progression, and handbook S01–S04 | Domain commands, catalogue, unlocks, timed production, orders and balance |
| [farm-isometric-renderer](.agents/skills/farm-isometric-renderer/SKILL.md) | Project technical stack and handbook S05–S07, S12, S15. The Three.js official references remain linked from `SKILL_SOURCES.md`. | Sprite-only Three.js, camera, picking, placement preview, touch and GPU profiling |
| [farm-sprite-art](.agents/skills/farm-sprite-art/SKILL.md) | Project art and asset specs plus OpenAI Game Studio Sprite Pipeline, MIT | Asset provenance, art compatibility, sprite normalization and preview. Includes the upstream contact-sheet helper with its original contents. |
| [farm-landscape-ui](.agents/skills/farm-landscape-ui/SKILL.md) | Project UI, mobile and typography specs plus selected Vercel React Best Practices examples, MIT | Game HUD and screens, Thai and English text, accessibility, landscape design and React performance |
| [farm-offline-save](.agents/skills/farm-offline-save/SKILL.md) | Project save and PWA contracts and handbook S17–S18 | IndexedDB, backup, migration, tab conflicts, timestamp restore, service workers and offline behavior |
| [farm-playtest](.agents/skills/farm-playtest/SKILL.md) | Project test plan and OpenAI Game Studio Game Playtest and checklist, MIT | Unit and browser results, visual and device QA, regression and production-build evidence |

## Upstream review

| Candidate | Verification and disposition |
| --- | --- |
| OpenAI Game Studio Sprite Pipeline and Game Playtest | Verified the upstream revision and MIT declaration in the plugin manifest. Retained the sprite contact-sheet helper and adapted the preview and playtest instructions. The original checklist's compatible browser checks are incorporated into `farm-playtest`. Excluded image generation as a default workflow, pixel-art assumptions, and 3D, combat and physics checks. [Pinned Sprite Pipeline](https://github.com/openai/plugins/tree/89a096c0a8e28ea159dac28ce1d2313b2045a5fa/plugins/game-studio/skills/sprite-pipeline) · [Pinned Game Playtest](https://github.com/openai/plugins/tree/89a096c0a8e28ea159dac28ce1d2313b2045a5fa/plugins/game-studio/skills/game-playtest) · [Pinned checklist](https://github.com/openai/plugins/blob/89a096c0a8e28ea159dac28ce1d2313b2045a5fa/plugins/game-studio/references/playtest-checklist.md) |
| OpenAI Web Game Foundations, vanilla Three WebGL and Game UI Frontend | Reviewed at the same MIT plugin revision. State ownership, renderer lifecycle and game HUD guidance fit. Engine selection and recommendations for Phaser, React Three Fiber, glTF and Rapier do not fit. Project skills cover the applicable responsibilities, including the parts that general 3D guidance leaves open. [Pinned Game Studio skills](https://github.com/openai/plugins/tree/89a096c0a8e28ea159dac28ce1d2313b2045a5fa/plugins/game-studio/skills) |
| Vercel React Best Practices | Verified MIT in the skill frontmatter and upstream README. Preserved three unchanged support files covering derived state, transient refs and conditional loading. Scoped their use to Vite client-side React and offline precache. The rest of the bundle includes Next.js and server-side workflows outside the project. [Pinned source](https://github.com/vercel-labs/agent-skills/tree/18e8440f8e9eebe072fe1617bf19af957e942a97/skills/react-best-practices) |
| Anthropic Frontend Design | Reviewed the pinned skill and its Apache 2.0 license file. Typography and hierarchy are relevant. The site-oriented workflow overlaps the project UI skill and lacks Thai text, orientation gating and touch gameplay guidance. Left it as a reference. [Pinned source and license](https://github.com/anthropics/skills/tree/c82f95bc9d46711013adb11f692bcd915f559ce0/skills/frontend-design) |

The remaining catalogue entries in [SKILL_SOURCES.md](SKILL_SOURCES.md) are optional reference material. No separate mobile, UI audit, art toolchain, performance suite, or deployment skill is required by the phase routing. [Third-party notices](.agents/THIRD_PARTY_LICENSES.md) cover the material included in the repository.

## Missing skills and blockers

- No essential skill is missing. The project-specific guides cover the gaps in 2.5D projection, Thai landscape UI, economic simulation and offline persistence.
- The optional contact-sheet helper needs Python and Pillow when used during authorized art work. The helper is independent of skill discovery and gameplay.
- Device-level GPU, Safari and installed-PWA behavior remain future verification work. The docs claim no device test results.
