# Afterbloom iteration checks

When changing the autonomous colony, compare the new design with the last
published build under matching fresh seeds before publishing. Do not tune for
universal survival: a colony can strand itself or lose its entire crew.

## A short loop

1. Run `node tests/progression.cjs` (optionally pass a deployed game URL).
   Six reproducible seeds run for up to 900 simulated seconds without modifying
   resources, wear, jobs or buildings. Check the printed topology, roads,
   extensions, replacement, advanced factories, recovered waste and end state.
2. Run `node tests/economy.cjs` for exact recipe accounting, interdependent
   waste processing, construction, reservations, save migration and two longer
   natural runs. Run `node tests/wear.cjs` for wear and extinction.
3. Run `node tests/visuals.cjs` and `node tests/designs.cjs` for desktop/mobile
   camera interactions, generated artwork, persistent designs and renderer
   fallback. Run `node tests/play.cjs` for end-to-end inspection and restart.
4. Look at the same seed early and after growth on desktop and phone.
   Prefer legible paths, distinct machinery, readable decay and contextual
   inspection over an expanding HUD.

## Baseline comparison (23 December 2026)

Real headless Chrome, actual artwork, fixed 25 ms simulation steps.
These six seeds are regression fixtures, not a representative win-rate sample.

| Check | Published wear build (0899754) | Expansion candidate |
| --- | ---: | ---: |
| Distinct starting island layouts | 1/6 | 6/6 |
| Built a new road | 0/6 | 6/6 |
| Still active at 900 s | 3/6 | 6/6 |
| Completed a second robot | 3/6 | 6/6 |
| Completed circuit press | Not available | 6/6 |

Two longer natural replays (seeds 1 and 11) reached the tide station at
1,148 and 901 simulated seconds respectively; they finished at 1,800 seconds
with four active robots and 20 and 22 completed extensions.
A separate fresh seed 101 ended in extinction at about 989 seconds with zero
active robots. These checks show that higher tiers are obtainable while
failure remains possible.

The scene tests include 1440px, 390px and 320px viewports and touch pinch,
button, wheel and keyboard zoom. Resource totals remain hidden; contextual
recipes and processing stages are visible on inspection.


## Reference-led architecture pass

Compared actual local Chrome game renders at fixed seed/age/camera with the previous
industrial island build. The new art uses a 3× logical sprite raster, explicit facade
and roof geometry driven by the existing decoded shell proportions, floor-level windows,
process equipment, connected road/loading-pad surfaces, rock under original land, and
steel piles under new constructed tiles. The simulation file and rules are unchanged.
Road topology checks verify 24 reciprocal joins and 12 factory landings in seed 19 at
450 simulated seconds; all 16 connection masks are tested. Six 900-second seeded
progression runs replay the same colony outcomes as the prior build. Actual desktop
and 320/390-wide browser interactions are regression-tested. Local Chrome frame draw
submission samples (22 draws; not GPU completion or a physical-device benchmark) at
seed 11: 42 tiles, desktop 1800s p95 6.4 ms; 27 tiles, 390-wide 900s p95 2.1 ms.
The geometric cliff and foundation layers are visual only; actual elevation-based
routing, stairs, tides, and bridge construction are not yet simulation mechanics.

## Utility networks and grounded salvage

The infrastructure build begins new sectors with 34–41 connected plates, up to
120 as the colony expands. Shore salvage is present from the first frame and
new arrivals are stationary on exposed shore faces. The utility fixtures check
exclusive salvage reservations, one physical pickup, unknown contents, exact
material costs, independent power and pipe failures, paid repairs, connected
brownouts, variable solar output, coastal generator placement, and preserving
an intake's last seaward face. The old save migration preserves topology,
inventory and robot identities; old islands retain their size, and restart
generates a new, larger island. Failure/stranding remains possible.

Six unmodified seed replays through the actual browser at 1,800 simulated seconds:

| Seed | Initial plates | Final plates | Commissions | Power lines built | Pipes built | Utility repairs | Living units |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 1 | 40 | 63 | 33 | 30 | 11 | 10 | 4 |
| 3 | 40 | 65 | 30 | 30 | 25 | 0 | 4 |
| 11 | 39 | 63 | 31 | 29 | 21 | 2 | 4 |
| 19 | 40 | 67 | 36 | 26 | 15 | 6 | 4 |
| 25 | 40 | 58 | 28 | 29 | 17 | 1 | 4 |
| 42 | 39 | 64 | 30 | 26 | 20 | 5 | 4 |

All six reached all 18 facility types, including all three renewable generators.
These are bounded seeded observations, not a claim about general survival rates.
Seed 101 at 3,600 seconds reached 78 plates, 44 commissions, 40 power-line
installations, 34 pipe installations and 63 utility repairs with four living
units. Seed 19 reached 79 plates, 49 commissions and 46 utility repairs at 3,600 seconds, also with four units. Explicit extinction and stranding fixtures still pass. Existing saves
were tested against an actual prior-release 450-second colony: layout, stock and
robot identity were preserved and the run resumed, eventually stranding at
approximately 849 seconds. It is not guaranteed that existing strategies will
survive the new utility dependencies.

Rendering was reviewed at actual 1,440/390/320-width browser layouts, with
zoom/pan/pinch. New equipment, maintained network condition, beached salvage and
directional welding sparks are rendered from simulation state. No resource
inventory HUD was introduced. The deliberately darker raster keeps warmed
working lights and weathered industrial silhouettes; sprite/robot/salvage
composition uses depth order rather than painting objects over distant roofs.


## Dystopian survival and critique iteration

The survival simulation slows movement and construction, adds seeded calm/rain/storm
cycles with direct damage to exposed shore cells and utilities, flammable beach
salvage/obstructing heaps, bounded fire spread, contamination and neglected-deck
growth. Autonomous workers can suppress fire, clear growth and decontaminate;
weather and hazard RNG are independent of art. The previous infrastructure and
wear conditions remain prerequisites to work. Natural play can fail without
forcing random terminal events. The dedicated survival fixture verifies actual
fire destruction, consumed salvage, independent storm damage and repair tasks,
pollution interruptions, growth obstruction, conservation and legacy migration.

Final natural browser observations (3,600 simulated seconds or earlier extinction),
no injected materials or hazards:

| Seed | Elapsed | Live robots | Built | Storms | Fires | Suppressions | Cleanup jobs |
|---:|---:|---:|---:|---:|---:|---:|---:|
| 1 | 3600 | 4 | 13 | 10 | 38 | 23 | 53 |
| 3 | 3600 | 1 | 15 | 10 | 34 | 22 | 51 |
| 11 | 2507 | 0 | 9 | 6 | 35 | 22 | 21 |
| 19 | 2427 | 0 | 7 | 7 | 35 | 16 | 46 |
| 73 | 3600 | 4 | 21 | 10 | 30 | 24 | 35 |
| 81 | 3600 | 4 | 16 | 10 | 26 | 17 | 38 |
| 101 | 2059 | 0 | 2 | 5 | 31 | 16 | 13 |

All seven preserved valid nonnegative resource balances and hazard bounds;
no browser errors. Additional regression seeds establish that all advanced tiers
remain reachable. Terminal outcomes are not prescribed win-rate targets.

Visual comparison used matched real seed 19, age 900, 50 plates, four robots,
18 prior commissions, at 1200- and 390-pixel widths. New art replaces repeated
box towers with exposed refinery frameworks, corrugated sheds, vessels, and
gantries; corrosion is localized around seams and roof edges. Distinct
objects and depth use a shared painter/alpha-hit order. Actual tap/hover tests
cover overlapping robots and buildings, shore salvage and generator/utility
status, hazards, pan/zoom and restart. Surf was iterated from green contour
strokes to bottom-of-piling wave contact, curved broken crests, and sparse
directional ocean swells. Existing sprites keep design identity and retired
signatures.

Kimi K3.1 Pro was selected explicitly through OpenCode ACP using included
Ollama credits, supplied the owner reference plus actual game captures, and
made no tool calls. The first critique scored the baseline shoreline 3.5/10.
The first matched review preferred the candidate but flagged material
weathering and overly continuous foam. Two subsequent targeted art passes
addressed these. The final blind order-swapped comparisons both preferred the
same candidate (B against A, A against B respectively), mean rubric deltas
+0.92 and +1.17 out of 10. Final shoreline scores were 6.6 vs 4.8 and 6.0 vs
5.5, respectively. These are comparative visual judgments, not objective
quality certification. Continuing targets: phone clarity and scale, bigger
distinctive refinery assemblies, local oil runoff and grounded waste,
directional wave texture and lighting. See tools/README.md for the repeatable
evaluation loop; the reviewer is advisory, not approval to publish.

## Solid-building movement and depth (2026-12-23)

Player feedback on the survival release identified moving robots clipping through
buildings. In the published baseline, a frame-by-frame (40 Hz simulation)
900-second replay recorded 17,037, 34,915 and 31,719 robot samples inside solid
tiles in seeds 1, 19 and 73 respectively. The first overlap occurred within eight
simulated seconds in each sector. These are repeated samples, not individual
collision events.

The new route graph excludes solid structures, construction sites and ruins;
machine service is adjacent rather than inside. Construction reserves active
routes, departure and arrival cells and reachable service frontage, while
refurbishing an already occupied footprint is still possible. A save migration
reroutes legacy robot positions without discarding in-flight cargo. The renderer
uses the same actual ground position for painting and picking, removes artificial
per-unit lateral offsets and orders structures by their front base. The default
phone view uses more of the available width.

Dedicated collision regression (seeded 40 Hz browser simulation, up to 3,600
simulated seconds or genuine terminal failure, no injected material): seeds
1, 3, 11, 19, 25, 42, 73 and 81 had **zero** robot samples inside solid structures,
zero planned solid route steps and zero diagonal shortcuts. Six sectors survived,
one went extinct and one stranded; commissioned building counts ranged 5–17.
These are finite regression observations, not a proof for all future worlds.
Economy reference replays include all earlier seeds plus seed 25; seeds 1 and 25
reached the complete advanced industry sequence. Legacy service credit and
replacement of a ruined footprint are covered by dedicated fixtures.

Desktop/390/320px interaction checks use actual overlapping opaque front/back
pixels along legal adjacent deck paths, not robots deliberately placed inside
buildings. The deeper art overhaul is intentionally not included in this release:
the visual reviewer returned an invalid response and no preference is claimed.
The next art gate includes zoomed inspection, explicit severe defects, and
separate map and salvage-quality criteria.

## Offshore drift, improvised paths, and physical coastline (2026-12-23)

Fresh sectors no longer receive magically beached salvage. Eight starting
pieces begin at least four grid cells offshore. Continuous seeded drift can
land a piece on the first accessible exposed shore face, deflect it around
obstruction, or carry it out of the sector. A distinct persisted drift random
stream prevents changing currents from silently perturbing the recovery recipe
stream. Weather affects drift speed, shore arrivals remain stationary, and no
cargo is assigned or credited before actual sorting. The finite trajectory
fixture tracks every tick and checks water-only motion, bounded displacement,
unique faces, conserved load count, escape and exact save/resume.

Across six fixed seeds, first landfall occurred at 3.95–7.68 simulated seconds;
38 of 48 starting loads landed and 10 escaped. The maximum observed per-tick
movement was 0.471 world pixels. New terrain starts with connected, varied
footpaths, not an axis-aligned road grid; existing saved roads remain intact.
The road continuity regression checks all 16 adjacency masks and adjoining
machine entrances.

Eight independent 3,600-second (or genuine ending) natural sectors: six survived,
one stranded at 2,002 seconds, one went extinct at 2,670 seconds. Four sectors
(1, 3, 11, 19) reached all advanced industries, all eight produced replacements,
and the dedicated occupancy replay measured zero building-crossing samples,
planned solid cells or diagonal shortcuts. Exact ingredient accounting,
infrastructure, weather, wear, migration, drift and progression passed.
These observations are finite regression checks, not guarantees of survival.

The first multi-image Kimi review explicitly reported missing visual inputs;
no scores from that review are accepted. The subsequent review harness arranges
the owner reference and actual overview/close-up/phone screenshots into one
labeled, locally saved comparison sheet per ordering. Such sheets are evidence
only and never shipped with the game.

The shoreline render now uses shared natural-edge corner endpoints, a
continuous sloping wet rock toe, three staggered overlapping basalt strata, embedded talus, and a common water plane
for old land and reclaimed piers. Floating and beached scrap uses that same
plane; the projection does not mutate simulation coordinates, and the
picker respects opaque ground, visible rock and pier occlusion. The ocean
overlay is cached at eight updates per second while robots, input, and
main sprites use the normal animation loop. Dedicated visual checks at
1440, 390, and 320 pixel widths, including same-corner equality, legal
front/back overlap, beached/offshore inspection, input/zoom, and blank-water
dismissal, passed. Play, save/reload, and restart checks also passed.

On the local Mac in a short headless Chrome run with seed 11 at age 1200,
the final frozen render produced 112 desktop frames and 114 phone-viewport
frames over two seconds (approximately 56 and 57 FPS respectively), with
16.7ms median frame intervals. This is not a physical handset benchmark.

The 17:32 local comparison favored the first continuous-coast pass but rejected smooth cliff facets and sparse surf (shore score 5 versus baseline 3). A second bounded pass replaces those surfaces with overlapping basalt forms, visible breaking foam and grounded industrial salvage, with darker repaired roofs. The exact final style revision is five; design regression checks 150 unique silhouettes/names and all 36 floor types in both renderers.

The last narrow surf pass quantizes the open-water palette and adds small, broken crest marks along actual seaward boulder edges, visible even in calm weather. Final play and visual regressions all passed; the final short desktop and phone-viewport frame checks both measured 16.8ms p95.

### Bounded shoreline release decision

Two valid order-swapped Kimi K3.1 Pro comparisons of the exact final game
captures (seed 1, 1,800 seconds, same 50 tiles / 4 units / 13 commissions,
desktop, phone and shore-focused close-up) chose the candidate in both orders.
Shore plausibility rose from 2 to 7 and 4 to 7 respectively; mean deltas were
+1.50 and +0.875 over eight dimensions. Neither review retained a severe
shoreline or depth blocker. Both found remaining generic building massing and
salvage detail; the rubric also requested independent comparison of the
weathering and phone-readability blocker categories that were not consistently
listed for the baseline. The actual baseline close-up already has roof rust
speckles and scattered debris marks; the candidate adds specific repaired
roofs, pipes and grounded scrap, while both phone overview screenshots remain
dense at this scale. No new serious blocker is evident and neither dimension
regressed in either order. These are remaining art goals, not claims of
reference-quality graphics.

Publish this verified shoreline and physical drift improvement under the
owner's standing request for incremental releases. Continue iterating on
larger interconnected refinery masses, convincing salvage clusters, localized
material wear and phone-scale legibility. The model review is evidence only.

## Astra atmospheric pixel-art pass (2026-12-23)

Owner feedback after the shoreline release: restore the original ocean/rain
character, darker fog and near-black fade around the island, more deliberate
pixel art and atmosphere, while retaining procedural autonomous gameplay. The
owner specifically requested Astra for this pass. The account rejected GPT-6.3
Astra; GPT-6.2 Astra implemented the change successfully in an isolated
worktree. No metered Ollama model review was used for this owner's model choice;
the independent release review compares actual screenshots and tests. There
are no underlying simulation/architecture/save-schema changes.

The earlier industrial game's actual captures show short horizontal scumbled
water marks, sparse slanted pixel rain and concentrated amber/cyan light.
The candidate uses seeded dark stepped water facets, animated broken glints
and pixel drizzle, world-space seeded mist around the actual terrain, and
island-distance falloff to near-black. The new atmosphere separates the
coast and real offshore junk from the empty sea rather than reverting the
verified shoreline/drift or adding an artificial screen overlay which hides
the colony. Operating fixtures retain their truthful power/utility state and
cast small wet pixel glints. The camera and picker use the same actual gameplay
geometry; sea/fog compositing does not mutate simulation state.

Actual matched seed 1 at age 1800 (storm, 47 tiles, four units, 12 commissions,
120 recovered loads) was captured on desktop, phone and zoom. Independent
inspection found an unmistakably darker outer ocean, visibly stepped rainfall
and practical glows, with the shore, salvage, layout and robot positions still
present. A diagnostic Rec.709 luminance sample of the exact 1200×850 screenshot
shows outer region median 20.2→4.4 (out of 255), center median 45.9→47.2,
center 90th percentile 79.1→80.4. At 390×844 the outer median 21.7→3.7 and the
center 90th percentile 70.1→71.0. These are finite screenshot checks, not
a visual-quality score. The focused atmosphere suite verifies foreground/
offshore contrast, stable world-space fade under pan, actual animated sea,
seeded fog repeatability, and byte-exact unchanged simulation state.
Existing play, collision, migration, drift, economy and design tests protect
the self-playing world.

On the local Mac's headless browser, exact frozen art produced 112 desktop and
115 phone-viewport requestAnimationFrame callbacks over two seconds (56 and
57.5/s), p95 16.7 and 16.8ms. This measures browser animation cadence, not the
actual painting rate (the game intentionally caps painting at roughly 30).
No physical handset benchmark was performed.

The hazard persistence test now pauses automatic frame scheduling during its manually stepped fixture and exact save/reload comparison. A concurrent run had let one legitimate hazard tick occur between restoration and the assertion; the deterministic version passes both prior production and current candidate, while natural and live interaction checks still exercise running simulation.

## Integrated industrial pixel-art refinement (2026-12-23)

Following the owner's feedback that the island still had visually disconnected
parts, the Astra 6.2 continuation iterated three times on the actual game.
The renderer now uses two samples per world pixel where the existing canvas
budget permits. Water and rain retain their intentionally stepped appearance;
world-space grime and broken wet ground replace noisy per-tile patterns, with
less severe seam contrast and more coherent material ramps. Building bases
are darker and meet their terrain; surface and cliff stones are less repetitive.
Ground illumination now follows real lamp feet on finished terrain, not generic
pools or elevated fake puddles; powered equipment has restrained practical
lights. Operating chimneys emit wind-swept smoke. Dockside outlets require actual
pipe support. Small offcuts are scenery rather than collectible resources;
acid vat colors are muted without changing its purpose. No static scene image
or simulation rewrite was used.

Independent matched screenshots of seed 1 at 1800 seconds (storm, 47 tiles,
four units, 12 commissions, 120 pickups), seed 19 at 3000 seconds (calm,
52 tiles, four units, 16 commissions, 213 pickups), and seed 19 at age zero
were inspected on desktop and mobile, plus close-up at the mature stages.
Before/after state counts are identical. The visible improvements are
sharper industrial silhouette separation, fewer spurious orange shore elbows,
less fragmented ground, and clearer lamp pools and passages. Further art
refinement remains warranted; this is not a claim of matching the concept
art exactly. Architecture style revision 6 migrates saved identities and keeps
retired signatures; the dedicated migration test exercises revision 5 on both
CPU and WebGL. No additional metered Ollama reviews or credits were used.

Local headless Chrome cadence for the frozen candidate: 112 desktop and 116
phone-viewport callbacks per two seconds, both p95 16.8ms. These are browser
animation callbacks, not the game's capped painting rate or a physical phone
benchmark.

Independent release checks: all 12 browser suites passed; eight seeded long replays
had zero robot collisions, pending crossings or diagonal shortcuts.

## Unobstructed view and foundry architecture (2026-12-23)

Owner feedback remained negative on the aesthetic and explicitly asked to
remove the text and zoom controls. There is no persistent visual HUD, zoom
button or restart label while the colony is running. Mouse wheel, keyboard
plus/minus and touch pinch retain zoom; drag retains pan; 0 restores the
camera. R, right click on empty ocean, or a deliberate 700 ms touch hold on
empty ocean exposes the restart icon for eight seconds. It never restarts on
hold; explicit double activation within 3.5 seconds remains necessary.
At extinction or stranding, the terminal notice and restart icon are
available. Object-specific inspection still works on demand and the colony
status is available to assistive technology without visible text.

The Astra continuation replaced generic asset shapes with differentiated
functional industrial forms: a taller sorter hall with stepped roof monitor,
clerestory and recessed bay, a heavy boiler and separate pressure tank with
pipework, and a low crane office with an elevated operator cab, actual hoist
and searchlight. Recessed facades, piping and roof types distinguish the
functions, rather than just changing palette. Seeded low, weathered debris
clusters occupy some unused outer yards, not roads or false collectibles.
Searchlight beams connect actual working fixtures to adjacent finished
traversable cells, with the regular sprite depth occluding them. The prior
sea, storm, fog, dynamic shore, real utility networks and simulation remain
intact. This is specific improvement, not visual parity with the reference.

Compared identical fresh and mature seeds: age 0 seed 19, mature storm
seed 1 at 1800 seconds (47 tiles, four units, 12 commissions, 120 pickups),
calm seed 19 at 3000 seconds (52 tiles, four units, 16 commissions, 213
pickups). Inspected actual desktop, phone and close-up images, and the
combined HUD-free deployment candidate. A Chrome screenshot compositor
artifact duplicated the bottom of one resized viewport; direct canvas
readback and a fresh fixed-size page confirmed the game itself did not
duplicate the world. Captures now open each viewport in a fresh page with
the same saved snapshot to avoid residual compositor tiles. The stock
simulation has no source changes. Style revision 7 preserves previous
design names and retired signatures. An added regression probes 192 seeded
sprites across six changed roles on each of WebGL and CPU: no top or side
clipping, minimum top row 4, 150 distinct identities remain valid.
No metered Ollama calls were used.

### Next visual-development gate

The current renderer's limitation is the source art vocabulary, not simply
resolution or color grading. A convincing higher-end pixel-art world requires
a reusable modular industrial art kit: readily recognizable silhouettes for
each role, tall and squat adjoining masses, loading gates, work platforms,
segmented cladding and genuinely varied clusters of discarded equipment.
Evaluate reusable parts separately as actual in-game rendered close-ups before
combining them. Seeded proportions, placement, wear, occlusion and operational
state must continue to determine the resulting scene; never substitute a
single fixed background or obscure the simulation. Compare fresh and
developed worlds, phone and desktop crops, at normal zoom and detail. Treat
owner dissatisfaction as a failed artistic target despite passing technical
tests. Do not repeat a generic contrast/tint or texture-noise pass.

Release checks: all 12 browser suites passed; eight extended replays show
zero robot collisions, pending crossings or diagonal shortcuts. In an idle
headless Chrome comparison, 1200px callback count was 112 to 114 per two
seconds, p95 16.8 ms both; 390px was 120 to 115, p95 16.8 to 16.7 ms.
This is browser animation cadence, not actual game paint FPS or a physical
phone measurement.

## Wreckage ecology, slower tide and dark salvage kit (2026-12-23)

The owner's latest direction was specifically irregular debris, slower offshore
movement, old machines becoming recoverable scrap piles, darker lighting,
messier low-resolution pixels, and small signs of life. The mechanics and
art were developed independently and then merged. A finite wreck component is
tracked from the original failed robot/building to the ground, a survivor's
actual collection/stash job, a shared heap with up to five queued loads, relay
sorting, or destruction by fire. Recovery yields one metal component once,
not free stock at failure or an entire replacement recipe. Repaired frames
cannot regenerate old yields. Interrupted transport records the same UID;
replacements do not erase a retired robot's separate component. Existing
saves migrate without creating phantom historical rewards.

Several slower current and cadence candidates were tested; the final chosen
range 0.46–0.68 grid units/s (previously 0.68–1.02) preserves progression.
At six seeds initial landings are 5.95–11.15 simulated seconds vs 3.95–7.68,
max step 0.319 vs 0.471 projected pixels per 25 ms (~32% reduction); ten
of 48 initial pieces pass the island, none teleport. Farther/slower variants
with lower throughput were rejected rather than weakening the existing
economy gate. In the final eight independent 3600-second natural replays all
eight survived, five operated the advanced chain, and original economy gate
passed in four of five fixed sectors. This is a bounded test sample, not a
guarantee of survival. Separate ground/carry/heap/recovered/destroyed custody
conservation was tested in fixtures and natural replay; no minted stock on
destruction, and legacy/in-flight/stacked saves conserve their IDs.

The new art vocabulary combines distinct torn component silhouettes (CRT
casings, split barrels and pipes, tires, bent iron, boards, motor shells,
ragged sheet metal), not eight isolated clean icons. Drifting pieces have
partial submersion, broken wake and matte wet rust with varied sizes and
orientations. Actual heaps grow with queued load count; ruins, loose
recoverable scrap and loaded survivor sprites are visible at the actual
simulation positions. Darker soil and rock ramps, practical selective light
and wet reflections retain visual hierarchy. Small animated birds, rats and
moths use a separate deterministic cosmetic stream. No HUD returned.

Actual matched mature seed 19 at age 3000 (52 tiles, 4 units, 16 commissions,
213 pickups), fresh seed 19 at age 0, and natural seed 11 at 1800 seconds
were visually inspected on desktop, phone and detailed view. The matched
screenshot center median luminance changed 50.7 to 46.6/255; fresh center
53.5 to 45.3/255, while outer water remained dark and distinct operating
lamps remain legible. These are screenshot measurements, not art scores.
A true renderer specimen test confirms 24 distinct float masks, 24 pile
size changes, no clipping, exact repeated output and unchanged simulation.
Isolated wildlife painters produced 35 bird, 41 rat and 47 moth frame hashes
across three seeded scenes without sim mutation. Actual loose wreck and
pile alpha picks returned the contextual names and hidden contents.
No metered Ollama calls were used.

Combined release gate: all 14 browser suites passed. In eight extended
collision replays every colony survived to 3600 seconds, no actual/pending
solid overlap or diagonal shortcut was observed, and per-second wreck ledger
accounted for all 23 newly failed asset components (13 recovered, 10 remaining
in the world/cargo/heaps). Explicit destruction and extinction remain covered
in deterministic fixtures. User subsequently requested traffic-worn paths;
that work proceeds as a separate iteration from this verified release.
Short headless browser callback sample: old 111/113 desktop/phone callbacks
per 2 seconds, new 117/118, all p95 16.8ms. Different natural states (42 vs
45 tiles); cadence only, not actual game paint FPS or a physical device test.

## Evolving wet ground and traffic trails (2026-12-23)

The owner asked for more puddles, plant growth, decay, garbage, and robot
activities that create paths through it. Repeated actual completed cardinal
traversals now record symmetrical, bounded per-edge intensity (+0.14 per
crossing, capped at one). Partial movement, idle, planned routes, diagonal
movement or blocked destination cannot create wear. Weather and disuse fade
trails; calm/rain/storm losses are 0.0008/0.0016/0.0024 per simulated second.
The local canopy reduction along the narrow traveled strip doesn't magically
clear the whole tile or create free road speed/material. Paid paved paths,
physical obstructions, aggregate weed-clearing jobs, existing economy, and
terminal states remain unchanged. A trial that adjusted the whole tile's
weeds changed natural progression, so it was rejected. The retained local
visual state preserves prior measured age, stock, placed/picked, hazards,
jobs, and other preexisting outcome fields exactly across eight fixed
3600-second sectors.

The environment now uses coherent irregular wet ground profiles, shallow
oily pools, small rain rings and glints from only nearby real lights; texture
and geometry place moss beds, ferns, bent reeds, dead plant litter and
embedded debris more densely in the neglected areas. Organic worn strips
join at shared edges and bend/separate from the actual paid road system.
Their appearance uses quantized visual intensity only for caching; the
persisted simulation retains full precision. Ground vegetation and detail
thin locally along the worn strip, not uniformly over the island. The
salvage/wildlife/HUD-free atmosphere is preserved.

Actual matched mature seed19 at age 1800 (51 tiles, four active robots,
15 commissions, 139 pickups) was produced by the new simulation and rendered
in both versions; previous rendering ignored trail metadata while the
candidate shows it. Fresh seed1 age zero checked separately. Desktop,
390px phone, and detail captures inspected. The independent measured
three-sector art regression at age 1200 returned 25–26 visibly worn cells,
48–50 reciprocal edge endpoints, 26–33 irregular puddle profiles, and
eight distinct wet-only animation frames per sector, with zero blocked
endpoints and unchanged saved simulation state. The four-sector measurement
found 19–26 visible edge joins at 900 s (4–17 off-road) and 23–29 at 1800 s
(3–13 off-road), zero invalid/asymmetric values. These are bounded measures,
not guarantees of a unique layout.

Performance: conservative cached-alpha rejection samples actual salvage
sprite bytes; it only rejects a fully transparent neighborhood and retains
the raster picker for every positive or borderline position. Compared
206 such sample rejections across 3 real sectors to the original raster
picker, no false negatives. Existing pointer tests still gate release.
No paid Ollama calls.

Combined release checks: all 16 browser suites passed. Eight extended
natural collision runs maintained exact prior salvage outcome counts and
zero solid/pending/diagonal conflicts; per-second finite wreck ownership
remains conserved. Agent's short headless Chrome callback sample measured
114 desktop and phone callbacks per two seconds, p95 16.8ms, not actual
game paint FPS or physical phone benchmarking.


## Living storm and modular pixel art

The two original transparent modular pixel-art kits are packed to 192×192
pixels with sixteen 48-pixel cells each, downsampled at game scale. Salvage
composes several seeded components (not whole static illustrations), with
existing procedural fragments as a fallback; architectural subassemblies
are composited within the actual generated silhouette using source-atop.
The existing pick mask stays exact. The compact PNGs are also embedded in
the matching JS files, so offline file play can read their canvas pixels
without cross-origin taint. Asset loading is bounded with a procedural
fallback; assets never switch partway through play.

Real waves use multiscale, world-locked moving facets, coastal foam follows
the physical rock or pile toe, and wet reflections follow actual working
shoreline emitters. Rain has near and far layers, with splash contact on
wet surfaces; distant sheet lightning is bounded to storm conditions.
The animals use persistent positions, direction and altitude, sorted
against real structures. No added random draws from the colony stream.

The user-reported solid black rectangles on built quay faces were traced to
a screen-aligned 5×2 dark box drawn on each exposed face. The replacement is
a recessed sloped grille with rim, aligned slats and a physical frame.
The new rendering regression detects 40 and 160 exact black-box pixels at
2× and 4× in the previously published code, and zero in this candidate,
with the same visible pixel envelope and pan-invariant results.

Persistent wildlife now has an independently seeded food web. Rats feed
on insects; birds can hunt insects and rats; animals seek shelter and flee
nearby robots, and have energy, lifespan, reproductive cooldowns, and
explicit predation/starvation/fire/old-age death events. Reproduction is
bounded and starts at a physical nest. Adults and juvenile sizes are
rendered at actual positions, nests are drawn at the world anchor, and
carcasses persist with a short decay phase instead of walking or flapping.
The four-sector 1,800-second wildlife sim (288,000 ticks) observed 31–71
births, 29–55 deaths, 10–22 predation events and 1–6 scavenges, peak 24 live
animals and peak ten nests. Zero unlogged births, movement discontinuities
or clipping in the sampled runs. Three sectors retained all three species;
seed42 experienced local insect extinction. All four colonies continued
with 11–15 commissions. Focused tests verify nest births, rat flight, rat
feeding on an insect, bird feeding on a rat and save/reload.
The 60-second raster test sampled 213 body poses; maximum step was
0.585 world pixels at 25ms, two new births, eight rendered nests, and an
explicit killed rat's carcass remained still across visual time changes.

A world-locked, low-resolution night illumination field makes unlit
areas of the island dimmer; actual working fixtures, robot headlights
and fire warm the nearby rendered surfaces. The fire art includes burned
debris, embers and wind-driven illuminated smoke. Trails retain actual
robot traffic geometry, varied material and thin muddy ruts. The
light-toggle fixture measured nearby luma 41.01 → 105.07 (desktop) and
41.01 → 105.14 (390px), distant luma unchanged at 41.01; near-fire pixels
changed from RGB (36,42,46) to (133,111,100). These are fixture measurements,
not photometric claims. No paid model calls were used for this revision.

The natural matched seed1 storm at 2,350 seconds held exactly the same
core state summaries in the old and new render: 50 tiles, four active
robots, 15 commissions and 162 pickups. Desktop, 390-pixel phone and
zoomed-detail images were inspected. All six 3,600-second progression
reports were identical to the earlier persistent-wildlife pass across
every reported colony field, including stock and structure counts.
The source atlas PNGs were byte-compared with the embedded copies.

## Hostile seasons, rare light and scarce drift

A saved-age 240-second smooth day/night cycle has overcast dawn at age 0,
noon at 60 and midnight at 180. A near-coastal daylight scatter field keeps
far ocean dark while revealing wet waves and ground under gloomy daylight.
Seeded long tapered fog ribbons move in world space, behind industrial shapes
and in front of the ground, at different speeds; their alpha is zero at every
sheet edge. Rain and mist intensify in storms and at twilight. Night has
selective task/robot/fire lighting; the installed building fixture shortlist
is floor(buildings / 5), minimum one, with no replacement light on failure.
The same predicate gates actual rendered bulbs, pools, ocean reflections,
and insect lamp attraction. Existing outage and network checks remain.
Solar generation is unchanged; day/night is an atmospheric cycle.

The initial isolated-art matched seed1 mature fixture (16 eligible buildings,
three selected) and fresh seed19 were inspected in real browsers at 1200 and
390 pixels. Day/night land luma 67.9/30.5, near sea 79.2/28.4, far ocean
night/day 5.7/6.5; all units arbitrary screen luma. Storm fog intensity
0.703 vs calm 0.466 at same night age, dawn 0.941. Fog sheets had 15,307
nonempty interior and zero edge alpha; moving masks verified in actual
desktop/mobile captures. Tests verified that failure of all selected
fixtures did not activate any alternative building. Short Chrome callback
samples were comparable to baseline (112/113 vs 114/114 per 2 seconds,
p95 about 16.8ms; not a physical phone or actual paint-FPS benchmark).

Four initial debris instead of eight, floating cap eight instead of 24,
intrinsic speed 0.24–0.36 instead of 0.46–0.68, slower and bounded lateral
motion, and spawn cadence 8.6–12.9 instead of 3.5–6.0 seconds. Twenty-four
percent bypass chance; existing cargo and physical shore capture remain.
Legacy motion migration preserves positions, IDs and claims, is idempotent,
and consumes no random draws. A more aggressive 11.5–16.5-second interval
was rejected despite much lower density because late factories became
unreachable in the extended sample. The balanced revision uses the existing
recipes and wear rules, no free resources or new subsidy; advanced industry
takes longer. The economy stress regression retains its five fixed seeds and
the same all-stage completion criterion, but uses 4,800 instead of 3,600
seconds to accommodate deliberate slower progression. Two actual seeds
reached the tide station at approximately 2,343 and 4,748 seconds after the route fix. No new
Ollama charges.

Balanced six-seed 1,800-second browser sample: median observed total
floating/beached debris per sector decreased 27.74→10.06 (-64%), and
average afloat 5.09→2.84 (-44%). Median spawned decreased 384→171 (-55%),
landed 147.5→121 (-18%). First commission median 72.5→87 seconds,
second robot 375.5→432 seconds, advanced commissioning 713.5→772.5.
Median pickups 121→118.5 and commissions 12.5→12.5; later recovery
remains productive. One of these six sectors stranded at 1,618 seconds,
while the others survived the full horizon. All five distinct economy
stress seeds survived 4,800 seconds and two reached all late industries.
The new rain fixture controls weather only for isolated wet-puddle
rendering (calm weather can legitimately have no animated rain rings);
it restores exact original weather afterwards and verifies eight
distinct ripple frames and unchanged saved state at three real seeds.

Final collision regression exposed a pre-existing mutable cached-route
alias: two simultaneous robots sharing an origin and destination could
consume each other's unfinished waypoint. Scarcer arrival timing made the
case observable on seed25 (70 diagonal increments). The route function now
returns an independent path array for each caller; a targeted pair-of-routes
test rejects the old implementation. Eight post-fix real 3,600-second
replays have zero actual/planned solid overlap and zero diagonal steps.
The other seven sampled outcome records are identical; seed25 pickup count
changed 251→246, same 18 advanced structures and four active units.
The exact post-fix 4,800-second economy regression passed all assertions.
The stage-specific inspection fixture reselects visible targets after all
synthetic hazards and robot positioning, preserving actual mouse/touch
checks. The offshore hit mask and painter share one slower bob calculation.

## Amber haze and functional fire response

Daytime coastal scatter and fog ribbons use a copper-orange polluted
atmosphere while retaining readable industrial profiles and the gloomy
outer fade. Daylight-weighted color interpolation leaves the accepted
midnight renderer unchanged. An isolated same-state capture against
pristine published 01fc843 game.js and sim.js produced byte-identical
midnight PNGs at both 1200 and 390 px. The 1200-daytime land luma was
70.42 vs midnight 24.90, mean day red 79.70 vs blue 54.74; phone day
70.97 vs night 25.45, red 80.97 vs blue 54.62. These are measured
screen values, not physical units. Warm fog atlas alpha matches the
previous cold atlas exactly; zero opaque edge pixels, over 10,000 warm
interior pixels and actual bank movement. Matched mature screenshots
inspected at both widths.

Fire response art follows real robot work and the selected burning target
instead of displaying an unrelated action symbol. A short nozzle stream
breaks into arcing drifting droplets and localized steam; the pick pass
excludes the spray, and it stops when the actual target is extinguished.
A fixture with a burning building produced distinct water-spray raster
frames and verified no simulation mutation or distant robot hit. The
destroyed structure keeps its ruin footprint and charred broken trusses,
debris, and briefly smoldering ash. The ordinary and fire-ruin masks both
remain visible and are rendered without mutating the simulation.

The final simulation only accumulates dry machinery heat from existing
same-frontage/adjacent burning debris or tiles, respecting the unchanged
active-fire cap and cooling windows; it consumes no additional RNG draws.
It does not spontaneously start arbitrary building fires. In a controlled
fixture with stochastic spread suppressed, sustained adjacent heat ignited
the actual machine at seven seconds. An idle-free real update sequence
diverted an unladen haul robot at a cardinal center, released its claim
with unchanged inventory, routed to the adjacent deck and progressively
suppressed the fire. A full-health uncontained structure with initial
fire intensity .86 collapsed at 64 seconds, immediately lost its utility
connections, and yielded exactly one finite, persisted wreck component
with no duplicate reward; existing paid maintenance restored it.

In actual natural one-hour seeded runs, seed19 had three distinct
building fires (maximum intensity .674), all received responses, and
finished with four live robots and 15 commissions; seed25 had two
distinct machine fires (peak .492), both received responses, four live
robots and 17 commissions. Seed1 finished unchanged at four robots,
15 commissions with no building fire. None of the three natural
sampled sectors had a fire-caused building collapse; the controlled
fixture demonstrates that an uncontained fire really can cause one.
No additional money or Ollama credits were spent.

## World-edge visibility and physical salvage winches

The existing sea fade alone did not mask rain or fog-bank pixels. A final
opaque black mask is now composited after water, terrain, weather, sprites
and night lights. Its coarse world-aligned distance field around actual
projected tiles, including roofs and shore, is rebuilt after camera or
island extent changes. Hidden objects are excluded from hit inspection
as well as the visible image. It is not a screen-space vignette.

The targeted test sampled two actual storm frames: all 27,310 fully hidden
desktop and 31,709 fully hidden phone samples were exactly opaque black.
The same world point gave identical alpha after pan/zoom, and adding a
real extension opened the surrounding visibility. An offshore debris
specimen had actual opaque sprite pixels, but no tooltip when hidden.
The visible shore and rare practical lights remain legible.

The haul painter now follows the real work phase: cast from the gripper,
latch at the actual salvage alpha silhouette, reel toward the robot with
continuous easing and transfer the same object to the carry scale. No
extra component, fake salvage, or new path. The actual autonomous haul test
observed 127 frames, stationary cargo until latch, monotonic pull to
.999996, hook attachment on a real salvage pixel (alpha 252), 224 tackle
pixels, and exactly one recovered load. Cable and hook never create
a loot/robot pick ghost. Desktop and phone tests pass. Existing simulation
source, randomness, hazards and resource recipes remain unchanged.
Full simulation reports for the six progression seeds, the five extended
economy seeds and eight collision/finite-scrap replays were byte-identical
to the preceding amber/fire revision. The visual response changes don't
consume any material or randomness.

## Versioned entry point

The existing playable game was moved, without any changes to its runtime
HTML, JavaScript or image bytes, under v0/. The repository root redirects
to v0/ on HTTP(S), retaining query and fragment, and to v0/index.html for
local file playback. A script-free fallback redirects too. Same-origin
browser storage retains the previous key, so the move preserves current
colony saves; a real HTTP origin fixture verified equality of the saved
land, robots, stock, age and visual seed in desktop and phone viewports.
The model training helper resolves its output relative to its own
version-local source. Prior version URLs remain independently playable.

### V1 geometry and autonomous controls (2026-12-23)

- Replaced isometric-paint-order wall reconstruction with seeded closed procedural solids. The building generator covers all 18 actual roles; eight seeds for each role produced distinct geometry, 14,807 closed components / 101,030 outward-wound faces with balanced edges, and a largest footprint envelope of 1.735 m from a 2 m tile center-to-edge. Rendered all roles through the WebGL game entrypoint, including the actual turbine rotor; zero WebGL errors.
- Terrain uses shared jittered lattice vertices, physical relief, fractured layered shore, settled shale, puddles clipped against the real slope, and supports for deck and utility segments. Four adjoining fixture tiles produced 7,426 finite triangles, 15 identical shared-edge vertices, and maximum ground sampler centroid error 2.1e-16 m. 259 sampled locations had raised crawler support from actual slate faces; maximum rise 0.193 m. Seeded rock and robot variants use independent, stable inputs.
- Actual geometry checks compared four seeds and repeated seed 19: four distinct static mesh hashes and chassis variants, exact seed-19 repeatability; no invalid normals or graphics errors. Desktop, 390 and 320 viewport captures inspected in sensor/chase, fresh/mature, day/storm. Actual 45-tile Mac Chrome frame-callback test at 1200/390 widths: 168/170 callbacks over 3 s after warm-up, p95 16.8/16.7 ms. This is browser callback cadence, not a physical mobile or GPU benchmark.
- AUTO immediately hides manual inputs, including HUD/guide/joystick, and follows the controlled robot. Turning it off cancels pending auto immediately. Deliberate v0-style reveal via R, right-click empty background, or 700 ms empty-background touch hold; restart twice within 3.5 seconds; expiry and terminal availability tested. Manual drive/ACT and optional camera toggle (V or touch double-tap) remain available when AUTO is off.
- Full regression: versioning, real keyboard/touch movement, manual winch jobs, v1 context loss, four 1800-s colony replays (seeds 1,19,25 and repeated 19; exactly identical progression to previous release), new controls and geometry suites, and original frozen v0 gameplay. No v0 code or save key changed. No paid model calls.

### V1 elevated terrain, weather and living ecology (2026-12-23)

- 4 genuine seeded sectors (19, 17, 777, 256), repeated 19 exactly: center-to-center support relief 2.707, 1.977, 1.937, 2.008 m; 152–155k static triangles, zero invalid mesh normals or WebGL errors. Individual building foundations are raised once, with anchored fixtures, smoke stacks, rotors/cables and transitions to traversable slopes. Camera, tracks, lights, animals, rope and work effects follow the same terrain. Terrain fixture: 8,926 finite triangles, 15 identical shared edge vertices, ground sampler max error 3.4e-16 m, 0.0071 m building pad error, 1.107 m² actual clipped pool on four tiles, no wet vertices below ground. 239 real slate supports, max rise 0.194 m. Three actual seeds had 17.6–19.5 m² water surface and route grade p95 ≈14–17.5 degrees.
- New ground flora is rooted and seeded, reflecting terrain and existing growth; shore reeds, scrub, rubble and wet pockets make the relief legible. The puddle shader samples world-space reflection scud and rain rings, not opaque painted white polygons. Actual depth texture and terrain height field drive near volumetric fog, drifting banks, rain and spindrift. Calm/storm densities ≈0.020/0.041 plus localized fog; 592 desktop, 370 touch-width actual ground impact samples, max error <0.000001 m at all 3 viewport sizes (1200/390/320). Stable art seed unaffected by simulation RNG. No WebGL/JS errors.
- Real animal models use the MIT Three.js BufferGeometryUtils addon, merged original shapes plus GPU instancing for articulated rat legs/tails, bird wings, insect wings, and actual nests. New worlds have 5 rats, 4 birds (2 perched, others approach from offshore) and 9 insects; existing saved IDs/biology preserved. Two 300 s real ecology replays: seeds 19/777 recorded 13/17 births, 7/11 deaths and 7/11 predations; zero unlogged births or duplicate/missing rendered IDs across 60 sampled frames and exact save restoration. No synthetic animals or screen-attached wildlife. Actual close-up and robot-eye captures inspected; terrain and atmosphere better read at desktop and touch widths.
- Full regression: all 18 roles × 8 seed topology tests, terrain/foundation, versioning, keyboard/touch/chase, real winch and autonomous work, four 1800 s progression replays (exact same resource/placement/robot results as previous revision), WebGL context loss, AUTO isolation/restart, geometry, ecology, weather and original v0 gameplay. 45-tile local Chrome frame-callback test 163 callbacks each over 3 s at 1200/390, median 16.7 ms, p95 16.8 ms; not a GPU or physical-phone throughput benchmark. No v0 changes or paid model calls.

### V1 colony life cycle (2026-12-23)

- Real robot wear controls the visible chassis: new, scuffed, damaged, failing, disabled and stripped states have different geometry/materials. At health 1, .65, .40, .19, measured actual speed 1.280, .966, .742, .554 tiles/s and distinct chassis hashes at the same position. A paid repair restores the machine and render even while its one-time wreck ledger flag remains set. All 18 building roles × 8 seeds × 4 wear stages: 58,757 closed solid components, 401,294 outward faces, footprint max 1.735 m. No duplicate material from a repaired ruin.
- Manual diagonal crossings record both actual cardinal edges, and repeated manual trips visibly form twin mud/tread paths; eight crossings gave matched opposite-edge wear 1.0, and storm decay removes tread patches. 337 track triangles on the four-tile fixture follow exact terrain support (max 0.0101 m offset). More rooted scrub, depleted/heaped charred scrap and degraded deck surfaces, actual failed utility stubs. Eight recognizable junk families; actual pile IDs/count/fuel, scrap records and cargo shape persist; material yields unchanged. Raised topography, puddle seam and support invariants retained.
- Real suppression, not cosmetic: healthy uncontained structure collapsed after 64 simulated seconds, one finite wreck, no stock mint, both utilities lost, permanent char footprint and blocked foundation. Actual autonomous extinguish/work reduced ignition .9→.8797 before finishing at zero; 33 water streaks, 12 steam billows, bounded flames/embers and lights. After suppression, flames/jet/lights zero. Actual burning cargo has localized effects; clearing/reset removes them. Tested desktop and touch at 1200/390 without shader errors.
- Two real uninterrupted 5400 s seeds (19 and 25): 7/8 new units, 5/6 failures, 3 live robots in each sector at the end; 57/51 land tiles; up to 33/32 traffic-worn cells, 15/22 overgrown cells, 6/5 real occupied scrap piles; 5/7 wreck bundles created, 4 each stashed and 4 each recovered. All 4 assembly stages, stages 0–4 (and stripped stage 5 in seed19), actual carried loads and carcasses rendered during the longitudinal simulation. Naturally occurring construction, destroyed Unit 01 and replacement Unit 05 were captured in seed25. No simulation economy or wear-rate change.
- Full regression: versioning, v1 keyboard/touch movement, real winch, four identical 1800 s progression records, context restore, AUTO controls/restart, geometry, ecology, weather, new lifecycle/repair/fire tests, original v0 gameplay. Additional focused rerun after final cargo/signature/weather-light changes. Local mature 45-tile Chrome 1200/390 frame callbacks 162/161 over 3 s; p95 16.7/16.8 ms (not a physical handset or GPU throughput benchmark). No paid model calls or v0 changes.

## Scrapyard arrival, auto overview and physical shoreline retrieval (2026-12-23)

The initial sector is an abandoned yard, not clean bare soil. The five actual
starting heaps contain 20–24 unique finite one-unit loads across 23 tested
seeds. Three loads are directly recoverable; most require their actual
processing chain. Starting inventory is still zero. All free cells,
heap frontages and machine access remain connected, with 12–18 reachable
shore tiles; new seed viewpoints contain both industry and a visible heap.
After five simulated minutes of seed 19, actual abandoned load records
decreased from 21 to 12. Existing saved worlds are not reseeded. Rejected
material returns to reachable heaps; the narrow replacement reserve protects
two metal and one plastic only when an operational reachable mill can make
a replacement and the colony's remaining units are endangered. It is an
allocation policy, not additional inventory or immortality.

Natural 90-minute browser simulation, no injected stock or hazards:

| Seed | Surviving robots | Births | Failures | Wrecks recovered | Result |
|---:|---:|---:|---:|---:|---|
| 19 | 3 | 8 | 6 | 5 | Survived |
| 25 | 4 | 8 | 5 | 5 | Survived |
| 777 | 0 | — | — | — | Extinct at 44m33s (baseline stranded at 33m31s) |

Seeds 19/25 separately passed the full rendered lifecycle check, including
all four real commissioning stages, all six wear stages, visible disabled
units, finite carried loads, 30 tracked cells each, peak overgrowth 18/21,
166/16 actual fire samples and actual recovery. Four 30-minute replays
passed deterministic progression, no invalid or diagonal movement, and
zero building clipping. Larger seeded rocks, irregular low debris, vegetation
colonies, wet mineral patches and metre-scale closed piles add coherent detail
without modifying the physical stock ledger. Five-load measured mound height
1.355 m, one-load .437 m; sampled ground interpolation remains exact up to
floating-point precision. Four fixture tiles had 12,681 finite triangles,
15 precisely shared-edge vertices, and tread patches within .0101 m of ground.
Puddles are clipped to the depressed terrain and reflect cloudy sky/rain.

AUTO zoom keeps the single AUTO control; desktop wheel/plus/minus and
actual CDP mobile pinch zoom from sensor to high orbit and back. The whole
seed19 land footprint fits the camera at maximum zoom on 1200/390/320
viewports (maximum projected absolute x .484/.745/.741), the selected
robot remains visible overhead, no movement inputs are issued, and toggling
AUTO off restores the sensor view. The old v0 restart and independent saves
remain unchanged.

Three seeded live haul checks measured maximum cargo displacements .093,
.070 and .068 m per 25 ms; maximum pickup handoff jump less than .001 m.
The connected hook targets a real mesh vertex, and rope samples and cargo
vertices clear the measured terrain. The active haul is reproducible
after save/reload and removed on transfer/reset. The float samples the
same wave model as the rendered sea (weather severity transitions can
differ slightly). The constrained animation is not a general physics solver.

Waterline field extracted from 3,535 actual shore segments for seed19;
directional swell/chop, localized broken surf, rain and actual cargo wakes
are visible. Ground-depth local fog and a distance-to-island overview mask
leave the island legible and distant periphery black. Actual host Chrome
320/390/1200 viewport tests passed WebGL and grounded rain tests. Callback
p95 approximately 16.7–16.8 ms in sampled desktop/mobile-view runs, not a
physical-device benchmark. Matched before/after actual renders were checked
at sensor/chase, with no new paid calls or external assets.

## Organic reclaimed coast, anchored lighting and actual animal refuges (2026-12-23)

The nominal simulation cells and economic manifest are unchanged. Continuous
shared seeded coastal rings extend into irregular natural shelves, headlands,
strata and talus, with recognizable stranded trash deposits on inaccessible
edges and layered mixed rubbish collected at the base and corners of real
structures. Service approach lanes remain clear. Physical headland widths
vary from zero at tight concave corners or newly built decks to about 3m;
the original occupied footprint is never eroded away beneath the crawler.
Ground terrain and supports still use the exact emitted triangles. 120 seeded and explicit coast topology cases are closed, deterministic and non-crossing; 16,667 fixture triangles produced 15 exactly shared edge vertices. Off-grid apron/talus support is spatially indexed from the emitted triangles, so floating salvage rests on rock shelves when stranded and the actual rope and payload do not pass through them. Extended physical haul tests passed 3 seeds, including sampled mesh and rope clearance, save/reload, bounded transfer and no teleportation. AUTO
camera framing uses actual generated static mesh extents, not only the
logical tile rectangle. The maximum outward framing includes the actual
coastal and industrial geometry at 320/390/1200 viewport widths.

The close fog mask uses the organic outer contour instead of the grid; the
sea and distant geometry disappear by 4.15 m beyond its actual edge in
overview, previously 7 m beyond the grid. Under storm conditions, identical
bright test fixtures at the island edge remain visible and far geometry
5.2–5.4m beyond the actual contour becomes black. Real nearby waves and
surf remain visible. Coast texture cache persists across visual-only terrain
rebuilds, and ground-height and rain contact fields refresh separately.
Matched actual shore/day/night/storm and overview views inspected.

Fixed three light defects: island directional shadow projection previously
moved with the robot and had a fixed limited footprint; practical lamp
positions previously switched with player proximity; inspection lamp
previously aimed from a displaced origin with distracting near-field
hotspots. Now stable directional coverage encompasses the colony, real
downlight mounts retain positions and fade on operation/health changes,
and the current heading and physical lamp origin determine a shorter,
softly focused shadow-casting beam. Puddle direct reflection is restrained.
Six actual 19/777/25 seed/viewport pairs passed stable lamp/frustum under
robot movement, current AUTO heading, forward mounting, true shadows and
failed fixture fading to zero. Maximum normalized shadow coverage
.558–.650 (within the actual atlas); 36 matched light renderings inspected,
no shader/page errors.

Real rat and insect shelters derive from deterministic persistent descriptors
beside completed buildings, including open entrance and interior points.
The corrugated roof and sidewalls have actual geometry; crawler support is
the roof, while an entering animal follows the bare triangulated ground
underneath. Rats and insects approach, crawl in, rest, back out and leave
the same entrance. No visibility toggle or invented animal. Roof raycast
hits opaque metal before the hidden actual mesh, preserving continuous
body position and identity. In 150s natural trials: seed19 completed 7 rat
and 25 insect cycles, seed73 11/21 (mobile-sized), seed777 11/23. Maximum
occupancy one per narrow refuge, no teleportation, actual body beneath
the roof sampled 58/61/68 times respectively. Same resting rat persisted
exactly across reload and walked out; old-save animal coordinates/IDs
preserved. Existing ecology 300s browser tests for seeds19 and777 passed
birth/death/predation/continuity/restore; biological changes consume no
colony materials. Two independent 90-minute seeded colony lifecycle
runs retain previous economic outcomes: 8 births each, 6/5 actual failures,
3/4 alive, 5 recovered wrecks each. 30-minute deterministic evolution,
physical salvage, actual fires, wear, collisions and save/reload all passed.
No additional paid model calls or external art assets.

## Fix the actual upper island and grown deck silhouette (2026-12-23)

The player's screenshot revealed that earlier work widened the submerged
coast and lower rock shelves but still left mostly ruler-straight upper
soil/deck faces. Native upper surface points now follow a seeded, shared,
macro-scale profile for broad headland curves, slopes and irregular exposed
deck margins. The new deck rim is made of sloped, torn and riveted steel
fascia in a restrained corroded palette, not an artificial outlined border.
Every original logical walking cell remains covered. Expanded upper and lower
triangles all share physical support, including off-grid cargo and cables;
the simulation cell geometry, economy, and save format do not change.

Actual naturally evolved browser views (not synthetic playfields):
seed19 at 278.025s, seed25 at 70.025s, seed777 at 278.025s each had a robot-built
marine platform sharing a native shoreline, with two or three exposed sides.
At the screenshot-like near-overhead camera, measured true upper contour
endpoints all match emitted top-mesh vertices within 1mm.

| Seed | Natural mean departure from nominal edge | Deck mean departure | Deck segments >.25m from grid |
|---:|---:|---:|---:|
| 19 | .753m | .612m | 87.8% |
| 25 | 1.274m | .528m | 72.6% |
| 777 | .812m | .454m | 68.6% |

Native maxima 2.50–2.61m; deck maxima 1.20–1.39m. The previous upper profile
varied by only centimetres. Both waterline and upper ring cases tested:
240 closed non-crossing contours, 25,088 consistently wound upper triangles,
10,816 dense nominal-footprint support samples, 3,832 displaced off-grid
triangle centroid cargo queries; maximum measured terrain interpolation error
2.44e-15 metres. Three distinct real natural-growth views and matched
intermediate AUTO views inspected. Existing movement, auto zoom, exact
geometry, hauled cargo/rope, animal refuge, weather and fog tests passed.

The intermediate overview also exposed hard rectangular patches in the
marine haze. The distance raster previously evaluated a five-metre box but
encoded an eight-metre range; this caused an abrupt artificial distance jump.
The corrected saturated Euclidean field follows the actual generated
contour throughout the full range. Dedicated convex, rotated and concave
raster cases had maximum absolute quantization error .01569m and adjacent
step .25099m (pixel scale .23448m). Intermediate AUTO zoom now drives the
island-local opacity continuously even below the high overhead camera;
the close manual sensor remains unmodified. Actual 1200/390/320 WebGL depth
mask, near/distant geometry and rain tests passed. Callback p95 16.8ms in
sampled desktop/mobile-size Chrome on host; not physical handset FPS.
No paid calls and no external assets.

## 3-D hexagonal terrain and scrapyard overhaul (2026-12-23)

The player's wider AUTO screenshots showed that rounding the square upper
rim was insufficient: the colony still read as a flat jigsaw slab. Replaced
the ground topology with complete, shared, seeded hexagonal terrain patches
with warped shared edges and variable submerged slopes, rather than
clipping square meshes or painting six-sided outlines. Native ridges,
ravines and broad changes in elevation are part of the physical geometry.
Logical square lots, resource ledger and persisted game state remain intact;
actual sampled geometry supports the existing navigation, rope and cargo.
Building pads stay level; traversable crossings are graded into the terrain.
The same continuous geometry defines the atmosphere's waterline and height
field; larger, irregular collapsed scrap banks with recognizable industrial
waste occupy non-travel shoulders and do not mint resources.
The camera frames actual above-water geometry from a more oblique angle.
Raking directional light casts true terrain shadows; the dark offshore
fade preserves broken surf rather than glowing a uniform cyan strip.
No paid model calls or external art assets.

Validation: 1,129 complete physical hex cells (6,774 sides, 3,168 shared
sides), 31,104 lower faces, 240 closed noncrossing contour layouts,
51,516 upper triangles, 10,816 nominal coverage samples and 31,681
off-grid support queries. Exact triangle support error < 1.1e-14m;
waterline at -1.50m, native mixed-fixture elevation span 3.48–6.44m.
3,840 durable route samples: 95th percentile 16.05°, instantaneous
maximum 34.77°, sustained one-metre maximum 25.49°. Fresh and grown
browser seeds 19/25/73/777: maximum sustained crawler support grade
26.94°; no sampled route exceeded 40°. Foundation error .0091m; water
surface vertices stay on or above terrain. Naturally built coastal decks
passed the actual upper-geometry test at three seeds. Raised the actual
robot wrist/pincer geometry and matching cargo anchor for sloped ground;
seven actual casts/hauls/settled cargo transfers tested across desktop
and mobile-sized viewports with free cables, cargo clear of the mesh,
continuous pickup, exact reload and reset. 23 seeded scrapyards retained
five finite accessible heaps and 20–24 unique starting loads. Two
90-minute colonies retained previous economy outcomes, eight births each,
six/five failures and three/four surviving robots; actual assembly, wear,
material recovery and fire effects observed. Desktop/mobile WebGL controls,
weather, overview, depth-masked ocean, shadows, lifecycle and v0 routing
checks passed. Host Chrome animation callback p95 16.8ms at 1200/390/320
viewports (not a physical-phone frame-rate guarantee).

## Natural maritime landfill (2026-12-23)

The owner's aerial reference called for a coherent rocky island, gently
eroded shorelines, overgrown hills and ditches, worn dirt corridors, and
an enormous amount of rubbish rather than sparse debris on a tiled slab.
The new physical terrain removes discrete ring-height drops and introduces
shared rounded waterline curves, a continuous slope envelope, lower
coastal lots, naturally varying headlands, actual shallow pebbly coves,
layered grounded rock outcrops, broad terrain relief and graded access.
Actual hex support and logical simulation/save compatibility remain.
A coherent seed-dependent deposit field adds deep consolidated raises
(up to ~1.6m before grade/foundation blending) and irregular low supported
debris layers. New original procedural textured refuse material, individual
fragments and large nested objects are distributed throughout the actual
landscape, not just one pile per logical tile. Only genuinely stored salvage
counts toward finite inventory. Actual paths follow existing traffic; future
routes always remain accessible. Retain natural vegetation and the ongoing
ecology/colony lifecycle.

Water uses 16m actual-contour distance, sampled submerged terrain, moving
swell and wind chop, shallows and broken shore foam. Daylight reveals
nearshore water without painting a uniform neon rim; nighttime and distant
map edges remain dark. Daylight fill reveals rock fractures and refuse
without changing night lighting or actual facility power. The overview
is more oblique. The salvage arm has a real shoulder hinge and rises
during cast/pickup; the same mounted claw defines the hook and load anchor.
No paid model calls or external runtime art.

Validation: 240 closed coast contour cases, 51,516 upper triangles,
10,816 nominal coverage / 31,681 off-grid exact support samples;
max height interpolation error 3.2e-15m. Coast mantle slope p95
42–48° across three mixed layouts (previous 68–74°), <0.05% of
triangles exceed 60° (previously 9–19%). Physically shallow beach
area 97–167m². 3,840 route samples p95 15.52°, max 30.9°, sustained
27.3°. Four fresh generated seed landfill material meshes alone
had 7,551–9,861 triangles and 299–420m² summed projected surface
area; actual finite heaps stay five / 20–24 loads per 23 seed check.
All seven actual haul tests pass continuous pickup, rope and cargo
clearance, saved mid-haul restore and reset. Real desktop/mobile
movement, AUTO camera, grown coastline, geometry, wildlife refuges
and ecology, weather, sea reveal, fire, wear/repair, 30-minute
deterministic evolution, versioning and frozen v0 gates passed.
Actual calm day sea samples 5–8m offshore remain visible at 1200,
390, and 320 widths, distant samples 15.5–20m remain dark during day
and night. Host Chrome callback p95 16.8ms at the tested viewport
sizes; not physical-device performance.

### V1: traffic forms preferred paths through landfill

Only completed cardinal crossings add reciprocal directional wear. The
same shared edge decreases autonomous route cost and increases physical
speed by up to 18% (15.3% less travel time); manual control gains traction
without automatic steering. Unpaved traces remain slower than paved roads,
blocked routes receive no bonus, and erosion removes it. Route planning
alone grants nothing. No inventory or construction resources are created.

Actual game test on seeds 19, 25 and 777 (including 390px touch viewport):
eight crossings clear the previously completely landfill-covered sample
strip, with 0.9992 reciprocal wear and unchanged stock/five finite heaps.
The worn-route fixture selects the previously unused branch after real
crossings; traversal falls from 32 to 27 fixed ticks, and blocked detour,
storm erosion, save and reload pass. Four 30-minute runs (three seeds,
one repeat) pass; two 90-minute lifecycle runs survive with real robot
births, failures and wreck recovery (seed 19: three living, eight births,
six failures; seed 25: one living, five births, five failures). No paid
model calls. V0 is unchanged.

### V1: a continuous mixed rubbish landscape

More dense, weathered, asymmetric landfill now reaches the dry rocky
slope and wraps the edges of foundations and heaps, rather than stopping
at the rectangular logical cells. Physical foundations remain level under
the objects, with rounded soil transition; reclaimed slab edges blend
into dirt and rock. Sprouts and mossy clusters are rooted in actual
landfill relief, with embedded rubble and damp puddle rims. The coastal
profile gains seed-dependent headlands and inlets. Worn tracks continue
to clear the same surface. Low slate is embedded against actual hillside
height rather than perched above the downslope side.

Four fresh seed comparisons (19, 25, 777, 101, including coarse touch):
the summed horizontal projection of visible landfill on traversable
unoccupied nominal lots divided by the lot area rises from 0.52–0.78 to
0.85–0.89. Across the whole dry island, the summed landfill projection
rises from 299–420m² to 880–910m², including 359–382m² beyond nominal
lots (previously 3–8m²). These are projected triangle sums, not unique
covered area or recoverable stock. Five actual finite heaps remain
unchanged. In the exact-support fixture, low-rubble rise max .234m,
foundation error max .00445m, no water below ground, 19 identical shared
edge vertices. No paid model calls; frozen v0 preserved.

Matched Chrome host callback cadence across 1200/390/320 viewports
remained p95 16.7–16.8ms over three seconds, with no WebGL errors;
this is not a physical handset performance claim.

### V1: continuous natural waste margins and weathered fragments

Refuse height and coverage now sample shared nearby actual access edges,
building foundations, heaps, reclaimed decks, basins and refuge entrances
in a common world-space field, rather than switching the field abruptly
at the nearest logical lot boundary. Actual foundations, navigable lanes
and the finite salvage ledger remain distinct. Worn routes clear the same
continuous mask. Smaller folded, muted fragments and irregular tied
waterlogged sacks are mixed with the existing recognisable scrap, rock
and vegetation; the scene no longer depends on large flat bright chips.

Six mixed-layout seeds, 13,776 two-millimetre cross-boundary comparisons:
maximum surface and raised overlay mask change .00959 (normalized).
Occupied building/heap cores and crawler clearance remain zero. Four
fresh seed coverage tests: 85.2–88.6% summed projected landfill area
relative to open lot area; 872–901m² whole-dry-island projection,
359–382m² off nominal lots. These are triangle sums, not unique coverage
or usable inventory. Exact shared foundation, puddle, terrain support,
240 closed coastal topologies, seven seeded manual hauling scenarios,
30-minute seeded evolution and v0 smoke passed. Host Chrome three-second
callback p95 16.7–16.8ms at 1200/390/320; synchronous fresh-seed builds
roughly 0.98–1.25s versus 0.84–1.08s on the preceding version, not handset
performance. Actual matched day/night sensor, chase and overview views
checked for visible terrain and console errors. No paid model calls.

### V1: water-cut puddles and eroded banks

Seeded asymmetric, lobed spill contours define real shallow terrain
depressions, sinuous runoff cuts, broad eroded banks and irregular clumps
of reeds, sediment and half-buried fragments. Neighboring physical hex
batches use the same basin shapes and water levels; no static circular
decals or invented resource. Basin water is clipped against the exact
support triangles, with depth in metres supplied per mesh vertex.
Shallow silt, cloudy reflected sky and actual rain ripples shade the
liquid; dark night lighting and actual travel grade stay intact.
Cached spill levels avoid repeatedly sampling shared basin edges.

Six mixed plate fixtures: 2,816 emitted wet triangles, 48.60m² projected
water, 6.88m² shallow (<2cm average triangle depth), 27.92m² deep (>4cm
average), deepest 17.42cm, 2.22e-15m exact depth/support error, no water
outside nominal land or below the triangulated bed; separate-depth pool
interior overlap checks passed. Four
fresh actual seed samples (19,25,777,101): water projection 11.58–14.93m²
vs 9.06–12.58m² (15–28% more across paired seeds); shallow sediment
1.84–2.18m², sampled water visible from above at 86–96% of tested deep
triangles, real day/rain/night shader samples and no WebGL errors.
Dense landfill projected/open-lot ratio remains 84.8–88.0%; finite heaps,
worn routes, exact foundation and actual hauling preserved. 30-minute
seeded colony evolution passed with zero invalid/diagonal movement.
Matched Mac Chrome callback p95 16.7–16.8ms at 1200/390/320; fresh
synchronous builds 1.00–1.53s compared with 0.97–1.20s preceding build in
the test session, not a physical handset performance claim. No paid
model calls.

### V1: windward surf and sheltered coves

The previous shader traced closed, cell-shaped foam and nearly uniform
runup around rocks. Incoming windy packets now curve toward the real
waterline, with bathymetry-weighted crest bands, varied wind-advected
foam filaments, and an intermittent contact fringe. Upwind samples of
the existing island distance texture attenuate waves in sheltered
water. This is a visual approximation, not a fluid simulation; sea mesh,
drift mechanics, hauling, coastline generation and saves are unchanged.
Seabed shading stays anchored under moving water.

The actual WebGL shader, rendered to an offscreen target with the actual
terrain textures, was sampled for seeds 19, 25, 777 and 101. Mean coastal
wash was 3.6–6.7 times stronger at independently selected open windward
samples than sheltered samples in storm conditions; storm wash was
2.3–3.2 times calm wash. 30.0–34.6% of near-shore samples changed by
more than five 8-bit diagnostic levels over 1.1 seconds. Over 65,000
far-water samples per island had zero shore wash (floating-object wakes
disabled only for the diagnostic). No saved-state changes or WebGL
errors. Matched actual overview/shore captures inspected in day, storm
and night on two seeds; cellular white outlines replaced by broken
crests and streaks, lee coves remain calmer, and distant water and night
stay dark. Actual coast distance, grown shore, rain, sea daylight,
seven seeded physical hauls, manual desktop/touch play and work, AUTO
zoom, context recovery, 30-minute seeded evolution, v0 smoke and
versioning checks passed.
Landfill coverage and actual track clearing remained unchanged. Matched
host Chrome 3-second frame callback p95 was 16.7ms at 1200/390/320 on
both builds; fresh synchronous rebuilds 0.96–1.24s on candidate versus
0.96–1.24s baseline in this session, not physical phone performance.
No paid calls.

### V1: weathered, bevelled coastal rock

The irregular coastal outcrops retain their anchored four-rim structure
but each radial corner is chamfered, outward normals are blended across
nearby faces (not across severe fracture edges), and pigment/UVs are
continuous at shared vertices. Geometry, not a painted decal, softens
the visible outline. Muted geological bands, damp intertidal stains,
mineral grains, lichen, salt traces and fine cracks replace flat angular
faces with disjoint texture axes. A sparse independent seed places
rooted scrub and tiny exhausted scrap fragments among the dry rock
crevices without reserving new logical lots or changing inventory.
Existing procedural outcrop placement, coast and terrain seed, roads,
shore heights, water model and finite resource mechanics remain intact.
Every revised outcrop facet is indexed for physical apron support.

Four mixed layout seeds: 17,654–24,892 actual emitted bevel facets,
44.2–44.6% of emitted vertex normals differ measurably from their face
normal (cosine <.995); minimum face/vertex-normal dot .9417, no
disagreement in pigments or UVs at shared vertices. The actual apron
support was at or above every sampled facet centroid, exact for
9,899–12,461 per seed with others overlapped by rock/terrain. Intertidal
vertex color mean 65–67 versus dry rock 89–93 (8-bit RGB average).
The actual four fresh island renders retained the previous dense
landfill projection (84.8–88.0% summed projected/open nominal lot area,
not unique coverage) with ~3–4% additional total triangles. Actual
matched captures of shore/overview and sensor/chase in day/rain/night
retain the low light, weather and recognizable salvage. No paid calls.
Matched host Chrome 3-second frame callbacks: p95 16.7–16.8ms at
1200/390/320 on both versions; synchronous fresh builds 1.09–1.34s
versus .98–1.21s baseline in this session. Physical handsets untested.
All local terrain, 240 closed coast contours, shore distance,
landfill seam/water/coverage, track clearing, surf exposure, grown coast,
seven physical haul seeds, 18-role geometry, sea-day and local fog,
wildlife shelters, desktop/touch play and work, AUTO zoom, WebGL
context restoration, and 30-minute seeded evolution passed.

V0 smoke and root versioning checks also passed, unchanged v0 files.

### V1: crumpled rubbish and torn weathered fabric

Small and wide refuse sacks now have irregular compressed lobes,
continuous creases, off-centre pinched necks, folded shoulders and
thin seam/tie geometry. The torn sheet has an irregular notched outline,
a lower textured hem and two rings of creased material, draped at every
vertex against actual terrain/heap support when placed there. A seeded
dirty polymer/fabric map, normal map and variable roughness replace the
old smooth uniform-colour plastic; discarded fragments are mixed with
corroded metal and ragged dull paper rather than solid angular
confetti. The extra surface faces represent existing exhausted waste,
not additional collectable material. Existing real load sizes, seed
positions, clearing, finite inventory and actual raised landfill
geometry are preserved.

Twelve seeded soft object topology fixtures (four seeds x three types):
1,112 emitted faces; sack edges pair into closed geometry, tarps retain
open torn edges and stand .006–.12m above the sampled sloping support
in the fixture. Shared vertices have matching pigment/UV; unit normals
with minimum face dot .9195 and ~78.8% measurably blended. Burned
variants remain finite. Four actual WebGL seed/view tests (19,25,777,101,
desktop and touch): 116,010–204,097 fabric triangles, zero invalid/
degenerate faces, textured nonmetallic shadow-casting material,
~1,888–1,969 distinct quantized vertex tones, five finite starter heaps,
zero initial stock, unchanged saved state, no GL errors. The projected
landfill area remains 84.8–88.0% of open nominal lots (triangle sums,
not unique coverage); actual total rendered geometry rises ~8–11%.
Matched sensor, chase and overview views in day/rain/night show less
uniform blue plastic, softer crumpled masses, grime and broken edges
while retaining dense refuse and dark industrial lighting. Host Chrome
callback p95 16.7–16.8ms at 1200/390/320 for both; synchronous seed
rebuilds 1.26–1.54s vs 1.12–1.37s baseline in the matched session.
Physical handset performance not tested. No paid model calls.
All local terrain/coast/distance/crag/landfill seam/physical water and
fabric fixtures, real landfill/traffic/scrapyard (23 seeds, 20–24 finite
loads, old saves), eighteen building roles, seven physical hauling
seeds, actual wet hollows, grown-edge, surf, sea-day, shelters,
desktop/touch play, work, AUTO zoom, WebGL restoration, 30-minute
seeded evolution, root versioning and v0 smoke checks passed. V0
files unchanged.

### Torn roofing and crushed appliance shells (metal1)

The seeded scrap family now uses actual thin, corrugated steel, asymmetric
torn ends, ridge creases, folds and continuous oxidized vertex colors instead
of a flat block with separate rods. Crushed appliances have deformed open
steel shells, dark interior floors, irregular folded rims and broken grilles.
The shared rough, textured, shadow-casting material suppresses overly shiny
metal. The original caller RNG consumption and cargo envelope are preserved;
no landscape layout, finite inventory, collision or sim change.

Pure tests (`v1-scrap-metal.mjs`): twelve seeded fixtures, 1,416 consistently
oriented closed-shell triangles, no invalid/degenerate faces, continuous
sheet UVs/tones, 230 distinct per-fixture sheet colors, rib top height
<= .110 m in unit models and appliance rim heights .285–.313 m.
Four real WebGL tests (`v1-scrap-metal-view.cjs`, 19/25/777/101 across
desktop/mobile viewports): 53,956–81,532 actual corroded scrap triangles,
3,127–3,617 different quantized tones, zero invalid/degenerate faces, no
WebGL errors, no state change or free resources. Matched total geometry
+6.2–6.7% in those views; initial landfill surfaces remain 84.8–88.0%
of open nominal lot area (triangle sums, not unique coverage).
Matched near sensor/chase, heap detail, and island/shore day/storm/night
show less shiny rigid sheets and visibly torn hollow appliance boxes.
Mac Chrome viewport callback p95 16.7–16.8ms for both at 1200/390/320;
initial rebuild 1.34–1.62s versus 1.22–1.54s baseline in matched session.
Not a physical phone benchmark. No paid model calls.
Passed final local terrain/coast/distance/crags/landfill seams, physical
wet hollows, fabric and metal fixtures, actual coverage and track clearing,
23-seed finite scrapyard and old-save checks, all eighteen building roles,
seven physical hauls (including corrugated cargo), grown shoreline, surf,
sea-day, persistent shelters, desktop/touch play, manual work, AUTO zoom,
WebGL context restore, 30-minute seeded evolution/collision invariants,
root versioning and v0 smoke. Frozen v0 bytes remain unchanged.

### Broad weathered salvage heaps (heap1)

The actual finite load piles now have one joined, irregular, seeded
multi-lobed mantle rather than overlapping steep cones. Each perimeter
settles to underlying triangulated terrain, with damp pigment, loose
fragments, stones and scrub at the toe. Static scrap is rigidly tilted
toward the sampled actual slope and inset using sampled shell/rod
contact heights; flexible tarp remains draped to the bed. This is
visual placement, not a rigid-body simulation. Cargo geometry/physics,
inventory, paths, world height and simulation are unchanged.

Six representative five-load fixture seeds (19,25,777,101,8,257),
50mm sampled core envelope vs metal1: area above 3cm grew 4.7–20.8%,
crest excess height fell from 1.46–1.54m to .99–1.06m, and p95
slope of the raised excess height decreased 69.5–72.7° to
59.5–61.7°. This is a sampled visual heightfield, not a physical
mass/volume conservation claim. Lower, broader piles still represent
the exact finite stock records. Pure geometry tests: eighteen load/
depletion/burn fixtures with 162 consistently oriented faces each,
one 18-edge boundary, continuous shared colors, exact interpolated
support error <1e-15m; all sampled rigid pieces contacted the surface
and max emitted sample extent 2.004m from the blocked lot center.
42 rigid contact fixtures preserve pairwise tip-to-anchor distances.

Four actual desktop/mobile WebGL seeds: all 3240 expected core
triangles present in the actual runtime mesh (5 initial piles each),
874 sampled seated rigid pieces including the replacement smaller
fixtures, highest sampled minimum clearance -0.015m, max sample
extent 2.012m from the lot center. A one-load fixture triggers the
real rebuild, reducing measured core volume and replacing all 162
old faces with all 162 new faces; initial stock/saves unchanged.
Real finite recovery tested separately. No GL errors. Dense actual
projected coverage of open nominal lots unchanged 84.8–88.0%
(triangle sums, not unique coverage); matched total geometry slightly
lower (~0.2–0.4%). Matched actual heap close and normal sensor/chase
views show less upright/perched scrap and broader connected heaps,
while retaining the dense surrounding landscape.
Mac Chrome callback p95 16.7–16.8ms at 1200/390/320 for both,
synchronous seed rebuilds 1.31–1.66s vs 1.28–1.67s baseline in
the matched session; physical handset untested. No paid model calls.
All final local terrain/coast/distance/crags/landfill seam, water,
fabric/metal and new heap fixtures and actual heap/metal/fabric
render checks, coverage and track clearing, 23-seed finite scrapyard
and old saves, 18 building roles, seven actual drifts/hauls, physical
wet hollows, grown coast, surf, sea-day, shelters, desktop/touch play,
manual work, AUTO zoom, context restoration, 30-minute seeded
evolution/collision, root versioning and v0 smoke passed. Frozen v0
unchanged.

### Mechanical work, wetlands and wind sea (`stormworks1`)

Dec 24: three isolated visual changes combined and tested against b5c4921.
The winch now renders eight-sided braided steel tube rings around the
existing 24-span support-constrained physical cable, with a detailed
hook/latch. Robot build/repair/fabrication and utility jobs emit short
ballistic hot ribbons from the actual manipulator claw (burst and cool,
no added resource or physics state). Two actual job seeds: ring center
error <= 0.000001m, radius 10.75–12.5mm, minimum sampled terrain gap
-3.2mm, spark origin matches claw, max range .66–.68m, cleared on job end.
Seven physical cast, haul, transfer and save/reload seeds passed.

World-space wet/mud/growth/mineral patches add scrub and embedded cobbles
among the dense landfill, wet bank edges and muddy silt. Three mixed
fixture seeds: green foliage triangle counts +7.5–18.9%, in richer patches
+19.9–27.2%; slate detail +13–40.5%. Landfill face counts, support and
physical routes unchanged. Actual four-seed summed projected coverage
84.8–88.0% (not unique area), finite stock and real track clearing preserved.

Ocean uses dark slate/green troughs, coherent bend and travelling wave
fronts, crossing reflections, irregular surf, and sparse storm whitecaps.
Four actual shader fixture seeds: wind-direction variation 78–88 vs
cross-wave 16–18 on the 8-bit diagnostic; offshore storm cap fraction
1.97–2.40%, approximately 6.6–6.8x calm. Existing sheltered/exposed
surf, far wash zero, day/night visibility and local fog gates passed.
Visual shader, not a fluid simulation; drift and support unchanged.

Full combined real browser render comparisons at desktop 1200 and
390/320 touch viewport in day, rain/storm, night, manual chase/sensor and
AUTO overview; no page/GL errors in these captures. Actual job views
checked for visibly clearer cable and white-hot flashes, and the mixed
terrain and wind sea for improved visual integration. Host Chrome
callback p95 16.7–16.8ms for both, 180–181 callbacks / 3 seconds;
fresh rebuilds 1.35–1.64s baseline vs 1.40–1.72s combined, not a physical
handset benchmark. All final pure terrain/coast/distance/crags/seams/
water/fabric/metal/heaps/wetland and actual focused mechanics/waves,
physical haul, surf, sea-day, local ocean fog, lighting, weather, heaps,
coverage, traffic, puddles, scrapyard, 18 roles, grown edge, shelters,
play, work, AUTO zoom, context recovery, 30min evolution, versioning
and v0 smoke tests passed. Frozen v0 unchanged. No paid model calls.

### Settled, battered landfill scrap (`settled1`)

Dec 24: the largest exhausted-landfill objects now seat against a
two-pass spatial index of the actual emitted overlay triangles across
physical hex groups, not just the nearest nominal tile's support.
A rigid slope-aligned frame and percentile contact inset make tyres,
CRT cases, appliances and other large remnants lie against the waste
banks instead of perching awkwardly on them. Seeded collapsed rubber
tyres and dented, dished drums add irregular silhouettes and oxidised
pigment. The smaller debris, terrain relief, existing heap loads,
dynamic cargo models, road and collision system, and save/economy
are unchanged. This is static approximate visual seating, not
a rigid-body simulation of every object; rod endpoints include an
approximate radius in the support check.

Eight varied drum/tyre shell fixtures verify closed consistently
oriented nondegenerate geometry and positive volume (280/192 faces).
Synthetic adjacent-group overlay triangles verify exact cross-group
support after reversed insertion order. Four actual browser seeds
(19/25/777/101, desktop and touch viewports) verified 274/302/382/329
seated objects; all 32,551/34,570/44,371/38,200 unique tested non-rod
triangles were found in the real rendered batches. No entirely buried
props by the sampled maximum-gap tolerance, worst minimum sampled
gap -14.8mm; same saved state and stock, no WebGL/page errors.
Matched actual close sensor/chase and overview captures show more
natural slope-oriented large waste and less uniformly cylindrical
drums and tyres; same overall silhouette and density, and no changes
to lighting/weather or ocean effects. No paid model calls.
Four seeded actual projected/open nominal landfill coverage sums
remain 84.8–88.0% (not unique projected area). Matched Mac Chrome
host 1200/390/320 viewport frame callbacks p95 16.7–16.8ms and
181 callbacks/3s both revisions; synchronous fresh seed rebuild
1.51–1.81s vs 1.40–1.75s baseline. Physical handset untested.
All final local terrain/240 coasts/distance/crag/seams/water/fabric/
metal/heaps/wetland, battered-scrap/contact and actual mechanics,
wave trains, seven physical hauls, surf, sea-day, local ocean,
lighting/weather, heap profiles, coverage, traffic, physical pools,
23-seed finite scrapyard/old saves, 18 roles, grown edge, shelters,
desktop/touch play, manual work, AUTO zoom, context recovery,
30-minute seeded evolution, versioning and v0 smoke gates passed.
Frozen v0 byte-identical.

### Marine haze continuity (`marine1`)

Dec 24: the local Qwen4 / OpenCode ACP text review identified differing
asymptotic colours for the finite 288m sea mesh and far sky. Both shaders
now converge on the same marine haze in the lower hemisphere, while a
smooth camera-distance and mesh-boundary extinction term preserves
nearby water and the separate island-relative AUTO overview. This is an
optical correction, not a new ocean or fluid simulation. Actual local
model image input did not work: the recommendation was code-based,
followed by independent paired in-game render inspection.

Tested the actual postprocessed framebuffer looking over the exposed
shore, five sampled columns around the projected mean mesh boundary
(19 vertical pixels, mean of maximum adjacent RGB-channel changes).
Desktop 1200 and touch 390/320, three seeds (19 calm day, 25 storm day,
777 rainy night). On 0–255 channel units, the mean largest discontinuity
fell 36.56–40.56 to 2.24–2.40 (calm), 16.92–20.84 to 5.80–6.92 (storm),
and 8.24–8.96 to 2.32–3.12 (night rain). This local visual measurement
includes sensor grain and rain; not a proof of invisible boundaries at
arbitrary view angles. No change to saved state. Matched actual fresh/
mature manual sensor/chase and day/storm/night AUTO captures at desktop
1200 and touch 390/320 had no page or GL errors. The formerly hard,
angular grey boundary softens into the surrounding haze; nearby surf,
weather and island-relative darkness remain visually intact.
Host Chrome matched frame callback p95 16.7–16.8ms, 180–181 callbacks
per 3s; baseline 1.48–1.82s vs candidate 1.48–1.79s seeded rebuild
across viewports. Physical phone untested. All local pure terrain/coast/
distance/rock/seam/water/fabric/metal/heaps/wetland/battered tests,
the new horizon regression, actual mechanics, seven physical hauls,
wave train, surf, day/night, local fog, lighting, weather, contact,
heaps, coverage, track, water cut, scrapyard, geometry, grown coast,
shelters, play/work/AUTO/context, 30-minute evolution, versioning
and v0 smoke passed. Frozen v0 unchanged. No paid model calls.

### Reclaimed industrial cladding (`cladding1`)

Dec 24: the owner's switch to remote Ollama Kimi produced a usable
image-and-code critique of the repetitive sorting-works façade. Sorting,
control and tide facilities now have individually seeded lapped
replacement sheet assemblies on the clear side-wall fields of both
tiers, mixing coarse horizontal folded sheet, finer corrugation and
plain steel. Staggered seams, clipped corners, folded flashing, fasteners
and short fixing-origin rust streaks describe repair history rather than
a global rust filter. The panels remain below the existing window
frames and clear the corners, access, foundation and fixtures. No new
decorative lights. The small protrusions are render-only and remain
inside the tile footprint.

One-off pinned-baseline comparison of actual architecture output
(28f7c7f vs this build): 18 roles × 8 seeds × 4 wear levels × 4 forced
orientations = 2,304 cases. The original primitive stream was an exact
subsequence in every case, fixture/stack/rotor/anchor/height metadata
identical, all 15 unaffected roles exactly identical; 384 affected
cases added 564–924 primitive calls. The ordinary closed-component
suite passed 576 cases, 68,321 solids, 463,286 faces; max footprint
radius 1.735m. No shared RNG consumption, no simulation or economy edits.

Actual paired calm and storm 1200px and 390px captures of the same
seed, age, weather, camera and building state were reviewed in both
blind orders by the selected Kimi K3.1 Pro cloud model via OpenCode ACP;
both preferred the repaired assembly (B then A), no serious defects
reported. Independent inspection found the broad mismatched repair
panels legible, particularly mobile; windows and door remain readable.
The first plain-sheet trial was too smooth, so the accepted version
uses varied real folded ridges and edge flashing. Matched additional
actual manual sensor/chase and orbit scenes at 1200/390/320 had no
page or WebGL errors. This is a localized construction improvement,
not proof every building's art is finished. Included Ollama allowance
read $262.18864 before the three bounded reviews and $262.12016 after;
shared allowance delta $0.06848, not isolated project metering.

Host Chrome frame callback p95 16.7–16.8ms and 181 callbacks per 3s
both baseline and candidate; seed rebuild 1.41–1.73s baseline and
1.42–1.75s candidate. Physical handset performance untested. All local
closed-building, pure terrain/coast/distance/crag/seams/water/fabric/
metal/heaps/wetland/battered tests, actual horizon, seven physical hauls,
mechanics/waves/contact/surf/day/ocean/lighting/weather/heaps/coverage/
tracks/water/scrapyard/geometry/grown edge/shelters/play/work/AUTO/context/
30-minute evolution, root versioning and frozen v0 smoke passed. No
simulation changes; v0 byte-identical.
Matched day/storm/night AUTO views at 1200/390/320 had no page/GL
errors and retained the existing island silhouette, fog and coastline;
the patch is intended for visible robot-level inspection.

### Discarded machinery / discard1 (2026-12-24)

A Kimi K3.1 Pro Cloud actual-image and source review via the existing
Ollama/OpenCode ACP plan session identified repeated case silhouettes.
A first bank-only pump replacement was mostly hidden at normal view.
The final candidate introduces recessed, flanged volute castings and
abandoned finned electric motors (with broken shafts, terminal boxes
and feet) in some existing occupied-corner scrap banks and in selected
settled decorative large landfill pieces. The volute shape is informed by
[KSB's pump lexicon](https://www.ksb.com/en-global/centrifugal-pump-lexicon/article/volute-casing-pump-1117514);
this is not a functioning utility or new salvage item. No extra
placement RNG calls, no additional inventory or collision objects,
no changes to routes, shelters, terrain, weather or simulation.
The old CRT and cassette shapes remain elsewhere.

216 deterministic seating fixtures across six seeds, two heat states,
three tilts and three yaw angles passed; input RNG tail matches replaced
objects. Finite nondegenerate triangles, positive closed outward casing
and discharge shells, old local envelopes with 1.5 cm tolerance, and
positive exposed extent on sloping support were checked. Maximum observed
local Y 0.3133 and sampled radial extent 0.3226 at unit scale.
Actual four-seed rendered contact parity: 274/302/382/329 settled rigid
props, including 17/16/18/26 pumps and 10/25/29/13 motors respectively;
36,807 / 39,698 / 50,203 / 44,544 expected triangles matched. No fully
buried rigid props or positive minimum contact gaps, unchanged state
and stock in test. Actual orbit captures at 1200/390/320 in calm, storm
and night had no page or WebGL errors. Additional 4.8m normal near
captures used no asset-only staging or post-processing edits.

Two blind order-swapped image comparisons (actual seed 777 daylight
desktop and mobile, seed 19 storm desktop, fixed camera and seed) both
preferred the candidate (B then A). The reviewer cited the open bolted
flanges, cooling ribs, dark end housings and feet among existing weeds
and rubble while preserving visible access; no serious candidate
defects. A foundation-only swap was too subtle; the mix of two
procedural discarded machinery forms is better at real play scale.
Included Ollama allowance read 262.06704 before and 261.99996 after;
shared allowance delta $0.06708, not exclusive project metering.

All 37 existing gates passed, plus the new discarded-machinery test:
pure terrain/geometry/rock/coast/landfill/wetland/scrap, real sea and
weather, 18 roles, seven physical haul routes including mobile, shelter
identity and entry/exit, worn tracks, work/play, AUTO zoom, context,
30-minute evolution, root versioning and v0 smoke. v0 byte-identical.
Host Chrome performance on matched 1200/390/320 viewports: 181 callbacks
per 3 seconds and p95 16.7–16.8 ms for both builds. Three seed rebuilds
per viewport: 1.42–1.78 s prior, 1.43–1.79 s candidate. Physical handset
performance remains untested.

### V1 performance pass: static-yard compiler worker (2026-12-24)

The reference is `discard1` (3fca65c). No aesthetic or simulation changes:
the exact same compiler produces typed vertex buffers and terrain support;
non-critical yard changes, including wear and removing individual fragments
from a still-occupied heap, use a dedicated module worker. Rendered geometry
and exact support install together, and obsolete results are discarded.
Initial loading, restart, and actual topology/walkability changes remain
synchronous for correctness; a worker failure falls back to the original
synchronous path. This pass doesn't yet optimize GPU/shader work or those
remaining critical structural rebuilds.

Actual Chrome CDP profile, seed 19. Four 20-second real animation windows,
after warm-up; mobile viewport 390x844, DPR 2 (renderer caps at 1.5), desktop
1200x850. CPU throttling 4x is a host approximation, **not a phone benchmark**.
At age 600 the evolved colony has 44 lots and 2 robots. No GL/page errors.

| Condition | Worst frame gap before | Worst frame gap after | Worst world CPU before | Worst world CPU after |
| --- | ---: | ---: | ---: | ---: |
| Fresh mobile viewport, host CPU | 1433.3 ms | 99.9 ms | 1373.1 ms | 6.7 ms |
| Fresh mobile viewport, 4x CPU throttle | 5883.2 ms | 283.3 ms | 5617.7 ms | 15.2 ms |
| Evolved mobile viewport, 4x CPU throttle | 5833.1 ms | 283.2 ms | 5596.5 ms | 14.3 ms |
| Evolved desktop, host CPU | 1699.8 ms | 83.3 ms | 1632.2 ms | 5.0 ms |

Frame p95 was already near 16.7 ms in both, so the maximum and long
stalls are the useful measures here. This is not a higher GPU frame-rate
claim. Worker compilation was ~1.47–1.70 seconds off the main thread;
main-thread installation measured 0.4–1.9 ms, separate from weather updates
and GL buffer upload. Remaining 83–283 ms gaps warrant further profiling
(weather height-guide refresh and geometry upload). New regression
`v1-yard-worker.cjs` compares all vertex-buffer hashes, fixture and building
metadata and 10,176 exact crawler/coastal support samples for six cases
(three seeds/ages on mobile and desktop). `v1-yard-async.cjs` tests atomic
installation, stale results, reset and worker-load failure. Reproduce
timing with `node tests/v1-frame-pacing.cjs BASELINE_URL CANDIDATE_URL`
using separate local static servers and installed Playwright/Chrome.

Frozen matched scene validation: worker-installed mobile render is byte
identical to discard1 after the same seed-19 state update; desktop differed
in 95 of 960,000 pixels (mean absolute channel difference 0.00083/255).
All worker vertex attributes match the synchronous compiler byte-for-byte
in six fixtures, as do all 61,056 paired terrain/coast support evaluations.
The asynchronous harness verifies the previous yard remains visible until
installation, a superseded noncritical snapshot is discarded, a newer
snapshot installs, reset cancels pending work, and failed worker loading
falls back safely. After three obsolete completions, a synchronous catch-up
prevents continuous noncritical churn stranding the old yard.

All 38 existing gates passed, including actual 18-role geometry, seven
physical hauls, controls/auto zoom, shelters, 30-minute deterministic
colony evolution, route/versioning and v0 smoke. The two new worker suites
also passed, including three consecutive stale artifacts triggering the
bounded catch-up. V0 remains byte-identical to a24e54e.

### V1 performance follow-up: coherent critical swaps and staged GL upload

Owner reported remaining stutter on the phone after performance1. The
previous benchmark's passive window missed the worst critical paths.
Tested the actual animation loop at a seed-19 construction event, a
separately labelled synthetic three-discard catch-up, ordinary worker
swaps and 65 seconds of natural evolution through real island growth.
The baseline is performance1 (5798ba8). Critical topology and catch-up
now use the worker too, with simulation time held at the event until the
same-epoch geometry and exact support publish together. Rendering,
camera and atmospheric motion remain live. Initial / explicit reset,
unsupported workers and worker failures retain the synchronous path.
No wall-time debt accrues during the critical barrier. Rain impact
positions/IDs and the exact coast/height raster are prepared in the
worker; the old coast remains coherent with the previous yard until swap.

Staged GPU uploads reference the actual incoming geometry's own
BufferAttributes in tiny offscreen render passes while the previous
yard remains visible. Each warm frame submits one or a few attributes,
bounded by bytes and CPU submission time; the largest individual
attribute can exceed the nominal budget. The old and new buffers can
temporarily coexist, so staging is capped at 112 MiB of incoming
attributes, and skipped when the reported device memory is below 4 GB.
Cancellation uses the normal owner geometry disposal, including
partially warmed buffers. No geometry, texture or art quality changes.

Measured with Chrome on the Mac, viewport 390x844, DPR 2 (renderer 1.5),
4x CDP CPU throttling. This approximates CPU limitations only, not the
actual Android GPU, thermal state or phone display. Reproduce with
`node tests/v1-trigger-pacing.cjs BASELINE_URL CANDIDATE_URL`.
Peak GL buffer upload counts measured from actual bufferData /
bufferSubData calls, not GPU execution time.

| Trace | Worst frame before | Worst frame after | Largest upload/frame before | Largest upload/frame after |
| --- | ---: | ---: | ---: | ---: |
| Ordinary worker swaps (25s) | 300.0 ms | 233.4 ms | 88.68 MB | 11.22 MB |
| Actual new land (25s) | 5766.5 ms | 150.1 ms | 84.06 MB | 9.71 MB |
| Synthetic 3-discard churn (25s) | 5516.5 ms | 183.3 ms | 83.75 MB | 10.11 MB |
| Natural evolution age 180, 65s wall time | 5683.1 ms | 183.4 ms | 84.06 MB | 9.71 MB |

Natural run: 40→42 lots on both, baseline five ordinary worker swaps
and three long synchronous critical hitches (age 230.33 at end);
candidate nine worker swaps including four critical barriers (age 237.05
at end), no forced churn. Frame gaps >50ms fell 10→9, and there were no
multi-second rendering stalls. Barrier intentionally holds the
simulation for ~1.8–2 seconds, while camera, atmosphere and frames
continue; actual hardware worker duration may differ. Construction test
compares old geometry/coast through the barrier, zero sim ticks, and
exact weather bytes on install. Low-memory mode skips staged uploads
but preserves the critical barrier. This is a major reduction in
worst pauses, not evidence of perfectly smooth physical-phone playback.
Remaining hundred-millisecond gaps at some swaps and the 2M-triangle
mobile workload need additional investigation.

All 38 previous local regression gates and all three worker-specific
suites passed: exact yard/ground/height/impact data; actual construction
barrier with normal and simulated low memory; worker failure, stale and
reset handling, including cancellation after GPU staging had started.
Frozen worker-installed mobile image is byte-identical to performance1;
desktop differs in 95/960,000 pixels (mean absolute channel difference
0.00083/255). V0 remains byte-identical to a24e54e.

### V1 smoother rendering: exact local chunks, reuse, and bounded overview fit

The remaining recurring frame hitch was traced rather than guessed.
A Chrome CDP trace of a real swap showed a ~193 ms animation task:
world installation took ~15 ms, while ~173 ms elapsed before the
render call began. The overview camera was traversing millions of
terrain/refuse vertices twice on each regenerated yard. The worker now
emits a compact, conservative support envelope: fine 0.75m spatial boxes
with min/max coordinates of the exact above-water vertices. The camera
fits their corners rather than rescanning the full static mesh. In 24
seed/age/heading/aspect conditions, no real vertex lay outside the
camera fit; depth ratio relative to the old exact fit was 0.99958–1.01126.
The actual meshes and terrain heights do not change.

Mobile renderer uses local non-indexed spatial chunks instead of a
whole-island material bucket: camera and light frusta cull irrelevant
triangles; exact vertex positions, normals, colours, UVs and materials
preserved. A worker hashes each chunk's exact bytes; unchanged chunks
retain their existing Mesh and GPU buffers. Only changed vertex
buffers are transferred/staged. Initial hashes seed asynchronously,
and changed buffers are staged in small groups. Reused meshes move
only after validated commit; cancellation disposes changed staged meshes
only. Actual source-index metadata allows regression tools to reconstruct
the original canonical material arrays without allocating them during
normal play. Desktop retains the previous global batches. The scalar
triangle compiler removes temporary allocations with identical results.

Actual 390x844 Chrome Mac viewport, DPR2, 4x CDP CPU throttle (not
physical phone). Compare performance2 readings with latest candidate
including the camera envelope. The natural run starts at simulation age
180 and encompasses real construction. Synthetic churn is separately
labelled, not a claim about its frequency during normal play.

| Trace | Performance2 max gap | New max gap | New count >50ms |
| --- | ---: | ---: | ---: |
| Clean aged colony (25s) | 233.4 ms | 33.3 ms | 0 |
| Actual construction (25s) | 150.1 ms | 16.8 ms | 0 |
| Forced three stale snapshots (25s) | 183.3 ms | 66.7 ms | 2 |
| 65s natural growth | 183.4 ms | 83.3 ms | 2 |

Both clean and construction were smooth in this host test; the remaining
two isolated hitches in the longer natural run preceded yard commits; the
trace does not establish their precise cause. Actual fresh construction reused
100/133 resident chunks, uploaded 15.5MB, four warm frames, kept the
old yard/weather coherent and camera/render alive while the exact
simulation event awaited its worker result. Normal and low-memory barrier
wall times were 1.69s and 1.62s in the focused topology gate; robot
simulation intentionally pauses there, distinct from frame pacing. Low-memory staging fallback
retains the same critical barrier. Two successive normal worker snapshots
reused 61/131 mesh identities, uploaded 56.46MB, and matched exact
canonical vertex digests, sampled terrain/coastal support and weather
against synchronous replay. No change to simulation, physics or art.

A subsequent focused trace at natural age 220 captured two swaps: the
world-to-render interval was now only 7.5 ms and 4.4 ms respectively,
rather than ~173 ms; no frame gaps over 50 ms in that targeted trace.
Production geometry digest comparison against performance2 passed four
independently reset seed/age states, actual visible chunk vertices
reconstructed in canonical order (including normalized attributes, exact
support and building/fixture metadata). Camera envelope depth change is
at most ~1.13% in the measured views and no crop.

Actual Mac Chrome GPU timer queries (not CPU emulation or a phone GPU)
showed reduced vertex workload on the mobile viewport:
- Seed 19 near: 2.048M → 1.312M reported triangles (36% lower),
  GPU median 4.12 → 3.47 ms and p95 5.58 → 4.44 ms.
- Seed 25 evolved near: 2.258M → 1.754M triangles (22% lower),
  GPU median 4.30 → 3.39 ms and p95 6.09 → 5.15 ms.
- Wide overview: 10–19% fewer triangles in these two cases, with
  GPU median 5.06 → 4.96 and 5.19 → 5.00 ms.
CPU submission rises modestly due more draw calls (p95 +0.8–1.6ms
on the host); actual fourfold CPU-throttled frame p95 stays near 16.7ms.
These are measured host results, not guaranteed device frame rate.
The longer 65s trace now has only two >50ms gaps vs ten before
performance2 and nine after it; no multisecond freezes.

All 38 prior gates plus eight focused worker/async/topology/chunk reuse,
camera envelope and material-view checks passed. A separate controlled
held-input trial on an already walkable cell during actual construction
measured 1.71s barrier and 1.74s input-to-motion; movement resumed 27.8ms
after commit and remained on valid ground. The renderer does not freeze,
but user-visible robot motion can still pause at this safety barrier.
Reducing that latency without violating terrain/physical support coherence
is a distinct next target.

### V1 performance 4: shorter exact worker compilation and lower allocation pressure

Instrumented the production static-yard worker in a separate profiling build.
On the first real extension state (seed 19, age 212.75, mobile), 1,292 of
1,527 ms was geometry compilation; packed support 8 ms, bounds 36 ms,
coastal weather 64 ms, chunk compaction 78 ms, hashing 49 ms. A local V8
CPU profile independently identified repeated height-of-triangle lookup,
coordinate map keys, triangle accumulation and road-distance sampling as
hot paths. This batch changes only these operations:

* Immutable bounded coordinate-string reuse; cache the exact five road
  segments and denominators rather than recomputing them per query.
* Lazily subdivide each original 2 m terrain-support bin into 16 finer
  bins. Keep the original triangle order, conservatively padded inclusion,
  and unchanged packed support. Barycentric formula and precision unchanged.
* Accumulate static and prefab material attributes directly in Float32
  capacity buffers instead of growing JS number arrays, then trim exactly
  to the original output dimensions.

Four-state old/new actual canonical vertex attribute hashes, fixture and
building metadata and sampled support matched. The new sampler regression
checks 198,810 points (four fresh/mature states) at half-metre boundaries
including ±1e-9 offsets, actual support vertices, edge midpoints and
centroids, against the unchanged original packed support: zero mismatches.

The instrumented worker's fresh/mature compile+pack+weather/hash times
fell from 1.53–1.56s to 1.27–1.31s. Three repeated held-input trials on
the actual first extension measured median coherent barrier 1.693→1.424s
(16% less), input-to-motion 1.723→1.454s; motion resumed within 27–31ms of
commit, exactly the same valid displacement. Identical 100/133 GPU
chunks reused and 15.5MB changed bytes, four warm frames. No bypass of
the synchronized geometry, support and weather epoch.

Paired Chrome Mac 390×844 DPR2 (renderer cap 1.5), CDP 4× CPU throttle,
not a physical handset. Both versions' p95/p99 stayed 16.7–16.8ms.
25s clean maximum 33.4ms both (0 >50); real construction 66.7ms both
(1→2 >50); separately forced churn 66.6→66.7ms (1→2 >50);
natural 65s max 66.7ms both (1→4 >50). Rare shorter gaps vary between
runs; do not claim all hitch counts improved. Actual latest construction
barrier in the triggered trace 1.982→1.700s; natural last barrier
1.917→1.666s.

Three-minute mature natural playback (age1800; 4 bots, 47→48 plots,
4 criticals, no page/GL errors). Previous same-host recorded baseline
and new candidate: 23→24 yard swaps, p95 16.7ms and p99 16.8ms both,
10,785→10,788 frame intervals, 3→2 over50ms, max100→66.7ms.
Last critical barrier 1.951→1.700s. Sampled Chrome JS used heap peaks
1.283GB→0.565GB, minima 139→137MB; sampled geometry count 204–294 →
207–280, textures25–26 both. JS heap is not total GPU/device memory
or peak external ArrayBuffer memory; this indicates reduced transient
JS allocation pressure only. No visual quality or physics change.
The critical simulation hold is still perceptible, so additional work
will target that latency, rather than equate smooth rendering with
instant simulation response.

All 46 prior regression gates and the new sampler check passed. Actual
worker-installed fixed-camera storm screenshots at mobile 390 and desktop
1200 matched the respective previous live-version captures byte-for-byte.
V0 remains byte-identical to a24e54e.

### V1 performance 5: prepare exact autonomous topology changes ahead of time

Performance4 holds simulation at each real topology change until coherent
geometry, terrain support and weather are installed. The renderer keeps
running, but moving robots still wait for the ~1.5–1.7s compiler/upload.
The new optional forecast is preparation only, never a second authoritative
simulation: during AUTO, when no ordinary yard job is pending, an isolated
classic worker replays up to 160 exact .025s simulation ticks from a cloned
colony. It uses the same simulation and design code, including the existing
physical-lamp selector for wildlife (moved from the bridge without changing
its implementation). The worker refuses to invent a design when a new
building requires the actual image decoder. No forecast writes the live
state or save. It releases the clone and caches after each bounded attempt;
only one replay or yard compilation is active. Unsupported/erroring replay
disables the optional feature, not ordinary worker compilation.

When a future topology event is found, the existing yard worker compiles
its immutable snapshot and stages changed GL attributes while the actual
colony keeps moving. Preparation is limited to devices reporting at least
four logical CPUs and, where reported, 4GB memory; the usual staging memory
limit still applies. Promotion requires the live topology event, original
installed topology, exact event age, complete recursive state equality
except the two render-frame camera angles, exact powered/fixture keys and
unchanged media configuration. Reused GPU meshes must still match their
byte hashes; validation is repeated at installation. A missed prediction,
manual mode, reset, changed configuration or failed look-ahead discards
rather than publishes the guessed artifact. Unready exact predictions
still hold at the real event; unsupported/unmatched events use the normal
barrier. The geometry, sampler and visual quality are unchanged.

New browser regression: 375 bounded replay windows across seeds 19, 777,
25 and 73 at fresh, 600s and 1800s ages. All 25 predicted events matched the
actual complete simulation state, tick, powered set and fixture set; eight
other real events deliberately stopped at unavailable image-derived
designs. The actual seed-19 first extension prepared and committed in the
same rendered update (0ms observed event-to-support gap, 2.7ms measured
commit barrier), with exact canonical position, normal, colour, UV,
terrain/coastal support, overview data, building and fixture metadata,
and height/impact/coast weather guide bytes versus a fresh full compile.
A tiny cosmetic-state divergence (+0.00001 weeds) was deliberately
introduced before the event: it rejected the prediction and installed a
normal coherent worker artifact instead. Manual toggle and reset cancelled
future work, and a forced replay exception disabled only forecasting.
All five paths reported no page or GL errors.

Three-minute actual mature-colony playback, seed 19 at age1800, mobile
390×844 DPR2 (renderer cap 1.5), Chrome Mac CDP 4× CPU throttle; not an
Android handset benchmark. The same four actual topology events occurred
at ages 1929.050, 1936.950, 1936.975 and 1944.275. Performance4 event-to-
coherent-support wait: 1720.8, 1705.9, 1520.4 and 1706.0ms. Final
performance5: 13.1, 9.5, 1533.1 and 10.7ms (three fully prepared
predictions, zero discarded predictions). Total observed topology hold
6653.1→1566.4ms (76.5% lower). The one remaining adjacent transition,
only 0.025 simulated seconds after the preceding one, correctly used
the ordinary barrier. End age increased 1973.325→1978.400, same four
bots and 48 plots. p95/p99 remain 16.7–16.8ms; gaps >50ms 4→3.
Maximum frame gap varied 66.7→99.9ms, including one 96.1ms render
submission at the last swap; an earlier prototype run had 66.6ms max.
Do not conflate eliminated topology time with perfectly smooth GPU
pacing. Sampled JS heap max 953→565MB, minimum 141→141MB, not total
GPU/device memory. No page/GL errors. Future work should target the
remaining back-to-back topology hold and that rare render hitch.

A bounded Kimi K3.1 Pro Cloud / OpenCode ACP read-only review identified
the need to distinguish replay faults from normal skips and guard the
prediction's exact age/origin; the final candidate disables only faulty
forecasting, validates these conditions and revalidates before commit.

All 48 local regression suites passed (38 existing gameplay/visual suites,
nine prior worker/sampler/view suites and the new forecast suite). Twelve
complete colony snapshot digests at 600/1200/1800s across four seeds
matched Performance4 exactly. Four canonical geometry/support/fixture
snapshots and both actual fixed-camera worker-installed storm renders
(390 and 1200px viewport) also matched byte-for-byte. V0 is unchanged.

### Performance 6 — predict real new building designs

Performance5 could predict only 25 of 33 actual topology events across
375 bounded replay windows in five seed/age fixtures; the missing eight
needed a new raster-derived design. The same architecture drawing
commands now operate on OffscreenCanvas in the optional worker, using
the real CPU decoder and the existing local encoded atlas on demand.
No second WebGL context or guessed design is created. The live decoder,
art, simulation and state-identity/geometry-identity checks are unchanged.
The worker retains at most one 5 MiB decoded atlas and clears its tile
cache after each request. Each request is bounded to 160 ticks, with at
most one restart from the original snapshot after CPU initialization.
Unsupported decoding skips the forecast; exact state mismatch or late
preparation takes the ordinary critical path. Cancellation terminates
the worker; requests are single-flight. All relevant script and worker
dependency URLs use the same release cache token.

Chrome on the Mac, 151 sampled type/seed/theme combinations (including
the mature-colony type-14 construction seed): identical shape, ink and
form in the worker CPU and actual browser renderer. Exact replay improved
to 33/33 (no skips or mismatches) in the same windows. This is not proof
of cross-browser raster equivalence; the real event's exact state must
still match before any artifact is committed. A new actual building-site
forecast integration independently compares all canonical mesh attribute
bytes, terrain/coast sampling, weather guides, overview envelope,
fixtures and building metadata to a fresh compile of the real state.
With OffscreenCanvas deliberately unavailable, the actual event falls
back without disabling other forecasts or producing stale support.

Five controlled 10-second actual AUTO playback windows (seed19, start
ages 95.5, 208.75, 296.5, 326.5, 348.5; Chrome Mac 390×844 DPR2,
renderer cap 1.5, CDP 4× CPU throttle, not physical Android) captured
the same five real topology ages:

| Event age | Performance5 hold (ms) | Performance6 hold (ms) |
|---:|---:|---:|
| 99.075 | 1625.4 | 20.0 |
| 212.700 | 20.7 | 20.2 |
| 300.425 | 1711.7 | 19.3 |
| 330.300 | 1673.4 | 18.4 |
| 352.250 | 20.5 | 17.6 |

Total event-to-coherent-support waiting: 5051.7→95.5ms, 98.1% lower.
All five predicted vs two previously. Worst frame gap 83.4→83.3ms with
two >50ms gaps each; p95/p99 remained 16.7–16.8ms. Peak sampled JS heap
1.074→1.121 GB across these separate short windows (not total GPU/device
memory); the optional CPU atlas is bounded. Commit at the real event,
not anticipatory simulation writes, remains the only publication path.

A separate test of deferred GL geometry disposal was rejected:
100.1→116.7ms worst frame gap and nearly 48 MiB extra retired geometry.
The original disposal remains. Instrumented baseline variation
(max33.4ms, no shader compilation at the previously slow swap) did not
establish a definitive driver/shader cause, so lighting was not changed.
The mature consecutive events at 1936.950 and 1936.975 still require
two separately validated topology installs; this change does not
eliminate that back-to-back hold. The physical handset is untested.
Bounded Kimi K3.1 Pro Cloud/OpenCode ACP read-only review supported
single-flight cancellation and unified release cache keys; tests remain
the correctness authority.


Ninety-second continuous natural AUTO playback from seed19 age285 under
the same throttled viewport: Performance5 seven topology events, wait
4808.1ms; Performance6 eight events (one extra because the colony advanced
further), wait 1527.2ms. At matching ages 300.425 and 330.300 the two
previous 1658.5ms and 1646.8ms holds became 18.3 and 9.5ms. At 362.925,
the immediate following event still took 1436.6ms versus 1454.6ms.
End simulation age 370.150→373.475, identical 43 plots and two robots.
p95/p99 16.7/16.8→16.8/16.8ms. Max gap 66.7→66.8ms, >50ms gaps 3→6;
no claim of all hitches eliminated. Peak JS heap occurred at age286.025,
before new-design forecasting, after the synthetic fast-forward
(903→1104MB); after warm-up sampled maxima 387.7→397.1MB, minima
135.4→137.7MB, peak renderer geometry counts 298→300. No page/GL errors.
The much shorter natural movement holds and unchanged worst frame
gap justify this incremental revision; prioritize actual frame pacing
and back-to-back event preparation next, including lower-memory devices.

All 48 local regression suites passed, including exact new-design
and unsupported-decoder fallback integrations; 12 complete real
simulation checkpoint digests, four canonical geometry/support/fixture
snapshots and two fixed-camera worker-installed PNGs are byte-identical
to Performance5. V0 is unchanged.

### Performance 7 — two exact consecutive construction events

In coarse-pointer AUTO mode with at least eight GiB reported device
memory (and the existing four-core capability gate), the speculative
worker may look ahead 240 25ms ticks, rather than 160. If a second
topology transition occurs within the next two ticks, it returns each
exact intermediate state separately. On browsers without a memory
report, the existing capability checks still apply; the paired stage
is optional. First and second compiles are sequential; the second
starts only after the first has finished and its changed buffers are
warmed. It may reuse exact chunk hashes from the first artifact. The
combined newly staged vertex attributes are capped at 112 MiB (this
is not a bound on compiler heap, resident GPU buffers, metadata or
total device memory). No future yard or simulated state is installed.
The first real event must fully validate and commit before the warmed
second artifact can become pending; the second separately repeats all
snapshot, configuration, operation, fixture and installed hash checks.
If late, invalid, too large, reset, manually operated, or unsupported
the existing critical path remains. If worker canvas initialization
fails, a valid first event does not need to be discarded just because
the optional second event needs a new design.

Exact replay of seed19 at 357.2 and 1931.4 seconds reproduced both
real snapshots, topology, operation and fixture sets in each pair
(228/229 and 222/223 ticks respectively). Initial targeted 10s
Mac Chrome actual AUTO windows, 390x844 DPR2 cap1.5 CDP4x throttle,
show the back-to-back movement support holds at 362.925 and 1936.975
fall from 1524.2 and 1571.5ms to 10.6 and 13.7ms, with no art change.
These exploratory runs preceded the final lower-memory gate and
optional-follow fallback corrections.

Final paired 90s continuous natural AUTO playback (seed19 age285,
same throttled viewport, same eight real topology events):
Performance6 1523.4ms total movement wait, Performance7 96.5ms
(93.7% lower); event 362.925 1434.2 -> 8.6ms.
p95/p99 16.8/16.8 -> 16.7/16.8ms, maximum 66.7 -> 66.8ms, and
three gaps >50ms in each run. End simulation age 373.475 -> 374.925.
Peak sampled JS heap 634 -> 876MB including synthetic startup;
post-warm after age292 peak 634 -> 403MB. These sampled heaps
vary with GC and do not measure total device/GPU memory. The
remaining brief frame gaps are not yet resolved; no claim of physical
handset smoothness is made. Kimi K3.1 Pro Cloud through read-only
OpenCode ACP reviewed the bounded pair (shared included allowance
delta 0.07313), suggesting tighter tokens and timeout accounting.
Independent exact parity tests are the correctness authority.

The paired integration separately pauses at each real event and compares
all canonical attributes, land/coastal support, overview envelope,
fixtures, building metadata and five weather guide arrays with a
fresh real-state compile. Both intermediate events passed for each
pair, with zero support mismatches and both forecasts already warmed.
An injected pre-second-event state divergence rejects the second
forecast and recompiles the actual state; a simulated 4GiB device
uses the original single-forecast path. Both variants independently
match the real geometry/support/weather at both events (no stale
installation). The pre-second rejected/limited critical waits were
1404.2/1391.8ms; these fallback cases are not solved by the pair fast
path. No page or GL errors.

All 49 local regression suites passed (the previous 48 and the
paired-forecast integration), plus the 12 simulation checkpoint
digests, canonical mesh/support snapshot parity and two exact
fixed-camera PNG comparisons. V0 is unchanged.

### Performance 8 — transferable rock support bins

The remaining periodic frame gaps were not necessarily rendering spikes.
A 90-second real AUTO playtest (seed 19 from age 285; Chrome on Mac,
390×844 DPR2 cap1.5, CDP fourfold CPU throttle) traced the entire
animation callback, long tasks, worker messages, saving and Chrome
renderer timeline. All five >50ms frame gaps followed dedicated yard
worker message tasks of approximately 59–66ms, including 8–14ms
of major garbage collection within each message. The complete
animation callback after each gap was only about 9–11ms. Saving
took at most 1.6ms. The old rock support representation cloned
hundreds of rocks and tens of thousands of triangles as nested arrays
on the renderer thread, despite the vertex and other support buffers
already being transferred.

The support worker now encodes the same rock bounds and triangle
coordinates in Float64 buffers with a tile-key lookup and Uint32
bin offsets; each rock prefix gives its coordinate count. The rock
order, facet order, exact doubles, bounding comparisons, interpolation,
tolerances and maximum-height semantics are unchanged. The renderer
samples the packed buffers directly, without reconstructing point
objects or changing terrain, paths, robots, water or visible mesh.
The worker transfers the two new buffers together with the existing
support data. The bounded current generated snapshots use roughly
1.71–2.56MB of rock buffer bytes; that is not a bound on total heap or
GPU memory. A new test independently compares packed vs original
unpacked authoritative crawler support at 1,108,788 samples across
four seed/age states and both desktop and coarse rendering (including
all rock vertices, triangle centroids and bound corners), of which
1,029,540 were above the bare packed terrain. Zero mismatches.
Kimi K3.1 Pro Cloud reviewed the bounds, exact ordering, transfer and
cache keys through read-only OpenCode ACP (shared included allowance
delta 0.03148); no concrete flaw was identified. Tests are authoritative.

The same 90s instrumented paired playback observed 14 yard-worker
message callbacks in each build: worst callback 64.9→2.7ms, average
35.9→1.46ms. Chrome trace maximum main-thread HandlePostMessage
66.4→3.05ms; five >50ms messages became zero. Main-thread major GC
10→7 events, total 108.95→72.40ms, none of the candidate message tasks
were long. rAF worst gap 66.7→33.4ms, >50ms 5→0, p95/p99 remained
16.7–16.8ms. Long task observer 6→0. Full animation callbacks on
new designs still reached 45.7ms (simulation alone reached 24.2ms);
these and device-specific GPU effects remain distinct optimization targets.

Separate untraced 90s real AUTO baseline/candidate, same viewport,
start and eight actual topology events: max rAF gap 66.8→33.4ms;
>50ms gaps 4→0; p95/p99 16.8/16.8→16.7/16.8ms.
Movement wait 96→89ms, same end age374.925. Peak sampled heap
893→896MB (including synthetic start); after age292 peak
400→357MB. GC variability and actual GPU/process memory are not
measured by sampled JS heap. No physical handset testing.

Two additional independent untraced 45s paired playtests at the
same mobile viewport and throttle:
- Mature close-view AUTO, starting at age1931.4, same real events
  1936.950 / 1936.975 / 1944.275: worst rAF gap 99.9→33.3ms,
  >50ms 3→0, total movement waits 43.1→36.7ms.
- Manual close first-person view from age600, alternating driving
  inputs every 120 display callbacks: worst rAF gap 66.7→16.8ms,
  >50ms 3→0, no topology event in either run.
Both retained p95/p99 at 16.7–16.8ms, no page/GL errors. Together
with the separate 90-second untraced run, this is three minutes
of paired playback with no candidate frame gaps above 50ms.
The physical Android handset is not measured; neither these
finite sessions nor p99 demonstrate that all future frames are
smooth. The worker protocol change should also benefit the ordinary
critical barrier but does not eliminate the need for a full
unpredicted compile.

All 50 local regression suites passed (49 previous plus packed rock
support); 12 exact simulation checkpoints, four canonical worker
mesh/support/fixture snapshots and both fixed-camera rendered PNGs
match Performance7. V0 is unchanged. Mature and manual post-warm
sampled heap peaks were 666→606MB and 355→345MB respectively.
