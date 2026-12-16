# Game UI/UX
Keep the farm as the main view. The HUD shows the level, XP, coins and warehouse capacity. Plant, Orders and Menu sit in the bottom dock. Open Market from the coin counter and Warehouse or Progression from their own indicators. Settings and the language toggle stay in reach from the HUD. Open building controls from the map. Use one primary panel with its own scrolling, visible focus and a clear close control. Keep recipe requirements, queue timing, storage limits and disabled reasons beside their actions. Preview construction with both text and color. Use the cream, green and wood palette with the existing illustrated sprites. Allow reduced motion and preserve compact feedback for harvesting, rewards and errors.

## Mobile contextual redesign

The live implementation at `7f10d5d` served as the baseline. The farm stays visible behind a cream HUD, a three-action dock and one scrollable panel. The level seal, coin and warehouse indicators keep their real game values. Plant uses the existing wheat sprite, and the warehouse and building panels use existing building art. The secondary menu uses distinct construction, missions and coastal icons.

| Original control or route | Current route and behavior |
| --- | --- |
| HUD level and XP | Tap the level seal for current XP and the unlock schedule. |
| Read-only coin count and Menu → Market | Tap the coin counter labeled Market. Buy seeds and starter feed, recover seeds when eligible, or switch to Sell stock. Locked seeds remain expandable. |
| HUD warehouse and warehouse sign | Tap the HUD for stock, search, categories, sorting, sales, quantity controls and the confirmed capacity upgrade. The map sign opens the building context and adds relocation. |
| HUD language and Settings language selector | The HUD language toggle stays visible in play and in open panels. |
| HUD Settings | Graphics quality, reduced motion, day/night, weather, audio mute and four volume controls, replay tutorial, save export/import and recovery, offline state and Save and update. The Save & updates shortcut still jumps to the save controls. |
| Plant dock, seed tray and plot | Plant toggles planting mode and the seed bag opens or closes the tray. The tray shows the seed sprite, timer and remaining stock, and preserves the last choice. Tap or sweep empty plots to plant. Tap or sweep ripe crops and orchards in browse mode to harvest. The plot context still shows individual planting options and the crop or orchard timer and collection action. |
| Orders dock | Inspect full requirements and rewards, deliver, skip or go to the source of a missing item. |
| Menu → Build | The Farm, Orchard, Decor and Land routes still show costs, unlocks and footprints. Place opens a preview, a tile tap or drag adjusts it, Confirm commits a valid placement and Cancel leaves the farm as it was. Long press or Move this object starts the same preview for an owned object. |
| Locked tile and Build → Land | Choose an adjacent zone and confirm its price. In an open sheet, tapping empty ground dismisses the sheet first. |
| Menu → Missions | Farm tutorial objectives, daily claims, achievement claims and stats remain accessible. |
| Menu → Coast & trade | The three tabs retain facility unlocks, bait and rod controls, fishing and reeling, shipment loading and sending, claiming and returning cargo, and NPC listing quantity, price, cancellation and earnings. |
| Building sign or map object | Inspect the building and use its existing actions. Selecting another visible object replaces the open panel. Narrow context panels open on the opposite side of right-hand objects when practical. |
| Animal rows and pet shelter | Keep the individual feed and collect buttons, animal state and feed stock, swipe across eligible buttons, collect ready products, and confirm animal purchases. Pets retain feed, play, gift collection and confirmed adoption. Eligible livestock actions can also be done directly from the map badge when it fits. |
| Machine panel | Keep recipe amounts, missing ingredient indicators, durations, queue positions, individual and grouped collection, and the confirmed queue upgrade. A ready first job can also be collected from the map badge when storage and space allow. |
| Quantity and purchase controls | Increment, decrement, Max, change quantities, buy or sell at the displayed price, and confirm large transactions. Purchases, relocation, land expansion and save replacement retain their confirmation steps. |
| Map plus, minus, center and fullscreen | Same four camera and display actions. Drag and pinch remain available around an open panel. Portrait keeps the rotate guidance and fullscreen exit when available. |
| Close, tutorial skip and returning-player summary | Close or Escape exits the sheet. A tap on empty map ground also closes it and cannot plant, harvest or open Land on that tap. Tutorial skip and returning-summary dismissal retain their own buttons. |

### Tap-count comparison

Counts start on the farm and assume the item or building is visible and eligible. Hold and swipe gestures are listed separately.

| Frequent action | Original | Redesigned |
| --- | ---: | ---: |
| Open Market | 2 | 1 |
| Feed one eligible animal | 2 | 1 from map, or 2 through the pen |
| Collect one ready animal product | 2 | 1 from map, or 2 through the pen |
| Collect one ready machine job | 2 | 1 from map, or 2 through the machine |
| Harvest a ripe plot | 1 | 1 |
| Plant with a newly selected seed | 3 | 3 |
| Plant using the remembered seed with the tray closed | 2 | 2 |
| Open Orders, Warehouse or Settings | 1 | 1 |
| Start production of a recipe from the map | 2 | 2 |
| Dismiss a panel and inspect a visible object | 2 | 1 |

Menu and Market taps and individual livestock actions were measured in browser sessions. The regression tests exercise the direct machine collection, panel switching and safe dismissal paths. Swipe planting and harvesting still use one gesture per sweep once their conditions are met.

### Visual and responsive verification

Compare the [before and after landscape gallery](docs/contextual-ui-comparison.jpg). It covers 568×320, 640×360, 844×390, 932×430 and 1024×768 in Thai and English. The full captures include the farm, seed tray, Market, Menu, production and animal panels at each size. The illustrated resource bar replaces the center title badge, contextual sheets cover less of the central farm at common landscape sizes, and the seed tray scrolls within the space between the dock and camera controls. A building keeps its inspect route when a quick badge cannot fit. The written design brief supplied the visual direction. The Concept 3 image was unavailable in the workspace.

## Illustrated mobile HUD and UI Size

The `14dc78a` audit found a shared flat HUD frame, generic line art in two of the three primary gameplay buttons, small uniform item images, and fixed UI metrics. Its controls were already routed to the game commands listed above. The new HUD preserves those routes while separating the level, Market and Warehouse into resource plaques and turning Plant, Orders and Menu into individual illustrated buttons. Utility camera controls remain next to the right thumb. The seed bag and its live count stay beside Plant when the seed tray closes.

The illustrated orders board, menu chest, coin, hammer and mission badge are original CC0 art. The coast, farmhouse, warehouse, crops and products use existing local sprites. The shared sheet adds a wooden title bar, illustrated emblems, item slots and raised action states across orders, missions, animals, machines, storage, trade, construction, the coastal activities and Settings. Panels retain their own scrolling and a fixed close control. Weather ambience and the day/night cycle remain in Settings. The shipped game has daily tasks, missions and achievements. Tree clearing and a separate season system were absent at the audited checkpoint.

| Route or action | Before | After |
| --- | ---: | ---: |
| Open Market, Warehouse, Orders or Settings | 1 tap | 1 tap |
| Feed an eligible animal or collect a ready bubble | 1 tap or sweep | 1 tap or sweep |
| Harvest a ready crop | 1 tap or sweep | 1 tap or sweep |
| Change crop from the closed tray | 2 taps | 2 taps |
| Plant successive plots after selecting a crop | 1 sweep | 1 sweep |
| Start a machine recipe | Select machine, choose recipe | Select machine, choose recipe |
| Reopen a previously selected coastal tab | 3 taps | 2 taps this session |

### Sizing and responsive behavior

| Preference | Range | What changes |
| --- | --- | --- |
| Overall UI Scale | 80–130% | Panel widths within the viewport, layout spacing, corners and item art |
| Control Button Size | 80–150% | Action buttons and utility controls within the available touch space |
| Text Size | 90–130% | HUD labels, panel titles, rows and settings text |
| Product Bubble Size | 80–130% | Bubble face, product illustration and quantity label |

Each setting starts at 100% and moves by 5%. Categories use their own percentage against their base size. Overall changes the surrounding interface without multiplying the button, text or bubble preferences. Buttons keep a 44 CSS px touch floor. Compact planting mode moves the camera controls into two columns to leave a wider seed tray. Sheets are bounded by the actual viewport and safe areas. Product bubbles can preview their appearance on the farm while Settings is open. The values use the existing local preferences store and can be reset together. Farm dimensions, projection, rendering resolution and simulation are independent of these UI settings.

The [before and after gallery](docs/native-ui-comparison.jpg) uses captures from running builds. The verification matrix covers both languages, the eleven requested default landscape widths, and the minimum, maximum and mixed sizes. The continuous touch checks use real browser-emulated pointer sequences. See the new implementation checkpoint in [PROJECT_STATUS.md](PROJECT_STATUS.md) for results and the remaining physical-device checks.
