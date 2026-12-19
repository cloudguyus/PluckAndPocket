# PluckAndPocket

PluckAndPocket is a portrait 3D auto-farming game. Walk a little farm, pluck hay, corn, flowers, and berries, feed the chickens and cows, and stock a stand that sells itself. It is an original game: the name, crops, and yard are not from Township or any other title.

Progress stays in `localStorage` on the device. There are no accounts, ads, or servers.

Rendering is [Three.js](https://threejs.org/) (MIT). The farmer, crops, animals, stand, and yard are drawn in code.

## Play

- Drag anywhere. A thumbstick appears under your finger. WASD and the arrow keys do the same thing on a desktop.
- Walk onto ripe crops. They pop into the stack on the farmer's back. Pockets start at 5.
- Walk up to the farm stand. The stack stocks itself, one good at a time.
- Customers walk up, buy a basket from the stand, and spill coins. Four loose coins also sit in the yard. They stay put until you walk, then they arc into your pocket.
- Glowing pads sit in the yard. Stand on one and it drinks coins until that plot opens. Progress is kept if you step off.
- Chickens eat one hay or one corn, then lay an egg you can pick up. Cows eat two hay, then give milk.
- Upgrades, from the button, spend coins on pockets, boots, quicker hands, a longer reach, farmhands, helper hustle, and a cashier.
- Farmhands commit to one crop plot or pen at a time, sweep it, then unload every carried item at the stand before the next run. They feed pens between harvest runs.
- Stand Storage raises how much the stand can hold. Advertise brings more customers. The cashier checks shoppers out faster. Auto-Bank sends stand sales straight to your purse.
- Settings has mute and Reset Farm. Reset asks for a second tap.

The first drag or key press unlocks sound. Mute keeps that choice in the save.

## Economy

Sell prices are coins per item. Growth is the time from a fresh pluck back to ripe.

| Good | Grows or is made | Sells for | Notes |
| --- | --- | --- | --- |
| Hay | 4.0s | 3 | Also feeds chickens and cows |
| Corn | 6.5s | 5 | Also feeds chickens |
| Flowers | 8.0s | 8 | |
| Berries | 5.5s | 6 | |
| Eggs | 6.0s after 1 hay or corn | 10 | Three chickens in the coop |
| Milk | 9.0s after 2 hay | 16 | Two cows |

| Plot | Cost | What opens |
| --- | --- | --- |
| Hay field | free | 4 hay patches, the stand, and 4 loose coins |
| Corn patch | 36 | 6 corn stalks |
| Chicken coop | 80 | 3 chickens and a feeder |
| Flower garden | 140 | 4 flower beds |
| Berry row | 240 | 4 berry bushes |
| Cow pasture | 420 | 2 cows and a trough |

Pads take 20 coins a second while you stand on them, and they never charge past the price.

| Upgrade | Levels | Effect | Costs |
| --- | --- | --- | --- |
| Pockets | 6 | Carry 5, then 8, 12, 16, 22, 30 | 20, 50, 110, 200, 360 |
| Boots | 5 | Move speed 3.5, then 4.2, 5.0, 5.9, 6.9 | 15, 40, 90, 180 |
| Quick hands | 5 | Seconds between plucks 0.22, then 0.16, 0.12, 0.09, 0.06 | 25, 60, 130, 240 |
| Long reach | 4 | Harvest radius 0.95, then 1.3, 1.7, 2.15 | 30, 80, 170 |
| Farmhands | 4 | 0, then 1, 2, or 3 helpers | 70, 180, 400 |
| Hustle | 4 | Helper speed ×1, ×1.35, ×1.7, ×2.1 | 50, 120, 250 |
| Cashier | 4 | Checkout wait 0.30s, then 0.22, 0.16, 0.12. A clerk stands behind the counter | 90, 160, 300 |
| Stand Storage | 4 | Stand holds 200, then 400, 600, 800, 1,000 | 120, 260, 480, 820 |
| Auto-Bank | 1 | Stand sales bank themselves and leftover stand coins are swept in | 280 |
| Advertise | 10 | Customers every 2.05s down to 0.54s. Shopper cap 2 up to 12 | 45 … 1,200 |

Hustle can be bought only after the first farmhand. Each farmhand carries 8 goods and walks at 2.45 times the hustle multiplier. Customers stay on the road in front of the stand. Each shopper takes 1 of every product type currently stocked. When fewer than 5 types are on the stand, the basket fills from remaining stock until it holds 5 items, or until the stand is empty. The whole basket pays out as one sale.

**Double the Farm** unlocks only after every base plot and pen is open, every upgrade is maxed, and the bank holds 10,000 coins. It doubles the yard to the north and starts a fresh run on that larger map: coins return to 0 with the four starter coins, upgrades reset, only the south hay field stays open, and the six north plots wait behind higher-priced pads. Farmhands work a north plot only after it is unlocked. Reset Farm restores the original yard.

| North plot | Cost |
| --- | --- |
| North hay field | 520 |
| North corn patch | 680 |
| North chicken coop | 840 |
| North flower garden | 1,020 |
| North berry row | 1,240 |
| North cow pasture | 1,500 |

Once the farm is doubled and all 12 plots are open, **Act 3: Bakery & Delivery Dock** unlocks. A winner banner now waits for the **Grand Harvest Festival**.

## Act 3: Bakery and Delivery Truck

The Bakery sits east of the stand. Buy it from the shop or its pad for 2,500 coins. Cornbread unlocks with the building. Walk up to the bakery to bake, or hire bakers. Baked goods sit on the Display Case and sell to walk-up customers for about 2.5–3× the raw ingredients.

| Recipe | Ingredients | Sells for | Unlock |
| --- | --- | --- | --- |
| Cornbread | 2 corn + 1 egg | 55 | Comes with the Bakery |
| Berry Tart | 2 berry + 1 egg | 62 | 900 |
| Sweet Custard | 1 egg + 1 milk | 74 | 1,600 |
| Country Pie | 2 berry + 1 egg + 1 milk | 108 | 2,600 |
| Harvest Feast | 2 corn + 2 berry + 1 flower + 1 egg + 1 milk | 158 | 4,200 |

The shop is split into **Farm**, **Bakery**, and **Truck** tabs.

| Bakery upgrade | Levels | Effect | Costs |
| --- | --- | --- | --- |
| Bakers | 3 | 0, then 1, 2, or 3 bakers | 700, 1,500, 2,800 |
| Oven Speed | 4 | Bake time 8.0s down to 2.2s | 640 … 3,600 |
| Batch Size | 2 | 1, then 2, then 3 goods per bake | 1,100, 2,400 |
| Display Case | 3 | Case holds 10, then 18, 28, 40 | 800, 1,600, 2,800 |

The Loading Dock sits west of the stand, off the customer queue. Buy it for 3,000 coins. A delivery truck then parks with a timed wholesale order for unlocked crops and unlocked recipes. Stand on the dock, or let bakers load it. Filling the order pays a bulk bonus, plus an Express Bonus if the timer is still running.

| Truck upgrade | Levels | Effect | Costs |
| --- | --- | --- | --- |
| Truck Size | 3 | 2, then 3, 4, 5 item lines | 900, 1,800, 3,200 |
| Arrival Speed | 4 | Cooldown 42s down to 10s | 760 … 4,000 |
| Express Bonus | 4 | Express multiplier 1.25 up to 2.15 | 820 … 4,400 |

**Grand Harvest Festival** costs 25,000 coins and unlocks after the Bakery, every recipe, the Loading Dock, all 12 plots, and every farm, bakery, and truck upgrade is maxed. Buying it shows the winner banner, confetti, and fanfare.

The visible stack on the farmer's back shows up to 16 items. The pocket counter shows the full count.

## Run locally

Node 20 or newer.

```bash
npm install
npm run dev
```

Vite prints a local URL. On a phone on the same network, use the Network URL (`npm run dev` binds to the host).

```bash
npm test          # economy, progression, and save/load checks
npm run build     # typecheck, run those checks, write dist/
npm run preview   # serve dist/
```

`npm test` drives the farm simulation headless. It does not open a window. The same checks run again inside `npm run build`.

## Save

The save key is `pluckandpocket.save.v1`. It stores coins, the stack, crop growth, animal feed, plot payments, upgrades, helper positions, loose coins, whether the farmer has already walked, mute, whether the farm has been doubled, each north plot's unlock progress, Act 3 bakery/dock/truck progress, and whether the Grand Harvest Festival has been held. Older saves that lack the new upgrade fields, `farmDoubled`, `won`, or Act 3 fields still load: missing upgrades start at 0, the farm stays the original size, bakery and truck progress stay locked, and a win is not invented. An older doubled save that already opened all 12 plots keeps those plots open and can play Act 3. An older save that stored `won: true` from the Act 2 milestone is treated as Act 2 complete, not as the new festival finale. A broken file or a different version starts a new farm. Coins still in the air are saved where they landed. Reset Farm deletes the key.

## Deploy on Vercel

The app is a static Vite build. No environment variables. [Lobshot](https://github.com/cloudguyus/Lobshot) uses the same shape: import the GitHub repo, and [`vercel.json`](vercel.json) sets the Vite build.

1. Merge this branch to `main`.
2. In the Vercel team CloudGuyUS, import `cloudguyus/PluckAndPocket`.
3. Framework preset: **Vite**. Root directory: the repository root.
4. Build command: `npm run build`. Output directory: `dist`. [`vercel.json`](vercel.json) sets both.
5. Deploy. Production can follow `main` the same way Lobshot follows `main` to [lobshot.vercel.app](https://lobshot.vercel.app).

`vite.config.ts` uses `base: './'`, so the built files also load from a nested path or from a later Capacitor web view.

## iPhone Safari and home screen

- The yard is built for a tall portrait phone. The camera sits at an angle above the farmer.
- The page uses `100dvh`, `viewport-fit=cover`, and `touch-action: none`, and the HUD pads for the safe area.
- `manifest.webmanifest`, `theme-color`, `apple-mobile-web-app-capable`, the related Apple meta tags, and the apple touch icon are included, so Safari’s Share sheet can **Add to Home Screen**. The installed icon opens PluckAndPocket full screen.
- The renderer caps the pixel ratio (1.5 on coarse pointers) and uses a 512px shadow map on touch screens.
- The HUD is created once. A frame only changes a label when its text changed.
- If WebGL is missing, the page shows a short message instead of a blank canvas.
- There is no service worker, so the first load still needs a network and an update cannot get stuck in an old cache.

## Layout

```
index.html              PWA metadata and the canvas shell
src/game/economy.ts     prices, timings, upgrades
src/game/bakery.ts      Act 3 recipes, bakery, and truck curves
src/game/bakerySim.ts   baking, bakers, and delivery truck
src/game/layout.ts      yard coordinates
src/game/sim.ts         movement, growth, sales, helpers
src/game/storage.ts     localStorage save
src/game/world.ts       Three.js yard
src/game/input.ts       floating thumbstick
src/game/hud.ts         coins, upgrades, settings
src/game/audio.ts       synthesized effects
public/                 manifest and icons
scripts/simulate.ts     economy and save checks
vercel.json             static build settings
```

## Limits

- This repo was checked in desktop Chrome, including a tall window, not on a physical iPhone.
- The visible backpack shows the top 16 carried items. The counter is the full stack.
- Farmhands walk around the stand, the coop, the scarecrow, the bakery, and the dock. If a path stays blocked they step aside and take another job. They do not pick up coins. Until Auto-Bank is bought, you still walk stand coins home, which is the pocket part of the game.
- Bakers use the same obstacle avoidance around the bakery, stand, and dock.
