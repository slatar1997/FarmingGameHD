---
name: farm-offline-save
description: Design or test Farm Village IndexedDB saves, backup and import, schema migration, clock rollback, multi-tab writes, service worker precache, or offline updates.
---

# Offline save and app lifecycle

Use [SAVE_SYSTEM.md](../../../SAVE_SYSTEM.md), the persistence section of [TECH_STACK.md](../../../TECH_STACK.md), and the offline contract in [GDD.md](../../../GDD.md).

1. Store versioned durable data with timestamps and stable IDs. Serialize writes so an older async snapshot cannot overwrite a newer one. Update the primary and last-known-good backup transactionally. Exercise the single-writer or read-only policy in a second tab.
2. Validate imported payloads and migrations before replacement. Require confirmation for import. Preserve existing saves after a failed validation, write, or migration. Surface recovery and export options, and test a corrupt primary with a usable backup and the case where both fail.
3. Clamp effective time against the last observed timestamp. Reconcile queued work using saved timestamps after resume, without replaying elapsed ticks. Check reload mid-job, long absences, a full warehouse, and clock rollback. Use [farm-simulation](../farm-simulation/SKILL.md) for domain rules and invariants.
4. Cache the complete versioned shell, bundles, data, fonts, images and audio. Show offline-ready after successful precache. Offer service worker updates after the save completes and keep IndexedDB independent of cache cleanup. Set landscape in the manifest and rely on the portrait gate where orientation lock is unavailable.
5. Use a production preview over localhost or HTTPS. Confirm initial cache completion, offline reload, continued play with a saved queue, and an update that keeps the save. Record installed-PWA and browser emulation results separately.
