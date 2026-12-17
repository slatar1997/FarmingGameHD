# Save and offline

Farm Village keeps its saves in IndexedDB on the current browser and site origin. The existing `farm-village` database and `snapshots` store remain in use. Saves retain game schema 1, including world objects, timers, quests and coastal state. Player preferences stay in their existing local storage entry.

## Starting and switching farms

Startup shows a loading state and keeps commands and autosave disabled until the session opens. The `farm-session` record identifies the active farm and lists its save ID, farm name, player level, creation date, last durable save date and schema version. An existing single-farm save receives a stable ID on first open. Its earliest available save timestamp supplies its creation date. Existing primary, backup and recovery records stay intact.

- **Continue Game** closes Settings and resumes the active farm. Normal refresh and browser reopening resume it automatically.
- **Load Game** displays each farm's metadata before switching. The outgoing farm is saved first when it is playable. The outgoing snapshot and backups, incoming snapshots and active pointer are then exchanged in one IndexedDB transaction. Invalid target data or a failed write leaves the active farm in place.
- **New Game** requires confirmation and creates a separate ID with the default farm. The outgoing farm remains available in Load Game.
- **Import save** parses and validates the JSON before asking to replace the current farm. It keeps that slot's identity and saves the outgoing farm as its backup. **Export save** continues to produce compatible game JSON.
- Startup validates both the save payload and its identity before enabling writes. The recovery screen offers saved copies, recovery-archive export, validated import and explicit New Game. Settings also has **Find saved farms** for browsing the active, archived, quarantined and pre-update copies. Recovery preserves displaced records before installing the selected copy. A matching, verified checkpoint can repair a missing primary automatically when the expected farm ID is known.
- Seasonal crop and food-production timestamps written under the original 12-hour calendar are still valid after the switch to four-hour seasons. The validator accepts the exact completion time under either calendar and keeps the stored value. If a lower-level backup conflicts with a known higher-level slot, or a Level 1 farm has a recoverable higher-level primary in quarantine, the player chooses a copy on the recovery screen.

A single five-minute timer starts after hydration and confirmed write ownership. It pauses in read-only, recovery, slot-switch and update states. The manual **Save Game** button, slot switches and update checkpoints use the same serialized queue.

### Writer ownership and page lifecycle

Version 0.3.7 could strand a single restored document in read-only mode. The page-hide handler waited for an asynchronous save and then released its lock. BFCache restoration could arrive before that callback completed. The one-shot reacquisition saw the document still marked as writer and returned. When the write finished, the document released its own lock, showed the other-tab warning and never queued a new request. Without Web Locks, revision checks detected conflicting writes but there was no durable owner or expiry.

The app now queues a best-effort flush on backgrounding, page hide or freeze, disables local writes and releases ownership without waiting for the save callback. Resume, foreground and pageshow recheck ownership, and a single retry loop covers late release and refresh races. A native lock is held when the API is available. Its successful acquisition proves that a previous native holder has exited, so a leftover native record can be replaced immediately.

An IndexedDB writer record uses a new token on each acquisition and expires after 15 seconds without renewal. A fallback lease alone displays a neutral waiting state. The other-tab warning requires a live response or sustained contention for the native lock. **Play in this tab** requests a cooperative flush and handoff from the current owner. Write transactions verify the owner token, active farm ID and snapshot revision together. A resumed owner reloads and validates the latest persisted farm before enabling gameplay, manual saves and autosave. Ownership metadata is independent of the active farm ID and save schema.

Each committed autosave updates the primary and adds a verified backup in one IndexedDB transaction. Only superseded autosave copies are rotated, with three verified copies kept per slot. Manual backups, pre-update checkpoints and quarantined records remain separate from autosave rotation. **Find saved farms** lists autosave copies alongside other recovery candidates. Settings shows the last successful save time from the durable slot metadata, and a non-blocking notice reports autosave success or failure.

## Building progression and Material Storage

Existing snapshots remain schema version 1. Missing building levels, shared levels, material tier and XP carry fields default to their starting values. The existing wood item stays in the same inventory record and counts only toward Material Storage. Over-capacity legacy wood remains sellable and spendable. Additional wood purchases, collections and optional bonuses use the material limit.

The active slot persists individual and shared building levels, unplanted sapling counts, timber planting and ready timestamps and fractional farmhouse XP. New crop and machine jobs record the timing upgrade used at startup when applicable. Existing jobs, orchard readiness, dock shipments and backup records retain their timestamps and historical bonuses. The ordinary save queue, update checkpoint, recovery validation and slot identity cover the added fields.

## Published build updates

The previous Save & updates shortcut only scrolled to controls near the bottom of Settings. The update action appeared only after an existing worker update event, and it reloaded on an activation state without checking which controller or app build had taken over. Every bundle displayed the same package version.

Settings now shows the running package version and a unique build ID, along with separate **Check for Updates** and **Update Game** actions. The scrollable settings body has a fixed header and Save Game footer. The Actions, progress and recovery messages are localized in Thai and English.

Each production build emits its compiled ID, a scoped worker identity script and a public `version.json`. The version check uses a unique query and `cache: no-store`. Workbox excludes this manifest from precaching. A site that has yet to publish version metadata reports that a newer published build could not be verified. Source branch commits do not affect the update check.

Applying an update freezes commands and writes the validated active save and a dedicated pre-update checkpoint in one IndexedDB transaction. It reads both back and verifies their content and farm ID before checking the published build again. After the matching worker is ready, the app stores the expected build and farm IDs in a session receipt, requests activation and reloads once after the matching controller takes over. Startup checks the receipt before allowing gameplay or autosave. A mismatched farm opens recovery and the receipt retains the expected ID across refreshes. A failed download, activation or storage write surfaces a specific error and leaves existing records available for retry or recovery.

The game also checks fresh metadata when it opens, every five minutes while active and online, on return to the foreground, and when connectivity returns. The update prompt waits until the active interaction finishes. **Later** remembers the build for the current tab session, and Settings still offers the update. **Update Now** uses the same verified checkpoint and activation workflow as the Settings button.

Workbox owns precache installation and cleanup. It removes superseded precache entries within the application scope. The update path leaves IndexedDB, browser preferences and unrelated caches intact.

## Verification

The real update test serves two distinct production artifacts at `/FarmingGameHD/`. It verifies fresh version metadata even with a stale cached response, interrupted asset download and retry, failed IndexedDB flush and retry, one controller-driven reload, the same active save ID and progress in Build B, and an offline reload. The session and layout tests cover legacy migration, slot isolation, import, recovery, reopening, multi-tab protection, one-time offline rewards and the settings footer at multiple landscape sizes and UI scales.

Tested in Chromium. Physical phone and installed-PWA behavior remain to be verified. A version of the game published before this release lacks the new manual update controls and metadata check. Those become available after the first rollout of a compatible Pages build.

## Local storage protection and maintenance

On a trusted interaction the game checks the browser's persistent storage status and requests protection once if eligible. The Storage & Performance panel shows the current browser-reported status, exposes a manual request and displays estimates when the browser provides them. Protection reduces automatic site eviction. Clearing site data manually or with an external tool can still remove saves.

Five-minute autosave and three verified autosave copies per slot retain their previous behavior. A new update receipt identifies its pre-update checkpoint. Only after the expected build and active farm are recovered does the game mark that checkpoint completed. Idle maintenance keeps the two newest valid completed checkpoints per farm. Unknown or failed updates, invalid recovery data, manual backups and archived saves are kept. Maintenance checks the same owner token, active farm and revision in IndexedDB and reserves the save queue. Ordinary gameplay can continue in memory during that reservation.

Starting with 0.3.10 each worker precaches into its own scoped cache. After verifying the running worker and hydrating the farm, maintenance can remove obsolete caches from this game when the requesting page is the only active client in scope and no update is installing or waiting. A download failure releases its newly created cache where the worker can safely identify it. Other caches and the active offline shell stay available. The Settings estimate counts game cache response payloads and serialized save records. It does not represent filesystem allocation.
