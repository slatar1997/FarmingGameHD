# Content catalogue and expansion rules
GDD initial tables are canonical IDs and values. Add the following P2 content only after the playable slice. Proposed catalogue, not final balanced JSON. All unlock levels must be at least the highest prerequisite. Each item has id, Thai/English names, icon, sellPrice, unlockLevel; each recipe has machine, input map, output quantity, seconds, level. Feed included in 80 recipe total. Validate counts and dependencies.

## Additional crops (15; total 25)
| ID | Thai | seconds | sell | level |
|---|---|---:|---:|---:|
| rice | ข้าว | 180 | 10 | 4 |
| onion | หัวหอม | 360 | 18 | 7 |
| lettuce | ผักกาด | 300 | 16 | 7 |
| cucumber | แตงกวา | 480 | 24 | 9 |
| pepper | พริก | 600 | 30 | 11 |
| garlic | กระเทียม | 720 | 36 | 13 |
| cotton | ฝ้าย | 900 | 42 | 14 |
| peanut | ถั่วลิสง | 900 | 44 | 15 |
| coffee | กาแฟ | 1200 | 58 | 18 |
| tea | ชา | 1200 | 60 | 19 |
| cabbage | กะหล่ำปลี | 1500 | 70 | 21 |
| broccoli | บรอกโคลี | 1800 | 85 | 23 |
| pineapple | สับปะรด | 2100 | 100 | 25 |
| eggplant | มะเขือ | 2400 | 115 | 27 |
| sunflower | ทานตะวัน | 2700 | 130 | 30 |
## Orchards (8)
Apple L13, orange L15, pear L17, peach L19, cherry L22, mango L25, coconut L28, lemon L32. In listed order: growth 1800 + 600×index seconds; fruit sell 65 + 15×index coins; sapling cost 800 + 300×index; two fruit per explicit collection. Index begins at zero.
## Additional productive animals (4; total 8)
Duck L12 (duck egg, 40 coins, 360s), goat L16 (goat milk, 65, 600s), alpaca L22 (alpaca fiber, 100, 1200s), silkworm L28 (silk, 140, 1800s). Purchase costs 900/1500/2500/4000; shelter 2×2 capacity 4, price equal to one animal. New feed recipes (2 output each): duck corn+rice, goat soybean+carrot, alpaca wheat+cotton, silkworm lettuce+cabbage; two units of each ingredient, 90/120/180/240s respectively. Set feed sell to ceil(total input value / 2 × 1.2).
## Additional machines (9; total 15)
Juicer L13, oil press L15, rice mill L16, coffee roaster L18, tea house L19, salad kitchen L21, confectionery L24, textile workshop L27, preserve kitchen L32. Each 2×2; price 3000 + 700×index; shared queue rules.
## Recipe expansion (55 additional; total 80)
Four additional feed recipes above; 51 further goods. Assign the following output families (6 each for first six machines, 5 each for last three). Every named product requires a concrete valid input map, duration, price and unlock before implementation; the catalogue below is not a completed balance database. Use existing crops, orchard fruits and animal products; never invent prerequisite IDs silently. Start with 1–3 input types, 1–3 units each, 120–1200 seconds, price at least input opportunity cost plus 20% rounded up. Test dependency graph and adjust margins.
- Juicer: apple juice, orange juice, pear juice, peach juice, mango juice, pineapple juice.
- Oil press: soybean oil, corn oil, peanut oil, sunflower oil, coconut oil, chili oil.
- Rice mill: rice flour, rice noodles, rice crackers, rice cereal, rice cakes, rice bran.
- Coffee roaster: roasted coffee, ground coffee, black coffee, milk coffee, iced coffee, mocha-style coffee (use milk and sugar, rename if cocoa absent).
- Tea house: dried tea, green tea, milk tea, lemon tea, peach tea, iced tea.
- Salad kitchen: garden salad, cucumber salad, cabbage salad, broccoli salad, egg salad, fruit salad.
- Confectionery: honey candy, fruit candy, caramel, coconut sweets, peanut brittle.
- Textile workshop: cotton yarn, cotton cloth, alpaca yarn, silk thread, silk cloth.
- Preserve kitchen: apple preserve, mango preserve, orange marmalade, pickled cucumber, tomato sauce.
## Other content
60 decorations: retain initial 20, add 40 variants in fences, paths, plants, seating and farm props; map each to licensed art, avoid color variants that break style. 20 customer archetypes: grocer, baker, cafe, dairy shop, market, hotel, school kitchen, restaurant, florist, tailor, tea shop, juice bar, breakfast stall, fruit shop, confectioner, miller, farm neighbor, picnic vendor, cooperative, general store. Customers use shared order generator, not separate AI. 50 achievements: 10 categories (harvest, plant, feed, collect animal products, craft, fulfill orders, sell units, earn coins, place decorations, expand land) × 5 increasing thresholds; define thresholds and rewards in data before release. 4 pets as GAME_MECHANICS.md. No claim of completed content until all rows validated and asset mapped.
