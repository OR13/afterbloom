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
