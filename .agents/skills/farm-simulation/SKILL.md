---
name: farm-simulation
description: Design or change Farm Village domain commands, content schemas, progression, crops, animals, production, warehouse, orders, market, or economy.
---

# Farm simulation

Use [GDD.md](../../../GDD.md) for canonical starting rules and [WORKFLOW.md](../../../WORKFLOW.md) for phase scope. Use [ECONOMY.md](../../../ECONOMY.md) for balance checks. Load [CONTENT_DATABASE.md](../../../CONTENT_DATABASE.md) and [PROGRESSION.md](../../../PROGRESSION.md) when extending content after P0.

1. Separate static catalogue data from saved state. Validate IDs, dependencies, unlock levels, enabled content by phase, and counts. Keep the strict TypeScript domain independent of React, Three.js, the browser clock, and storage.
2. Inject time and seeded RNG. Check stock, coins, progression, capacity, eligibility and occupancy before a command changes durable state. A rejected command leaves state unchanged. Keep rapid taps and repeated sweep visits from paying twice.
3. Store absolute readiness timestamps. Deduct inputs at enqueue, schedule jobs sequentially, and leave ready output in its slot when storage is full. Collection and feeding are explicit actions. Persist generated orders and refill timestamps so reload preserves outcomes.
4. Sample obtainable order lines within capacity. Document which unlock, ownership and ingredient checks define eligibility. Define viable seed recovery before issuing a grant, then test stranded and near-stranded states. Audit recipe opportunity costs using the documented prices before tuning.

For save transactions and migration, load [farm-offline-save](../farm-offline-save/SKILL.md). For focused tests, load [farm-playtest](../farm-playtest/SKILL.md).
