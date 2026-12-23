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
