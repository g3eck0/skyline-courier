# Night Shift

**[Play it in your browser](https://g3eck0.github.io/skyline-courier/)**

An incremental delivery-company game in a clean sci-fi port city. **This is a test build**. You start alone in a garage: accept a contract, watch it get dumped on your floor, choose what a courier should take and send it off. Later come lifting gear, trolleys, staff who work shifts, your own vehicles, a rack warehouse with goods lifts, standing orders for each dock and two office floors.

Everything is in one self-contained file, `index.html`, which also opens straight from disk. On Android, open the link in Chrome and choose ⋮ > Add to Home screen > Install to get it as an app (`manifest.webmanifest`). It needs WebGL 2. Designed for a 1080p landscape screen with mouse, keyboard, gamepad or touch. "How it works" in the menu covers the rules and controls. Progress is kept in the browser's local storage, and in Supabase once that is set up.

## Design

### The way of a box

    floor -> lift up -> racks -> lift down -> vehicle

1. **Floor.** A signed contract is dumped here. Sorters scan every box, closest first and whichever contract it's from, and carry it to the floor bay of the dock whose vehicle wants it, to the same-day area behind the lifts if it's due before the next 18:00 and has no vehicle, or else to the lift up.
2. **Lift up.** Warehouse workers take boxes off the belt upstairs and rack them by zone, heavy ones on the bottom shelf.
3. **Lift down.** Once a vehicle has an order, loaders fetch its boxes from the racks, or straight off the lift up, and send them down.
4. **Vehicle.** Loaders carry them aboard, or put them on the floor bay in front of the dock until a vehicle is there. Leftovers go back up only if the next order doesn't want them. With nothing ordered, loaders start a load on the back row of each free bay: up to three light boxes for one zone, due soonest first, that fit the dock's standing order.

Sorters take the closest box, as only the scanner tells them what it is. In every other job the crew takes the box that is due soonest first. There are shortcuts. A box that a waiting vehicle has asked for skips the racks, and so does one that finds them full. With a sorter on the crew, loaders load from the floor bays and the same-day area first, and only fetch from the floor when there's nothing else to load. Priority boxes are 2-hour rushes, anything that's late, and anything due within 6 hours that isn't on a vehicle's list, so a vehicle waiting for priority boxes takes it in time. They never go to the racks: one with no vehicle yet waits on a dock's floor bay, at an empty dock if there is one, or in the same-day area when those are full. The Garage has no racks, so everything goes straight from the floor. Drones land on the roof, so a loader takes their boxes up from the rack floor.

### Goods lifts

- The two lifts stand side by side in the middle of the building: the lift up on the side of the drop zone, with its belt running to the back, the lift down on the side of the docks, with its belt running to the front. The crew's lift is in the back wall.
- Each lift has a belt on both floors. A belt is two wide and three rows long, so it holds 6 small boxes. Longer belts (Gear, or the lift's own panel) add a row at a time, up to seven. A crate takes 2 places, freight takes 4.
- Each belt is worked from its outer side, as the other lift is in the way on the inside. Light boxes are put down on the near half and the belt moves them over to the far half. At the other end they come back to the near half as soon as there is room. Crates and freight go on and off at the end of the belt.
- The lift carries two rows (4 places) a trip. It leaves when full, or a moment after the last box was put on.
- At the far end boxes roll out one by one as soon as there is room. A box left on the belt only holds up the one behind it in its row.
- At most 10 places' worth of boxes can be on, in or on the way to one lift (`FLOW` in `src/sim.js`), and 2 more for each extra row. That much always finds room, so the crew can't all get stuck at one end with a box in hand.
- People carrying a box get a place on the belt when they arrive, first come, first served. Heavy boxes get theirs just before they are picked up.

### Contracts

| Service | Due | Pay | |
|---|---|---|---|
| Standard, 1–3 days | closing time three days on | 0.7x | the most common |
| Next day | closing time tomorrow | 0.85x | |
| Same day | closing time today, or tomorrow if signed late in the day | 1.1x | tips for speed |
| 2-hour rush | two hours | 1.7x | biggest tips, half pay if late |

Cold and illegal goods, crates and freight are variations on these. Fixed-term contracts bring a batch every day. The Contracts page has a second list, Current: every signed contract with where its boxes are, and a button to put them on a vehicle that's at a dock or on one hired for it. As soon as a box can't be there on time any more the way things are planned, a message says so and why. The reason stays under the contract and with the box.

With a manager and an automation operator both at work, a box that is late and still in the building becomes management's problem. A warning says so, and the manager walks over to the automation desk and signs nothing until late boxes are delivered. There every late box gets a way out: a vehicle at a dock with room for it, else one hired for them, else room is made in one at a dock by having boxes that can wait taken off again. Everyone moves late boxes first, whatever their job, nothing else is put on that vehicle, and it's sent as soon as they're aboard.

A manager who is allowed to sign contracts signs nothing while any box is late, and illegal goods only if the player allows that too (off by default). The player still can.

### The day

- A day lasts 24 minutes of play. The delivery window, when people can receive boxes, is 06:00 to 18:00. A vehicle loaded outside it can be told to leave at 6am by itself, and hired vehicles arrive at any hour, so they can be loaded overnight.
- Time can run faster at any hour: up to 3x in the Garage, 5x from the Shopfront and 10x from the Depot. An ambush or a police scan runs at normal speed.
- The crew works from 05:00 to 17:00, then rides the lift down and walks home. The night shift works from 17:00 to 05:00. Drivers work the delivery window, 06:00 to 18:00, and finish a round that's still out. Sales, management and the automation desk count only while someone on that shift does them. Without a night shift only the player's character works at night, and automation stops. Payday is every 6 hours.
- Crew with nothing to do rest in the lounge, if there is one. It holds 3, so most of the crew stays close to the work, and is always beside the office, where the crew's lift stops. Now and then one steps out to the corner for a vape.

### Crew and gear

Sorters, warehouse workers, loaders, drivers, mechanics, an operator for the automation desk, sales reps and a manager. Idle people help out elsewhere, except loaders: they don't sort or fill racks, but get the next loads ready. The player can take on a job or do whatever needs doing.

Two parcels can be carried by hand, one on top of the other. Trolleys take six light boxes and are used for three or more. Whoever is sorting, racking, picking or loading pushes one along, puts each box on and takes it off by hand, and brings it back to its place. They ride the crew's lift with their user, to load drones on the roof, or between the garage and the racks when a goods lift is full. People on foot who meet both step aside a little and walk on. Crates need the grav-clamp and freight needs the freight rig. The first of each comes with one for either floor. After that they're bought one at a time, up to three of each on a floor.

Each shift has room for everyone its jobs can take: 15 by day at the Shopfront and 21 at the Depot. If a vehicle of yours still has nobody to drive it after you buy it or hire someone, the next driver applies right away instead of at payday.

The night shift is a second crew in violet and green, with the same jobs except driving, the same number of places for each and the same skills as the day crew. They come in at 17:00 and leave at 05:00, for the same pay. The night shift also likes to ride empty trolleys, high five in passing and dance when there's nothing to do.

### Vehicles and orders

- An order says what to load (rush only, due today, or everything) and for which zones. The player picks the load first, then compares vehicles. Load until full takes what was picked first, then any box that comes in, and is there for a dock's automation too.
- The Map button shows the city street by street and where every vehicle on the road is, its stops still to make, and what time it's back.
- Bikes and vans can be hired from the start, androids once the agency is bought. Drones can only be bought, and need servicing by a mechanic from the workshop. Your own carry the company's name, hired ones the hire firm's. After the last drop your own come home, and hired ones go back to Comet Hire, a few streets away.
- The yard has six docks, the last three from the Depot on. One always stays free for hired vehicles. You choose in Fleet where each of your own lives. Picking a dock that's taken swaps the two. You can hire for any dock that's empty, also while its own vehicle is out. If yours is back first, it waits on the street.
- The automation desk gives each dock a standing order. You set it up in the dock's own menu, and the Automation page opens that same menu. While it's on, the choices there are the standing order, and a change also goes for whatever is being loaded. With a standing order on and no operator on this shift, a warning stays on screen, unless you hold the desk yourself. The desk sends a vehicle as soon as any of the rules you ticked is true: it's full, a box would be late, all is loaded, or it's a set time. Your own vehicles get boxes first. It can hire for a dock that's free, always or only while your own are all out or can't take anything (no driver, grounded, no order, or nothing here for it), and then takes whatever leaves the fewest boxes late and delivers soonest. Cost only decides between equals. It hires for a single box by day, and at night waits until enough is there. Boxes are kept for one of yours that's out only if it's back within 30 minutes, or if nothing else could take them. A dock where one of yours lives is lent to a hired vehicle when yours is out for more than another 30 minutes. If yours is back first, it waits in one of three spaces on the street.

### Growing

Garage, then Shopfront (racks, both lifts and one warehouse worker), then Depot, which should take about three hours to reach. Docks, drone pads, office floors, racks, trolleys and longer belts are bought one at a time. An office floor has six units. A second server room, lounge or workshop adds half as much as the first.

Planned: bots at the Depot that can replace warehouse workers and loaders, and need maintenance the way drones do.

## Working on it

    npm install
    npm run build    # src/ + assets/ -> index.html, stamped bottom left with the version from package.json and the build time
    npm test         # rules, balance, and a check that no worker's body passes through a box

- `src/sim.js`: all the rules and tuning numbers, with no graphics code
- `src/layout.js`, `src/nav.js`: floor plan and path finding. Sizes and places in `layout.js` must match `tools/build_assets.py`: change both, then rebuild the models
- `src/city.js`: the blocks and streets of the map, and the way through them
- `src/body.js`, `src/worker.js`: how people stand, walk, lift and carry
- `src/stage.js`, `src/street.js`: everything on screen, kept in step with the rules
- `src/gfx.js`, `src/fx.js`, `src/decals.js`, `src/camera.js`: rendering, particles, signs, camera
- `src/ui.js`, `src/main.js`, `src/audio.js`: panels, input, sound (rain and thunder are recordings, see `assets/CREDITS.md`)

URL parameters: `?gfx=0` to `?gfx=2` force a quality level, `?fresh` ignores the saved game.

## Cloud saves

Run `supabase/schema.sql` in the Supabase SQL editor, then put the project URL and the publishable (anon) key in `src/config.js` and build. Never put the service_role or secret key there. With both left empty the game saves on the device only.

## Art

Models and baked light are generated in Blender 4.2:

    blender -b --factory-startup -P tools/textures.py -- TEXTURE_DIR assets
    blender -b --factory-startup -P tools/build_assets.py -- assets          # slow; add "quick" for a draft

The app icon is the van in front of the city, rendered from `assets/world.glb` by `node tools/icon.mjs`.

Surface scans are from [ambientCG](https://ambientcg.com), all CC0: Asphalt031, Cardboard004, Concrete034, Concrete046, Concrete048, CorrugatedSteel007A, CorrugatedSteel009, Fabric061, Leather037, Metal009, PaintedMetal002, Plastic004. Fonts: Michroma and Saira, both SIL Open Font License.

The game that used to live here, Skyline Courier, is in the git history up to commit 4da7857.
