# Farm Village — Game Design Document v0.3
Working title. Offline single-player browser/PWA farm management game, inspired by the genre, not a copy of Hay Day assets or UI. Thai/English UI, mobile-first landscape-only; portrait blocks gameplay and requests rotation. 2.5D isometric pre-rendered PNG sprites via Three.js; no 3D models. No avatar movement, physics, backend, accounts, premium currency or ads.

## Core loop
Plant → harvest → feed animals / process goods → sell / fulfill orders → earn coins and XP → unlock buildings and expand. No energy, spoilage, animal death or automatic repeated production.

## Starting state
500 coins, level 1, 0 XP, 6 empty plots, 2 chickens, coop, feed mill, farmhouse, warehouse, 80 inventory units, 6 wheat, 6 corn, 2 chicken feed. 50×50 map in twenty-five 10×10 zones; center unlocked. NPC market and order board are always accessible via UI. All initial buildings fit without overlap.

## Crops
Each planting consumes one crop item; harvest yields two. Market sells unlocked seed crops for twice base sell price (always available). Growth stage by elapsed fraction: 0–33%, 33–99%, ready at 100%. No per-crop timers. Harvest gives 1 XP.

| id | Thai | Seconds | Sell/unit | Level |
|---|---|---:|---:|---:|
| wheat | ข้าวสาลี |30|3|1|
| corn | ข้าวโพด |60|5|1|
| carrot | แครอท |120|8|2|
| soybean | ถั่วเหลือง |180|10|3|
| potato | มันฝรั่ง |300|15|4|
| tomato | มะเขือเทศ |480|22|5|
| sugarcane | อ้อย |600|28|6|
| strawberry | สตรอว์เบอร์รี |900|40|8|
| pumpkin | ฟักทอง |1200|55|10|
| watermelon | แตงโม |1800|80|12|

## Animals
One feed per cycle, one output per cycle, harvest grants 2 XP. States hungry, producing, ready. No automatic restart.
| Animal | Cost | Level | Seconds | Feed | Output (sell/unit) |
|---|---:|---:|---:|---|---|
| chicken |100|1|120|chicken_feed|egg (12)|
| cow |300|3|300|cow_feed|milk (24)|
| sheep |800|7|900|sheep_feed|wool (50)|
| bee |1200|10|1200|bee_feed|honey (70)|
Coop 2×2 capacity 4, cow pen 3×3 capacity 4, sheep pen 3×3 capacity 4, hive 2×2 capacity 4. Additional pens cost 150/400/900/1200 respectively, same unlock as animal. Starting coop free.

## Machines
Feed mill 150 L1, bakery 250 L2, dairy 500 L3, sugar mill 1200 L6, loom 1800 L7, jam maker 2800 L9. Each 2×2. Queue capacity starts at 2 and increases by two per machine level, up to 10 at machine Lv.5. The three paid queue upgrades each add a slot at player L11/14/17 for 500/1000/2000 per machine, for a combined maximum of 13. Inputs deducted atomically on enqueue; slots include completed unclaimed jobs. Jobs run sequentially using scheduled start/end timestamps, even while closed. Completed goods remain until collected; no item loss when full. Collect grants 2 XP per job. No cancellation in MVP.

## Recipes (25)
Format: machine | output:quantity | input quantities | seconds | level | sell per output. IDs are stable. Each recipe unlock must be >= all prerequisite levels.
- feed | chicken_feed:3 | wheat:1 corn:1 |30|1|5
- feed | cow_feed:2 | corn:1 soybean:1 |60|3|8
- feed | sheep_feed:2 | wheat:1 soybean:2 |90|7|13
- feed | bee_feed:2 | sugar:1 strawberry:1 |120|10|40
- bakery | bread:1 | wheat:2 |45|2|10
- bakery | cornbread:1 | corn:2 |90|2|16
- bakery | cookie:1 | wheat:2 egg:1 |120|2|26
- bakery | carrot_cake:1 | carrot:2 wheat:1 egg:1 |180|3|40
- bakery | potato_pie:1 | potato:2 wheat:1 |240|4|43
- bakery | tomato_pie:1 | tomato:2 wheat:1 cheese:1 |300|5|90
- bakery | cake:1 | wheat:2 egg:2 sugar:1 |360|6|72
- bakery | strawberry_pie:1 | strawberry:2 wheat:2 sugar:1 |480|8|130
- bakery | pumpkin_pie:1 | pumpkin:2 wheat:2 egg:1 |600|10|160
- dairy | cream:1 | milk:1 |120|3|32
- dairy | butter:1 | milk:2 |180|3|60
- dairy | cheese:1 | milk:2 |240|3|66
- dairy | yogurt:1 | milk:1 |180|4|35
- dairy | fruit_yogurt:1 | yogurt:1 strawberry:1 |300|8|95
- sugar | sugar:1 | sugarcane:1 |120|6|36
- sugar | syrup:1 | sugarcane:2 |180|6|70
- loom | yarn:1 | wool:1 |240|7|65
- loom | cloth:1 | yarn:2 |360|7|160
- jam | strawberry_jam:1 | strawberry:2 sugar:1 |300|9|145
- jam | tomato_jam:1 | tomato:2 sugar:1 |240|9|100
- jam | watermelon_jam:1 | watermelon:2 sugar:1 |480|12|240

## Economy and progression
Sell unlocked inventory instantly at listed price, no buying processed goods except emergency starter chicken feed (cost 10). Orders: 6 saved slots; generate 1–3 distinct accessible item lines, quantities 1–6 bounded by storage; require unlocked machine/animal and obtainable inputs. Reward ceil(base value × 1.35), XP max(5, ceil(base value/4)). Fulfill atomically then refill after 60s. Reject and refill after 60s. Fixed saved RNG result; no reroll on reload. Missions: first plant, harvest, feed, collect egg, sell, fulfill order, buy bakery, craft bread, expand, upgrade warehouse; one-time rewards 20 coins + 10 XP each. Levels cap at 50 and XP carries forward. The current XP and upgrade schedules are in [PROGRESSION.md](PROGRESSION.md). Unlock schedule is defined by content tables. Plots cost 20 each. Land zones cost 1000, 1800, 2800, 4000, 5500, 7500, 10000, 13000 sequentially; first adjacent zone at L4, further zones at L6/8/10/12/14/16/18, only orthogonally adjacent unlocked zones eligible. No rotation. Free relocation, preserve production state. No demolishing productive objects in MVP. Decorations 1×1, no gameplay bonus. 20 candidate decorations: flower, shrub, oak, pine, fence, gate, path, bench, lamp, well, barrel, crate, hay bale, pond tile, scarecrow, stone, sign, cart, watering can, windmill ornament. Reuse available art or labeled placeholder.

## Inventory
The warehouse starts at 80 slots and can be upgraded to 1,000. Material Storage starts at 100 slots and holds wood under the same inventory and a separate capacity. See [PROGRESSION.md](PROGRESSION.md) for both ladders. Item quantities are positive integers. Failed actions leave transactions unchanged. Full storage keeps uncollected outputs available. Market sales can free either storage. A legacy import above material capacity retains its wood and blocks further additions until there is space.

## UX
Top HUD coins, level, XP, capacity, settings. Compact edge controls for shop, build, inventory, orders, missions. Tap object to open contextual sheet; harvest-ready objects clearly marked. Drag map, pinch zoom, wheel zoom, tap-to-select distinct from dragging. Build preview green/red, confirm/cancel, collision and bounds validation, no rotate. Responsive controls min 44 CSS px as a target. Thai labels and English toggle. Tutorial: plant, harvest, feed, sell, order. Quality auto/low/high; default 30 FPS low, max 60 otherwise. Sound mute. No external runtime resources.

## Offline/save
Versioned IndexedDB snapshot with backup, auto-save after successful mutations and on visibility change, export/import JSON with strict validation and confirmation before replacing. Save pending queue jobs, orders, unlocks and timestamps. Clock changes can affect progression; offline game is not cheat-proof. Never delete save on migration error. Production jobs complete from their queued timestamps. Boat windows, stored catches and roadside sales also advance from saved timestamps. Offline summary once on return. No background worker needed for simulation. Cache all required assets, fonts, data and app shell; first visit requires internet.

## Scope and priorities
P0: playable slice (3 crops, chicken, feed mill, bakery, inventory, market, orders, save, touch and PWA). P1: all original content tables above, 20 levels, expansion, tutorial, UI polish. P2: full content specified in CONTENT_DATABASE.md, 50 levels, 25 crops, 8 orchard species, 8 productive animal types, 4 pets, 15 machines, 80 total recipes INCLUDING 8 feed recipes, 60 decorations, 20 NPC customer archetypes, 50 achievements. P3: optional polish only; no online features. Initial one-day goal is P0, not guaranteed by quota.

## Full game extensions
Orchards, pets, delivery, daily quests, statistics and later land zones follow GAME_MECHANICS.md and PROGRESSION.md. Existing tables are the initial content; expansion tables and generation rules are in CONTENT_DATABASE.md. First eight expansion zones use the original price schedule; remaining sixteen use PROGRESSION.md. No duplicate content IDs. All proposed values require playtesting. Emergency seed recovery: grant 2 wheat and 2 corn only if no coins sufficient for a seed, no plantable seed, no pending collectible or sellable output and no other recovery path. Never grant while a viable recovery path exists.

## Task 10 · Coast and trade

The **Coast & trade** menu opens a landscape shoreline scene and three coastal activities. Access and equipment unlocks appear in the progression sheet. Assets are original CC0 sprites and audio bundled with the app.

### Fishing cove

The cove opens at level 8 for 250 coins and includes a Bamboo rod. The River rod opens at level 12 for 450, and the Deep-water rod at level 18 for 900. Buy crumb bait for 6 coins or a river lure for 14. Casting consumes one bait and saves one weighted catch. Reel in after 25 or 35 seconds respectively, with a 15- or 20-second cooldown after collection. A full warehouse leaves the catch on the line.

| Catch | Level | Equipment | Bait | Sell/unit |
| --- | ---: | --- | --- | ---: |
| Pond perch | 8 | Bamboo rod | Crumb bait | 16 |
| Silver carp | 8 | Bamboo rod | Crumb bait | 22 |
| River trout | 12 | River rod | Crumb bait | 30 |
| Reed pike | 12 | River rod | River lure | 46 |
| Golden koi | 16 | River rod | River lure | 64 |
| River salmon | 18 | Deep-water rod | River lure | 85 |

Fish occupy ordinary warehouse space and can be sold or requested by NPC orders when the farm can catch them. The bakery makes Fish Stew, Trout Pie and Smoked Pike. The preserve kitchen makes Lemon Salmon. These four recipes share the existing production queues and bring the total to 84.

### Boat delivery

The dock opens at level 16 for 1,200 coins. A berthed boat requests three distinct products the farm can obtain. Each line accepts one unit or as much as the player can load. Loaded units leave warehouse stock immediately. A full boat can be sent early and otherwise departs at the end of its 20-minute loading window. At departure, an incomplete shipment leaves its cargo at the dock for return to the warehouse as space permits. Full shipments leave a single claimable receipt worth the corresponding truck quote plus 10% coins and 25% XP, rounded up on each bonus. A replacement boat arrives after five minutes. While away, expired shipments settle from their timestamps and the next available boat opens a fresh loading window on return. Collect a pending receipt or cargo return before loading the replacement.

### Roadside shop

The shop opens at level 7 for 150 coins. Four listings hold up to ten units each at a fixed asking price from 110% to 160% of the regular sell price, rounded to valid whole coins. Higher markups and more expensive goods wait longer between NPC visits. Each visit buys a single unit, including while offline. A listing cannot change its price. Players can cancel the unsold portion when warehouse space permits, and can claim proceeds once, including after cancellation. NPC purchases are local to the single-player save.

### Pets and environment

Feeding adds two affection and retains its six-hour cooldown. Playing adds one affection per pet every 90 minutes. Pets visibly rest after care and every six affection grants a 24-coin, 6-XP gift. Existing pet species, food requirements and shelters stay in use.

Daylight changes cosmetically around local dawn and dusk. Day-night tint and weather effects can be turned off in Settings. Weather and seasonal gameplay still follow the same clock. The HUD shows the weather, its remaining time and the current season. Tap it for Thai or English effect descriptions and the time until the next season.

### Seasons and weather

Spring, Summer, Autumn and Winter each last 4 real-time hours. The 16-hour cycle anchors to 1 January 2026 at 00:00 UTC. Spring speeds crop growth by 10%, Summer speeds orchards by 10%, Autumn grants 15% more harvest XP and Winter speeds food processing by 10%. All crops and activities stay available year-round.

| Weather | Duration | Effect |
| --- | ---: | --- |
| Sunny | 30 min | Baseline |
| Mild sunshine | 25 min | Crop growth speed +10% |
| Cloudy | 20 min | Production XP +10% |
| Drizzle | 10 min | Crop growth speed +15% |
| Rain | 8 min | 15% chance to double crop yield |
| Thunderstorm | 3 min | Harvest XP +25% |
| Rainbow | 5 min | Eligible farm activity XP ×2 |
| Fog | 15 min | +25% relative weight for rare eligible fish |
| Snow | 10 min | Animal production speed −5%, with a 15% chance of one extra product |
| Heavy snow | 5 min | Animal production speed −10%, food processing speed +15% |

The weather schedule uses season-specific weights and start and end timestamps. Winter excludes rain, drizzle and thunderstorms. Rainbows can follow rain or thunderstorms. Severe events require two intervening events and finish at least 30 minutes before the season boundary. Events fit within their season at their listed durations. Weather stays consistent across reloads and offline play.

Production integrates the effects during eligible intervals with a +25% speed cap. Harvests and completed batches use the weather and season at their ready timestamp for yield and XP. Event-based actions use the time of the action, and fishing uses the cast time. XP is capped at ×2. Previously started production from older saves retains its saved timing and rewards. See [ECONOMY.md](ECONOMY.md) for balance assumptions.

Both renderers reuse terrain, roofs and vegetation with seasonal coloring. Weather adds lightweight sunlight, cloud shadows, fog, rain and splashes, a subdued storm effect, snow and rainbows. Low quality caps particles and reduced motion uses static effects. Weather audio follows the existing mixer and cached PWA assets. [AUDIO_DESIGN.md](AUDIO_DESIGN.md)

### Natural tree clearing

Ten natural trees occupy their tiles on owned land across the farm and adjacent plots. Tap a natural tree and use the axe action to clear it and collect wood. Small trees yield 1–2, medium trees 3–4 and large trees 5–6. The action requires space for the complete yield and saves the clearing permanently. Released tiles can be built on. Orchards and purchased decorations keep their existing interactions. Decorative trees can be purchased and placed through Build. Wood sells through the Market and counts toward compatible farm quests.

### Renewable timber and building upgrades

Buy saplings in Market, then place them on unlocked empty tiles. Poplar (player Lv.3) costs 15 coins, takes 15 minutes and yields 3 wood. Pine (Lv.8) costs 35, takes 45 minutes and yields 6. Oak (Lv.15) costs 65, takes 120 minutes and yields 10. Teak (Lv.25) costs 120, takes 240 minutes and yields 18. Trees grow offline. A mature tree displays a wood bubble with its full yield. Tap or swipe to collect the entire yield and free the tile. A tree stays in place when Material Storage lacks room. Orchard and decoration interactions remain separate.

The Upgrade action covers production machines, animal and pet shelters, farmhouse, farmland, orchards, roadside shop, dock and fishing area. Farmland and orchards have shared levels. Coastal upgrades apply to the corresponding owned facility. Appearance changes at levels 3 and 5. See [PROGRESSION.md](PROGRESSION.md) for benefits and costs and [ECONOMY.md](ECONOMY.md) for timing, purchase and reward rules.

### General farm quests

Missions includes three optional rotating farm quest slots alongside the existing missions, daily quests and achievements. Objectives follow accessible farming activities and may include planting, harvesting, feeding, collecting, production, sales, truck and boat deliveries, fishing or wood gathering. Optional climate goals use common weather or broad seasonal windows. The mission list shows objective progress and rewards and can claim completed rewards in one tap. A claim starts a 60-second replacement timer. Skipping starts a 120-second timer. Slots, progress and replacement timestamps persist offline.
