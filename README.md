# Afterbloom

[Watch the colony](https://or13.github.io/afterbloom/)

A robot wakes up on a derelict ocean platform. Empty stores. Drifting trash. No orders.

Hover or tap a robot, building, deck, heap, floating object or inventory icon to inspect it. Inspection never steers the colony. Press **Restart** twice within 3.5 seconds to replace the world.

## The waste cycle

A robot chooses an interception point from the current, its speed and the open routes to shore. A late robot loses its catch. The shape of the junk says nothing about its contents. Only processing can yield metal, plastic or acid.

Loads the relay cannot process become heaps on empty deck tiles. Robots must walk around them. Compacted waste needs a shredder. Fused waste needs an acid bath. Once the right machine is reachable, robots collect the backlog from neighboring tiles and carry it to the machine for another pass.

A colony with no viable route to shore and no way to recover gets stranded. The last scene stays available for inspection until restart. A quiet stretch of water alone never ends a run.

Docks improve retrieval. Furnaces convert spare plastic into metal. Signal mills add robots and improve targeting. Dormitories boost travel and allow the reverse conversion. Spires speed construction. At 56 tiles the colony replaces duplicate structures.

## Development

Open index.html or run `python3 -m http.server 8080 --bind 127.0.0.1`. GitHub Pages serves main from the repository root. Saves stay in this browser and origin. The waste simulation uses a separate save from earlier versions.

- src/sim.js runs the seeded simulation, routing and decisions.
- src/game.js draws the colony, industrial equipment, junk and pixel instruments.
- src/train.py fits a small radial-basis image model to original industrial studies. Run from the repository root with Pillow and NumPy to regenerate src/model.js. The model interpolates sprites with WebGL 2 or CPU. Colony behavior is rule-based.
- With Chrome and Playwright installed, run `node tests/play.cjs` or supply the deployment URL. It tests pointer and touch inspection, unresolved cargo, a quiet tide, blocked routes, recovery, stranding, save and restart.

## Sector artwork

Every sector has an independent visual seed. The local model generates simple industrial shells. A separate seeded pass chooses proportions, materials, roof equipment and lighting. Functions can recur. Each building gets a call sign and the generator checks its rendered outline and pixels against the entire sector history, including retired structures. The twelve initial floor panels have distinct markings. Robots draw from a set of chassis without replacement and get individual names, visors, colors and movement details.

Earlier waste saves keep their simulation state and receive designs on first load. A restart creates a fresh sector palette, crew, industrial silhouettes, oil slicks and sunken wreckage. Rendering never consumes simulation randomness.

Run `node tests/designs.cjs` to check replacement history, robot and deck variation, older save migration and reload stability in Chrome with WebGL and CPU rendering.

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
