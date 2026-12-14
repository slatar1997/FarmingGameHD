---
name: farm-playtest
description: Verify Farm Village domain logic, actual browser gameplay, bilingual visual layout, touch gestures, offline behavior, or release build readiness.
---

# Farm Village playtest

Use [TEST_PLAN.md](../../../TEST_PLAN.md), [MOBILE_LANDSCAPE.md](../../../MOBILE_LANDSCAPE.md) and [WORKFLOW.md](../../../WORKFLOW.md) for acceptance gates. Browser playtest and reporting practices are adapted from OpenAI Game Studio. See [third-party notices](../../THIRD_PARTY_LICENSES.md).

1. Use focused Vitest coverage for domain invariants and deterministic clock or RNG fixtures. Include atomic rejection, rapid taps, queue sequencing, full storage, order feasibility, seed recovery, placement boundaries and save compatibility when relevant.
2. Use Playwright through normal player controls. Check boot into a playable state, then plant, harvest, feed, collect, produce, deliver, place or move, and reload. Check pointer cancellation, portrait gating and resize without losing progress. Use [farm-offline-save](../farm-offline-save/SKILL.md) for offline and update checks on the production preview.
3. Capture and inspect actual map and HUD screenshots for key panels in Thai and English. Sweep the landscape viewport matrix and check occlusion, labels, focus and hit targets. Screen recordings or screenshots can support a finding, while emulation cannot establish phone GPU, thermal or installed-PWA behavior.
4. At each phase checkpoint, record commands, pass/fail/skip counts, hardware and browser, and outstanding blockers in [PROJECT_STATUS.md](../../../PROJECT_STATUS.md). For failures, include reproducible steps and the likely subsystem. Finish release QA with full regression and a production build. Production deployment requires approval.
