# Windward · Merchants of the Caribbean

A browser sailing and trading game in the spirit of Port Royale, set in the Caribbean of 1665.
Sail between eight ports, buy goods where they are made, sell them where they are wanted, and grow your fortune.
The chart is shaped like the real Caribbean: Cuba, Jamaica, Hispaniola, Puerto Rico, the Bahamas, the Lesser Antilles and the Spanish Main coast, each port standing in its real city with its own town.

Play in the browser on iPhone (Safari) or on a desktop. No installs, no libraries, no external assets.
Every picture is drawn with canvas / CSS / SVG, and every sound is made with the Web Audio API.

## Play

Open the GitHub Pages link for this repository (root `index.html`).

## How to play

- **Phone:** tap the sea or a port to set a course. Tap a port to sail to its pier. Drag to steer. Tap **Half sail** to slow down. When you are near a pier, tap **Trade at ...**.
- **Desktop:** click the sea or a port to set a course. Arrow keys or A / D turn the ship. W / S set full or half sail. Press E near a port to trade.
- The compass shows the wind. A fair wind fills the sails; a headwind slows you down.
- Fifteen goods in five types: Essential, Raw, Finished, Colonial and Import. Each port **produces** some goods cheaply and **wants** others. Buying raises the price; selling lowers it.
- The trade window works like Port Royale 2: press a goods type to filter the list, pick a **trade size** (1, 10, 50 or Max), then press **Sell** on the left or **Buy** on the right. Town stock turns red when a good is scarce.
- The market keeps a price tracker: it shows the **average price you paid** for each good in your hold. Buying more at a new price blends the average. Selling all of a good clears the record.
- Prices shift every day, and tavern news brings sudden shortages and gluts.
- The **Prices & Trade** tab holds buying and selling and shows the last price you saw in each port, with an arrow when it rose or fell since your last look. Tap a good's row to open its trade card.
- Press the **Tavern** button in port for the tavern keeper's delivery contracts and for your crew, morale, rumors and officers. Accept a contract, bring the goods to the right port before the days run out, and press **Deliver** for the reward.
- Hire crew to sail faster and repair your hull after scraping reefs.
- Buy ship upgrades in the **Ship & Crew** tab: a bigger hold, more guns, a stronger hull or better sails.
- Press the **map button** (or tap the **mini map**) to open the **Sea Chart**. Drag to move it, pinch or use + / − to zoom, and tap clear water to set a navigation mark. The ship sails to the mark, goes around islands in the way, and a coral flag and line show the way. Clouds cover the water you have not sailed yet. On desktop, press C to open the chart.
- Press **Ship** at the bottom of the screen (or V on desktop) to see all details of your ship at any time: hull, crew, gold, cargo, sails, wind, speed, cannons and upgrades. In port, press the ship button in the market header.
- Pirates roam the open sea after your first days at sea. They keep away from port waters.
  When a pirate chases you, keep full sail to outrun it, or run for a port. If it catches you, choose to fight, flee or pay.
- **Fight** starts a real sea battle. Press **Fire** (or Space) to fire your broadside; the crew aims the guns for you. If the enemy is out of range or not on your beam, the crew takes the helm, closes in or turns, and fires when the guns are ready. A pale arc on the sea shows where your guns reach, and a ring marks the enemy when she is in your broadside. Tap **Fire** again while the guns reload (the button fills up as they load) and the shot fires on its own when ready. Drag or use the arrow keys to take the helm by hand. More guns and a strong crew hit harder. Sink her for loot. If your hull gets low, the fight is lost. Press **Flee** in the battle bar to break off.
- Progress saves by itself in this browser (localStorage). Use the menu to save or start again.

## Files

| File | Purpose |
| --- | --- |
| `index.html` | Page shell, HUD, title, market, battle bar, ship and help screens |
| `style.css` | Pirate-era look, phone-first responsive layout |
| `features.css` | Styles for the trade window, goods types, trade size bar, Tavern, Prices, ship upgrade, Sea Chart and Ship screens, the mini map and the battle bar |
| `js/config.js` | Goods (15, in five types), ports, nations and balance numbers |
| `js/geo.js` | Real outlines of the Caribbean islands and mainland coast, and the real place of each port city |
| `js/utils.js` | Math, seeded random, dates, wind |
| `js/audio.js` | Web Audio sound effects and sea ambience |
| `js/world.js` | Islands built from the real coast outlines, collision, pier and town positions, island drawing cache |
| `js/economy.js` | Supply, demand, prices, daily market drift, news, scarce goods, last known prices |
| `js/ship.js` | Sailing, wind, cargo, coast collision, average price paid tracker |
| `js/pirates.js` | Pirate ships, chase logic, encounter results |
| `js/battle.js` | Naval battles: aimed broadside fire, crew helm (close in or turn to fire), reload and queued shots, enemy sailing, loot, loss and break off |
| `js/shipmenu.js` | Your Ship screen with every detail of the ship, including average paid for cargo |
| `js/upgrades.js` | Ship upgrades and their prices and effects |
| `js/contracts.js` | Tavern delivery contracts, rewards and deadlines |
| `js/chart.js` | Port hits on the chart and sea routes that go around islands (grid search, then straight legs) |
| `js/fog.js` | Chart fog: clouds over water the ship has not sailed near yet |
| `js/seamap.js` | Sea Chart screen: pan, zoom, navigation marks |
| `js/minimap.js` | HUD mini map with islands, clouds, the ship and the mark |
| `js/actions.js` | Market actions for contracts and upgrades |
| `js/camera.js` | Follow camera, battle framing and ship wake |
| `js/save.js` | Save and load with localStorage |
| `js/input.js` | Touch, mouse and keyboard input |
| `js/render.js` | Canvas rendering of sea, islands, towns on the islands, ports, ship and battle gun arcs |
| `js/ui.js` | HUD, screens, trade window (goods types, trade size, Sell/Buy, paid average) and price notes |
| `js/main.js` | Game flow, trading, and main loop |
