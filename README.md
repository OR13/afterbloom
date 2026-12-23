# Afterbloom

[Watch the colony](https://or13.github.io/afterbloom/)

A robot wakes up on a derelict ocean platform. Empty stores. Drifting trash. No orders.

Hover or tap a robot, building, road, deck, heap or floating object to inspect it. Resource inventory is hidden; inspection reveals condition and what equipment is needed. Inspection and camera movement never steer the colony. Use the map zoom controls or mouse wheel/pinch to explore, and drag to pan. Press **Restart** twice within 3.5 seconds to replace the world.

## The waste cycle and industrial evolution

Every seed starts with a connected but differently shaped island. Robots estimate intercepts from the current, route travel times and their own condition. A late robot loses its catch. Floating debris gives no information about its contents until it is sorted at the relay.

Salvage belongs to different material families. Loose wreckage may immediately yield metal, plastic or acid; compacted scrap needs a shredder, fused material needs an acid bath, and mixed laminates can require both (in either order). Crusted glass needs a separator and can require preliminary shredding or an acid pass. Unprocessed loads form real heaps, obstruct travel, and retain their remaining processing stages; once the required equipment is reachable, robots recover them.

The colony uses six resources: metal, plastic, acid, glass, alloy and circuits. Glass is recovered through processing. The alloy works and circuit press turn earlier materials into intermediate products. Later structures require increasingly layered recipes; for example, the control spire and tide station require glass, alloy and circuits rather than just the three base resources. Stock remains simulation state, not a player-facing counter.

Robots build actual shoreline plates for new worksites and use existing available sites; they lay road lanes that speed travel. They use surplus resources to extend the island or, when necessary, construct new worksites. Blocked roads and failed deck alter routing; incomplete sites can be finished by another unit. The colony has an 80-tile limit and continues replacing redundant equipment when it cannot expand further.

A colony with no viable route to shore and no way to recover gets stranded. The last scene stays available for inspection until restart. A quiet stretch of water alone never ends a run.

## Development

Open index.html or run `python3 -m http.server 8080 --bind 127.0.0.1`. GitHub Pages serves main from the repository root. Saves stay in this browser and origin. The waste simulation uses a separate save from earlier versions.

- src/sim.js runs the seeded simulation, routing and decisions.
- src/game.js draws the colony, connected roads, rock foundations, industrial equipment, salvage and pixel instruments.
- src/architecture.js translates each seeded shell into high-density isometric architectural parts, including roof equipment and process-specific structures.
- src/train.py fits a small radial-basis image model to original industrial studies. Run from the repository root with Pillow and NumPy to regenerate src/model.js. The model interpolates sprites with WebGL 2 or CPU. Colony behavior is rule-based.
- With Chrome and Playwright installed, run `node tests/play.cjs` or supply the deployment URL. It tests pointer and touch inspection, unresolved cargo, a quiet tide, blocked routes, recovery, stranding, save and restart.

## Sector artwork

Every sector has an independent visual seed. The local model generates shell profiles; the architecture renderer uses them to vary proportions, materials and geometry. Buildings are made of isometric parts drawn at triple logical sprite density. Initial rock foundations and later steel-pile extensions share the same walkable simulation plane. Connected recessed roads and machine loading pads have matching shared edges. Warm task lights, utility spans, angled rain, surf and weathered roof equipment give the settlement visual depth without changing the gameplay. Functions can recur. Each building gets a call sign and the generator checks its rendered outline and pixels against the entire sector history, including retired structures. Floor panels have distinct seeded markings, including those added later; road surfaces and shore construction have their own visual details. Robots draw from a set of chassis without replacement and get individual names, visors, colors and movement details.

Earlier waste saves keep their simulation state and receive designs on first load. A restart creates a fresh sector palette, crew, industrial silhouettes, oil slicks and sunken wreckage. Rendering never consumes simulation randomness.

Run `node tests/roads.cjs` to verify all road connection masks and continuous factory landings. Run `node tests/designs.cjs` to check replacement history, robot and deck variation, older save migration and reload stability in Chrome with WebGL and CPU rendering.

## Corrosion and survival

Robots, machines, and deck panels wear with simulated time. Working robots wear
faster; low condition reduces travel speed, interception tolerance, and work
rate. Machinery gradually loses its bonus and eventually goes offline; worn
deck slows travel and a failed tile blocks routes. Rust, cracks, darkened
machinery, and changing robot visors show the same condition as inspection.

A working signal mill can fabricate replacement units from two metal and one
plastic when the crew is short or aging. A survivor can restore a critically
worn deck for one metal and an aging machine for an additional plastic.
Failed robots stop immediately, release their reservations, and remain visible
until replaced. If the last robot fails, the colony is extinct: simulation
stops, the last scene remains inspectable, and only an intentional restart
begins a new sector. Existing saves receive full starting condition on upgrade;
wear and extinction persist thereafter.

Run `node tests/wear.cjs` alongside the play and design tests to check wear,
replacement, failed routes, terminal extinction, migration and reload.

## Playtest loop

Run `node tests/progression.cjs` for six bounded, untouched seeded colonies in a real browser, including consistent replay of the same seed. It records initial topology, completed additions and roads, first replacement and advanced factory, recovered heaps and terminal reason without changing a player's saved world. Run `node tests/economy.cjs` for exact material accounting, multi-stage recovery, concurrent reservations, legacy migration, and longer advanced-factory replays. Run `node tests/visuals.cjs` for desktop, 390-pixel and 320-pixel map controls, zoom, touch and generated equipment. These are small regression samples, not statistical claims about survival rates.
