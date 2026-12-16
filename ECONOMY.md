# Economy and balance

The live prices and durations are in the catalogue. The GDD records the initial values. Run `npm run audit:economy` to check margins, ingredient reachability and level milestones. Run `npm run --silent audit:economy -- --json` for per-item results across all 25 crops, 8 orchards, 8 livestock species, 15 machines, 84 recipes and 6 fish.

## Pricing and audit assumptions

- A seed costs twice its direct sale price and yields two crops. Selling a purchased seed immediately loses money. A planted market seed breaks even on a full direct sale, while keeping one of the harvest as seed yields one saleable unit each subsequent cycle.
- A recipe batch nets its output sale value minus the sale value of its ingredients. Livestock net one product sale minus one feed at its sale value. The report also lists the ingredient cost per unit of feed. Chickens earn 7 coins per cycle against crafted feed's sale value, or 2 coins against a 10-coin emergency feed purchase. Orchards yield two fruit per collection with no recurring input.
- Profit per minute divides the net by the scheduled cycle length. Investment recovery rounds up to whole cycles at continuous use. Machine recovery covers that machine's price and excludes prerequisite buildings, crop growing time, queue downtime and player handling. Livestock recovery reports a first animal plus its shelter, and a full four-animal shelter with parallel cycles. These are comparable lower bounds for play, while direct orchard and crop sales require fewer handling steps.
- Order payouts remain `ceil(1.35 × base value)` coins and `max(5, ceil(base value / 4))` XP. A newly generated line for fruit or a livestock cycle of at least 10 minutes requests at most three units. A job of at least seven minutes contributes at most three batches per line, within the six-unit cap. Orders require owned production buildings or animals and obtainable ingredients. They pay for consumed stock once and refill after 60 seconds.
- Emergency wheat and corn remain available when the farm has no usable purchase, pending output, sellable stock or claimable reward. Recovering seeds does not award coins directly. A stocked warehouse can always be cleared by selling owned items, including above-level stock from earlier imports.

## Task 09 balance changes

| Adjustment | Before → after |
| --- | --- |
| Tomato Pie sale price and batch profit | 90 → 140 coins, profit −23 → +27 |
| Cake and Strawberry Pie sale prices | 72 → 80 and 130 → 150 coins, respectively |
| Oil press, rice mill, salad kitchen | 3,700 → 3,000, 4,400 → 2,400, 6,500 → 4,200 coins |
| Confectionery, textile workshop, preserve kitchen | 7,200 → 3,000, 7,900 → 3,000, 8,600 → 4,000 coins |
| Alpaca shelter and silkworm setup | Alpaca shelter 2,500 → 1,800 coins. Silkworm shelter 4,000 → 2,000, animal 4,000 → 2,400 and new cycles 30 → 25 min |
| Long-term progression | 649,250 → 526,010 cumulative XP through level 50. Warehouse and land changes are listed in [PROGRESSION.md](PROGRESSION.md). |

At Task 09, all 80 recipes had positive direct-sale contribution after ingredient cost. The six affected machines now recover their prices in roughly 9.3–10.8 hours of continuous use of the best recipe available at their unlock. The rice mill previously required 19.4 hours, and the textile workshop required 28.1 hours. A silkworm and its shelter recover in roughly 51 hours of continuous production at direct-sale opportunity cost, down from 112 hours. Silk is also an input for textile processing and orders.

The original starter actions and ten one-time mission rewards keep the early loop short. Longer collections now grant XP by cycle duration and content unlock level. Daily XP ranges from 10 to 24 by task, and the five achievement milestones in each category grant 10, 25, 75, 200 and 600 XP. Daily and achievement coin rewards retain their values. Open orders keep their saved prices and XP, including the previous quotes for the three repriced recipes. Already fed animals keep their saved ready timestamps.

The audit verifies all item unlocks and tests orders at levels 1, 10, 20, 35 and 50. The targeted tests exercise zero-coin recovery, full storage, purchase and order atomicity, timed production and legacy saves. Continuous-use estimates leave real player pacing and time spent gathering ingredients for longer playtesting.

## Seasons, wood and rotating quests

- Base catalogue prices, outputs and XP awards stay in use. Eligible production integrates the weather and seasonal rates through the readiness timestamp. Food bonuses apply to food machines and exclude feed, bait and textile production. The aggregate positive speed cap is 25%.
- Rain's deterministic 15% crop bonus doubles a single harvest. Snow's deterministic 15% bonus adds one product per animal cycle. Neither bonus rerolls if the warehouse is full. A source's ready timestamp determines production rewards. Fog increases the relative weight of rare fish among the catches available for the player's rod and bait. It does not bypass an unlock.
- XP bonuses add up to a maximum of ×2, with deterministic rounding to whole XP. The base economy and saved work already in progress retain their previous values. Weather never destroys stock, crops or livestock.
- Wood sells for 3 coins per unit. The ten permanent clearings yield 30 wood across the map, worth 90 coins before optional quest rewards. Wood is excluded from renewable NPC order pools. Existing construction and recipes have no compatible wood input.
- General quest rewards range from 10–28 coins and 5–11 XP, with a target increase of one per ten player levels. An occupied quest slot pays once. Skips award nothing and have a two-minute cooldown.
- The economy audit sampled 16 deterministic weather cycles. Crop net value per continuously grown cycle and elapsed time rose about 7.1%, animal product revenue rose 0.3% and food throughput rose 2.6% in the audit fixture. These are modelled averages, with player interaction and queue downtime excluded.
