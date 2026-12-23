# Afterbloom

[Play in the browser](https://or13.github.io/afterbloom/)

A salvage machine wakes up on a platform in a black ocean. Its stores are empty. Every new structure makes the machine more capable.

## First shift

1. Select a drifting crate, plastic float or acid drum. A robot walks to the edge, reels it in and carries the load to the depot. Queue more by tapping other debris.
2. Click the island or press B to see stock and available plans. The simulation pauses while you choose. One metal and one plastic buy the first flotation dock.
3. Choose a design, pick a highlighted shoreline site and watch the robot build. Tap open water to cancel before placing.
4. Build a furnace, signal mill, sleep block and control spire. The mill adds a second unit and switches on automatic salvage. Robots prioritize materials needed for the next structure. You can turn that off in the island menu.

Metal, plastic and acid arrive in limited quantities. No passive income or offline production. Industrial conversion consumes existing stock. Every placement stays under player control.

The game uses one local save per browser origin. New sector replaces this version's world after confirmation. Earlier garden saves remain untouched.

## Development

Open index.html or run `python3 -m http.server 8080 --bind 127.0.0.1`. GitHub Pages serves main from the repository root.

- src/sim.js contains crew pathfinding, job reservations and progression. Intelligence is a set of unlocks and a priority policy.
- src/game.js draws the continuous isometric deck, sea and interactions.
- src/train.py fits a small radial-basis image model to original industrial pixel studies. Run it from the repository root with Pillow and NumPy to regenerate src/model.js. The model interpolates structures locally with WebGL 2 or CPU. It does not retrain during play.
- With Chrome and Playwright installed, run `node tests/play.cjs` or pass the deployed URL as an argument. The test advances simulation time in an isolated browser profile.
