# Farm Village 0.3.0 release candidate

Swipe across plots to plant or harvest. Use the redesigned farm panels to manage animals, production, storage and orders in Thai or English. All 50 levels are present, with 25 crops, eight orchards, eight livestock species, four pets, 15 machines and 84 recipes, including eight feed recipes.

Open **Coast & trade** to unlock the roadside shop at level 7, fishing at level 8 and boat deliveries at level 16. The cove has six fish species and four fish recipes. Pets can earn affection and bring gifts. Day-night visuals, rain ambience, sound levels and reduced motion are configurable.

Existing farms upgrade in place. Save and update keeps the current farm and its queued work. After the offline cache is ready, the game, local fonts, art and sound work without a connection.

## Release status

**READY WITH LIMITATIONS.** Chromium verification and both production builds passed. Android and iOS hardware attachment, installed-PWA behavior on phones, and physical-device frame rate, battery and thermal behavior were outside the test environment. Browser profiles include the simulated starter-farm p95 variation documented in [PROJECT_STATUS.md](PROJECT_STATUS.md).

## GitHub Pages and rollback

The prepared ZIP contains the static site at its root and targets `/FarmingGameHD/`. Extract its contents to the Pages artifact root when publication is approved. The working source branch and the Pages branch serve different purposes.

The previous successful deployment is artifact commit `a8ebe68b3969addcbdb0dc316c9ff691e491b8ec` on `gh-pages`, built from source `131ef694a82ad15407900dc7136d3e96ff689739`. This immutable artifact is the static rollback reference. [GitHub Pages deployment](https://github.com/slatar1997/FarmingGameHD/actions/runs/49548604823)

A rollback of static files does not restore browser saves. Once players acquire coastal inventory or recipes, the previous build can reject saves containing those new IDs. Preserve IndexedDB and any exports. Prefer a forward fix using the current save reader when a rollback would affect those farms.
