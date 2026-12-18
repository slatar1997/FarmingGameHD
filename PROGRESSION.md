# Progression

The XP requirement from level `L` to the next level is `50L + 15L(L−1) − 6 × max(0,L−10)²`. Levels 1–10 retain the original requirements. XP overflows into the next level and the cap is 50. Levels grant an entry reward of `20 × level` coins. A saved farm keeps its level and banked XP. On load, banked XP above the new threshold carries forward and grants the normal level-up reward.

For P0/P1 only enabled content is offered. Full content levels follow [CONTENT_DATABASE.md](CONTENT_DATABASE.md) and the live catalogue. Crop, orchard, animal and recipe collection XP is `floor(seconds × (60 + content unlock level) / 2700)`, with minimums of one for crops or orchards and two for livestock or machine jobs. Orders and other reward sources follow [ECONOMY.md](ECONOMY.md).

The first eight adjacent expansions retain the GDD schedule. The next sixteen unlock at levels 20, 22, …, 50 and cost `14,500 + 1,750 × index` coins, with index starting at zero. Only orthogonally adjacent zones qualify.

| Upgrade capacity | Level | Coins |
| ---: | ---: | ---: |
| 120 | 1 | 500 |
| 180 | 4 | 1,100 |
| 250 | 8 | 2,200 |
| 350 | 13 | 4,200 |
| 500 | 19 | 8,000 |
| 650 | 25 | 13,000 |
| 800 | 35 | 18,500 |
| 1,000 | 45 | 27,000 |

Previously purchased capacity remains available. Daily quests and achievements are optional.


## Building levels and Material Storage

| Category | Per upgrade | Level 5 |
| --- | --- | --- |
| Machine, farmland and orchard | −5 percentage points of base duration | −20% |
| Animal and pet shelter | +1 animal space | 8 |
| Farmhouse | +2.5 percentage points of XP | +10% within the activity XP ceiling |
| Roadside shop | +1 listing | 8 |
| Dock | +5 percentage points of delivery reward | +20% |
| Fishing area | −5 percentage points of cast duration | −20% |

Upgrade targets Lv.2–5 cost 0.5×, 1×, 1.75× and 2.5× the reference price, rounded up, plus 2, 4, 6 and 8 wood. Unlock levels are the original unlock plus 2, 5, 9 and 14, capped at player level 50. The starter coop and feed mill use the catalogue replacement prices. The farmhouse uses a 350-coin reference, shared farmland 200 and shared orchards 500. The shared orchard ladder starts at the first orchard unlock. Upgrades are immediate. Each machine level adds two production slots, from two at Lv.1 to ten at Lv.5. The three paid queue upgrades stack with these slots, for a maximum of thirteen. Warehouse upgrades can still be purchased separately.

| Material level | Capacity | Player level | Coins |
| ---: | ---: | ---: | ---: |
| 1 | 100 | 1 | 0 |
| 2 | 200 | 5 | 500 |
| 3 | 350 | 12 | 1,500 |
| 4 | 600 | 20 | 4,000 |
| 5 | 1,000 | 30 | 10,000 |
