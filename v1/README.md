# Afterbloom v1
A ground-level playable version of the evolving Afterbloom colony, with actual Three.js geometry, robot sensor and chase cameras, a storm ocean, weather, lighting, and sensor post-processing. The original v0 remains playable at its own route and keeps its existing save.

Serve the repository root over HTTP (`python3 -m http.server 8127 --bind 127.0.0.1`) and open `/v1/`. Requires WebGL2. All runtime assets, including Three.js 0.183.2 (MIT; see vendor/three/LICENSE), are local.

- WASD/arrow keys: drive; mouse drag or pointer lock: look.
- E/ACT: request reachable salvage or local hazard work; the selected unit performs the actual job in the simulation.
- Tab/AUTO: toggle autonomous work; V/VIEW: switch sensor and chase views.
- Touch: left drive pad, drag on the scene to look, ACT/AUTO buttons; double-tap the view to switch cameras.
- AUTO hides all manual controls and follows the selected robot. Scroll out/in, pinch closed/open, or use minus/plus to pull the camera back to a geometry-fitted oblique overview of the island and return to the robot. Zoom never issues movement or work commands; switch AUTO off to drive again. As in v0, R, right-click empty background or hold empty background for 700ms reveals the restart icon. Press twice within 3.5s to confirm; it is always visible after extinction or stranding.

Every run creates seeded terrain with metre-scale layered relief, individually level building pads, physically settled rubble, and closed 3D structures for all 18 building roles. Actual puddle geometry follows depressions; near fog samples terrain and scene depth, wind drives precipitation and surface splashes. Persistent rats, birds and insects are articulated 3D animals with actual movement, nests, reproduction and predation; new worlds seed 5 rats, 4 birds and 9 insects (existing saved ecosystems are preserved). Robots have seeded equipment, paint and unit markings, and their chassis and sensor camera follow the same sampled terrain. Other robots continue autonomous work. Repeated real crossings leave connected muddy twin tracks that erode in storms; vegetation and contamination follow the actual tile state. Fresh sectors begin amid several finite abandoned waste heaps, with all routes and facility frontage verified reachable. Only a few loose starting loads can be recovered directly; most require the actual processing chain. The heaps shrink as material is recovered or consumed, and old saves are not reseeded. Their stacked geometry includes recognizable broken machinery, CRTs, tires and crumpled scrap. Irregular rock deposits, salt-weathered mud, puddles, plant colonies and dense mixed scrapyard banks vary across the seeded terrain. Physical ground is globally tessellated into full, shared, gently warped hexagonal cells, with native ridges, carved ravines, level building pads, graded crossing lanes and variable-width sloping talus down to the mean waterline. This is a new physical mesh, not a hex-grid texture or a decorative skirt attached to square slabs. The original square simulation lots and saved resource/navigation model are intentionally retained; complete hex ground covers their walking footprints, and the same emitted triangles support robots, cargo and cables. Dense recognizable embedded waste (CRT cases, drums, rubber tires, cable, bent metal, concrete and other litter) is kept outside service lanes and refuge entrances; decorative litter adds no inventory. Substantial mixed scrap banks collect against building foundations, with service paths kept open. Rats and insects actually travel to persistent sheltered tunnel entrances, move below the real corrugated roof and exit again. Their bodies remain instantiated and occluded by geometry; existing animals are preserved on reload. Robot chassis change with condition, slow down, show worn tracks, dark lenses and bent aerials, and remain as damaged or salvaged hulks until actual replacement. Paid fabrication visibly builds an assembly as work progresses, and actual loads move with the grippers. Machines lose cladding and develop corrosion as health falls; real paid repair restores them. Fires emit localized light, smoke and embers, robots visibly spray real active fires, and burned ruins retain charred footprints. Walls and water constrain the selected robot. The colony still evolves, builds, decays and can become stranded or extinct. A threatened colony with an accessible, operating fabrication mill reserves the actual recipe inputs for a replacement; no materials are granted. Salvage is buoyant on the same ocean wave model, the hook pays out and attaches to the actual cargo mesh, then hoists the load clear of the rocks before dragging it to the physical gripper. The constrained towing animation preserves the existing work duration and cargo ledger; it is not a rigid-body solver. The ocean uses true displaced swells, wind chop, breaking surf from the generated rock/steel waterline and moving debris wakes. Island-local depth fog follows the irregular outer coastline, darkens the sea and distant haze in the sensor view, and hides distant water, objects and precipitation in the overhead view without obscuring the colony. The overview is more oblique and fits the actual visible terrain and structures. Raking directional light and real soil shadows emphasize relief; shadow coverage surrounds the physical hex shore. Broken neutral-gray surf replaces the luminous offshore rim. Stable downlights belong to actual operational fixtures, and the current chassis-mounted inspection lamp has localized shadowing. V1 uses its own browser-local save; context restoration reloads it. There is no external model or runtime network dependency.

The natural-coast revision uses a continuous eroded slope field with rounded shore curves, coherent rock strata, real shallow shingle coves and grounded layered headlands. Native coastal lots taper down from interior hills; foundations and cardinal travel grades share the terrain elevation. Exhausted waste accumulates as large connected mounds of physical raised ground plus original textured debris and recognizable nested objects. Their color field follows irregular deposit patterns across nominal lot edges, with worn paths opening real dirt through them; only actual finite salvage remains in the resource ledger. Calm daylight reveals textured shoaling water, moving foam and submerged coastal support; darkness remains at the distant map edge and during night. A hinged robot manipulator lifts cargo over the rougher coastal relief and preserves the exact claw/anchor handoff.

With Chrome and Playwright available, from repository root:
```sh
node tests/v1-buildings.mjs
node tests/v1-terrain.mjs
node tests/v1-coast.mjs
node tests/v1-coast-distance.mjs
node tests/v1-grown-edge.cjs http://127.0.0.1:8127/v1/
node tests/versioning.cjs
node tests/v1-play.cjs
node tests/v1-work.cjs http://127.0.0.1:8127/v1/
node tests/v1-evolution.cjs http://127.0.0.1:8127/v1/
node tests/v1-context.cjs http://127.0.0.1:8127/v1/
node tests/v1-controls.cjs http://127.0.0.1:8127/v1/
node tests/v1-auto-zoom.cjs http://127.0.0.1:8127/v1/
node tests/v1-scrapyard.cjs http://127.0.0.1:8127/v1/
node tests/v1-haul-physics.cjs http://127.0.0.1:8127/v1/
node tests/v1-geometry.cjs http://127.0.0.1:8127/v1/
node tests/v1-ecology.cjs http://127.0.0.1:8127/v1/
node tests/v1-weather.cjs http://127.0.0.1:8127/v1/
node tests/v1-ocean-local.cjs http://127.0.0.1:8127/v1/
node tests/v1-sea-day.cjs http://127.0.0.1:8127/v1/
node tests/v1-lighting.cjs http://127.0.0.1:8127/v1/
node tests/v1-shelters.cjs http://127.0.0.1:8127/v1/
node tests/v1-lifecycle.cjs http://127.0.0.1:8127/v1/
node tests/v1-fire.cjs http://127.0.0.1:8127/v1/
node tests/v1-long-lifecycle.cjs http://127.0.0.1:8127/v1/ # two 90-minute simulated sectors
```

### Three.js references

The vendored MIT Three.js 0.183.2 addon BufferGeometryUtils.js is used to merge original low-poly animal components before GPU instancing. The sole source change to the addon is the relative import of the vendored renderer. See [Optimize Lots of Objects](https://threejs.org/manual/pages/optimize-lots-of-objects.html), [InstancedMesh](https://threejs.org/docs/pages/InstancedMesh.html), and [DepthTexture](https://threejs.org/docs/pages/DepthTexture.html) for the underlying official techniques. No remote assets or runtime dependencies.
