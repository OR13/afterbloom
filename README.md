# Afterbloom

[Drive a recovery robot (v1)](https://or13.github.io/afterbloom/v1/) · [Watch the original colony (v0)](https://or13.github.io/afterbloom/v0/)

A robot wakes up on a bleak, derelict ocean island. Empty stores. Wreckage washed ashore. No orders. The colony must scavenge, grow and survive its own decay.

**V1** is a playable Three.js perspective on the same evolving island. Drive with WASD or arrow keys, drag to look (or click for mouse lock), use E to work at an accessible salvage or hazard site, Tab to resume autonomous work, and V to switch sensor and chase views. Touch controls offer a drive pad, drag-to-look, ACT, and AUTO; double-tap the view to switch sensor/chase cameras. Auto mode hides all other controls and follows the robot. R, right-clicking empty background, or holding empty background for 700ms reveals the restart icon; press twice within 3.5 seconds. The weather, depth-aware fog, physical island relief, persistent articulated wildlife, wet industrial surfaces, ocean, sensor effects and real structures respond to the same evolving world. V1 uses a separate browser save.

**V0** is the original self-playing colony. Hover or tap a robot, building, road, deck, heap, utility or beached wreckage to inspect it. Resource inventory is hidden; inspection reveals condition and what equipment is needed. Inspection and camera movement never steer the colony. The scene has no persistent text or zoom buttons. Use mouse wheel, touch pinch, or the plus/minus keys to zoom, and drag to pan (0 resets the camera). Hold empty ocean on touch, right-click empty ocean, or press R to reveal the restart icon temporarily. After extinction or stranding the icon is always available. Activate it twice within 3.5 seconds to replace the world. Screen readers retain the colony status; inspection labels remain contextual.

## The waste cycle and industrial evolution

Every seed starts with 34–41 connected plates in a differently shaped island. Salvage washes onto the shore; robots plan a route to retrieve the beached objects and return them to the relay for sorting. A piece of salvage gives no information about its contents until it is sorted. Wreckage drifts in from offshore at a slower, continuous speed; the current, wind and exposure determine real beaching or escape. The larger floating population offsets the longer journeys without granting stock.

Salvage belongs to different material families. Loose wreckage may immediately yield metal, plastic or acid; compacted scrap needs a shredder, fused material needs an acid bath, and mixed laminates can require both (in either order). Crusted glass needs a separator and can require preliminary shredding or an acid pass. Unprocessed loads form real heaps, obstruct travel, and retain their remaining processing stages; once the required equipment is reachable, robots recover them.

The colony uses six resources: metal, plastic, acid, glass, alloy and circuits. Glass is recovered through processing. The alloy works and circuit press turn earlier materials into intermediate products. Later structures require increasingly layered recipes; for example, the control spire and tide station require glass, alloy and circuits rather than just the three base resources. Stock remains simulation state, not a player-facing counter.

Robots build actual shoreline plates for new worksites and use existing available sites; they lay road lanes that speed travel. Repeated completed footfalls also leave persistent worn strips along real traversed edges. These muddy trails locally flatten vegetation and collect smaller puddles; rain and storms gradually erase abandoned tracks. They are not free constructed roads and confer no stock bonus. In v1, actual travelled strips clear spent landfill and improve traction by up to 18%; autonomous routing favors those same reciprocal edges, while paved roads remain faster. V0 retains its original traffic behavior. They use surplus resources to extend the island or, when necessary, construct new worksites. Blocked roads and failed deck alter routing; incomplete sites can be finished by another unit. The colony has a 120-tile limit and continues replacing redundant equipment when it cannot expand further.

A colony with no viable route to shore and no way to recover gets stranded. The last scene stays available for inspection until restart. A quiet stretch of water alone never ends a run.

## Storms and survival hazards

Weather cycles between calm, rain and storms. Exposed shore plates, machines and
utilities can be damaged by storm surge. Trash can ignite, fire can spread to
neighboring surfaces and damage real machinery, contamination accumulates and
moves, and overgrowth consumes neglected ground. Robots can autonomously fight
fires, clear weeds, decontaminate and repair damaged infrastructure. These jobs
compete with gathering material and building the colony. The visual treatments
reflect actual state instead of decoration: surf beats the shore in storms,
fires emit smoke, pollution creates dark runoff and broken equipment loses its
working lights.

## Power and material infrastructure

Power is generated by wind turbines, solar arrays and wave generators. Solar output varies with the deterministic day cycle. Wave generators and supply hubs need a shore face, which further expansion must preserve. Power lines join
neighboring cells into a real network; lack of a connected supply or inadequate
generation can shut down equipment. Pipes carry an industrial utility supply from
a supply hub; buildings that require it cannot process material while disconnected.
The robot crew autonomously installs and repairs these networks using recovered metal for power lines and plastic for pipes. It interconnects separate generation networks and can build new generation to relieve brownouts. Worn or broken utility segments affect the actual simulation,
not just the artwork. The bootstrap relay and essential early recovery machinery
can operate independently so a damaged network does not automatically prevent
repair or recovery. Inspect a building or utility to see its condition and service
availability; inventory remains hidden.

## Development

Run `python3 -m http.server 8080 --bind 127.0.0.1` and visit http://127.0.0.1:8080/ for the latest playable version, [v1](https://or13.github.io/afterbloom/v1/). V1 requires HTTP and WebGL2; opening index.html as a file launches the original v0 instead. GitHub Pages serves main from the repository root. Each version lives in a distinct, self-contained directory, and prior version URLs remain playable; advance the root redirect and canonical/fallback links together only when a later version is ready. Existing saves stay in this browser and origin; the v0 migration retains its existing save key.

- v1/src/bridge.js connects the selected robot and manual driving to the original colony simulation; world.js builds real seeded Three.js geometry and weather.js renders the sea, weather and sensor post-processing. Three.js 0.183.2 is vendored under its MIT license. See v1/README.md for tests and controls.
- v0/src/sim.js runs the seeded simulation, routing and decisions.
- v0/src/game.js draws the colony, connected roads, rock foundations, industrial equipment, salvage and pixel instruments.
- v0/src/architecture.js translates each seeded shell into high-density isometric architectural parts, including roof equipment and process-specific structures.
- v0/src/train.py fits a small radial-basis image model to original industrial studies. Run from the repository root with Pillow and NumPy to regenerate v0/src/model.js. The model interpolates sprites with WebGL 2 or CPU. Colony behavior is rule-based.
- With Chrome and Playwright installed, run `node tests/play.cjs` or supply the deployment URL. It tests pointer and touch inspection, unresolved cargo, a quiet tide, blocked routes, recovery, stranding, save and restart.

## Sector artwork

Every sector has an independent visual seed. The local model generates shell profiles; the architecture renderer uses them to vary proportions, materials and geometry. Buildings use seeded isometric architecture and a deliberately gritty, pixelated raster style. Initial rock foundations and later steel-pile extensions share the same walkable simulation plane. Connected recessed roads and machine loading pads have matching shared edges. Warm task lights, visible functional power lines and pipes, angled rain, surf and weathered roof equipment give the settlement visual depth. Construction and maintenance are shown with welding sparks. Functions can recur. Each building gets a call sign and the generator checks its rendered outline and pixels against the entire sector history, including retired structures. Floor panels have distinct seeded markings, including those added later; road surfaces and shore construction have their own visual details. Robots draw from a set of chassis without replacement and get individual names, visors, colors and movement details.

Mixed drifting and beached wrecks are composed from seeded broken component
shapes (including damaged electronics, drums, twisted metal, tires and cables);
heap size responds to remaining loads. Original modular pixel-art sprite
sheets supply rusted machinery, CRTs, broken metal, ferns, vents, tanks,
conduits and industrial assemblies. Seeded composition and the existing
isometric shell determine placement, palette and silhouette, not a static
background. The two compact transparent 4×4 sheets use 48-pixel cells;
embedded copies keep file-based play independent of network requests.
Weathered dark soil and task lights separate the camp from the sea. Wildlife
uses its own persistent seeded world state and does not consume colony
randomness or mineral stock. Rats, birds and insects have real persistent
nests; detritus and prey feed them, robots scare them, hungry animals hunt,
and age, fire or starvation can kill them. New animals hatch at nests
rather than appearing at random; dead bodies decay in place. Local species
can go extinct. Population caps and saved ecological event history keep
the model bounded. A low-resolution world-locked lighting field darkens
unlit surfaces; live fixtures, robot lamps and fire provide local pools
of light, with wet-ground reflections and wind-blown smoke. Overcast daylight
and deep night follow a four-minute cycle tied to the saved colony age;
moving fog is thicker at twilight and in storms. During daytime, copper-
colored polluted haze and amber light reveal the map through the smog;
the accepted night palette is unchanged. Only a small seeded subset
of installed building lights can operate. Failed lights stay dark; insects
follow the same actual fixture selection.
Irregular rain-fed pools, moss, salt-stunted ferns and reeds, decomposing
litter and fragmented embedded debris vary with actual terrain and neglect;
operating lights reflect only in real puddle profiles.

Earlier waste saves keep their simulation state and receive designs on first load. A restart creates a fresh sector palette, crew, industrial silhouettes, oil slicks and sunken wreckage. Rendering never consumes simulation randomness.

Run `node tests/roads.cjs` to verify all road connection masks and continuous factory landings. Run `node tests/designs.cjs` to check replacement history, robot and deck variation, older save migration and reload stability in Chrome with WebGL and CPU rendering.

## Corrosion and survival

Robots, machines, utility segments and deck panels wear with simulated time. Working robots wear
faster; low condition reduces travel speed and work rate. Machinery gradually loses its bonus and eventually goes offline; worn
deck slows travel and a failed tile blocks routes. Rust, cracks, darkened
machinery, and changing robot visors show the same condition as inspection.

A working signal mill can fabricate replacement units from two metal and one
plastic when the crew is short or aging. A survivor can restore a critically
worn deck for one metal and an aging machine for an additional plastic.
Failed robots stop immediately, release their reservations, and remain visible
until replaced. New robot and machine failures leave a finite component on the
actual deck. Other robots can collect or push it to an accessible scrap heap,
combining several separately recoverable loads; a subsequent relay job recovers
one metal component per newly collapsed asset. A repaired frame cannot repeatedly
grant the same component. Interrupted transport drops the same bundle, and fires
can consume queued salvage rather than award inventory. Existing pre-revision
ruins do not create phantom rewards on reload. If the last robot fails, the colony is extinct: simulation
stops, the last scene remains inspectable, and only an intentional restart
begins a new sector. Existing saves retain their recorded condition and inventory;
wear and extinction persist thereafter.

Run `node tests/infrastructure.cjs` for utility dependency, recovery and shore salvage checks. Run `node tests/wear.cjs` alongside the play and design tests to check wear,
replacement, failed routes, terminal extinction, migration and reload. Run
`node tests/salvage.cjs` for collapse-to-heap labor, exclusive component custody,
finite yield, fire loss, and migration. `node tests/salvage-art.cjs` checks actual
kit variants, alpha picking and non-mutating rendering.
`node tests/wildlife.cjs` and `node tests/wildlife-art.cjs` exercise persistent
individuals and their rendered movement; `node tests/quay-art.cjs` checks
perspective-correct quay details at two scales and pans.
`node tests/night-light.cjs` verifies that switching a lamp or fire on affects
nearby surfaces without brightening faraway ones.
`node tests/traffic.cjs` checks completed cardinal traffic, decay and save
migration; `node tests/traffic-art.cjs` checks reciprocal visible tracks,
animated wet-ground profiles and conservative cached alpha rejection.

## Playtest loop

The bounded [candidate review workflow](tools/README.md) captures real gameplay before/after, runs seeded browser regression checks, and obtains two order-swapped Kimi reviews of the actual desktop and phone scenes. The reviewer is advisory; publication remains a separate verified decision.

Run `node tests/progression.cjs` for six bounded, untouched seeded colonies in a real browser, including consistent replay of the same seed. It records initial topology, completed additions and roads, first replacement and advanced factory, recovered heaps and terminal reason without changing a player's saved world. Run `node tests/economy.cjs` for exact material accounting, multi-stage recovery, concurrent reservations, legacy migration, and longer advanced-factory replays. Run `node tests/visuals.cjs` for desktop, 390-pixel and 320-pixel map controls, zoom, touch and generated equipment. These are small regression samples, not statistical claims about survival rates.

## Scarce drift

The sea starts with four floating salvage pieces. New debris is released at
an approximately 9–13-second interval, with a cap of eight floating pieces
and fewer coast-directed arrivals. Not every piece lands; many pass by.
Intrinsic drift speed is 0.24–0.36 grid units per second, with slower lateral
motion and weather-dependent acceleration. Older saves keep every existing
piece and its coordinates, claim and heading; only old intrinsic motion is
converted once. Supplies are deliberately harder to acquire; advanced
production may take substantially longer or never complete in a particular
sector. Robots can still recover finite collapse components and maintain
existing machinery; no passive material subsidy was added.

## Fire response

Nearby active fires can accumulate heat on a dry structure and spread;
there is no separate random building ignition. Uncontained building
fires can destroy machinery, leaving its actual
blocked, ruined footprint and a finite recoverable salvage component.
Urgent suppression work sends a robot to a real adjacent frontage; serious
building fires can interrupt an unladen salvage trip without consuming cargo.
The nozzle sprays the actual burning target only while the robot works,
and stops when the fire is extinguished. Burned ruins are distinguishable
from ordinary corrosion by buckled charred cladding, broken beams and brief
smoldering residue. Existing wear, paid maintenance, and recovery accounting
remain part of survival.

## Visibility and shoreline recovery

The final world-space visibility mask fades the visible sea into solid black
around the colony. It conceals all atmospheric effects, hidden off-map
flotsam and light, including rain and waves; hidden objects are not
inspectable. The visible area follows the actual growing island rather
than the screen. Robots cast and retract a cable with a physical hook
during their real shore-recovery job. The same salvaged object remains at
its water anchor until caught and is reeled into the robot's carrying
position. This animation does not change travel, cargo or resource rules.
