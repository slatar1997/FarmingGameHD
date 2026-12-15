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
