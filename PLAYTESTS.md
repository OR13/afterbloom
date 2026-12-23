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
