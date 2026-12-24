# Afterbloom v1
A ground-level playable version of the evolving Afterbloom colony, with actual Three.js geometry, robot sensor and chase cameras, a storm ocean, weather, lighting, and sensor post-processing. The original v0 remains playable at its own route and keeps its existing save.

Serve the repository root over HTTP (`python3 -m http.server 8127 --bind 127.0.0.1`) and open `/v1/`. Requires WebGL2. All runtime assets, including Three.js 0.183.2 (MIT; see vendor/three/LICENSE), are local.

- WASD/arrow keys: drive; mouse drag or pointer lock: look.
- E/ACT: request reachable salvage or local hazard work; the selected unit performs the actual job in the simulation.
- Tab/AUTO: toggle autonomous work; V/VIEW: switch sensor and chase views.
- Touch: left drive pad, drag on the scene to look, ACT/AUTO/VIEW buttons.

Other robots continue autonomous work. Walls and water constrain the selected robot. The colony still evolves, builds, decays and can become stranded or extinct. V1 uses its own browser-local save; context restoration reloads it. There is no external model or runtime network dependency.

With Chrome and Playwright available, from repository root:
```sh
node tests/versioning.cjs
node tests/v1-play.cjs
node tests/v1-work.cjs http://127.0.0.1:8127/v1/
node tests/v1-evolution.cjs http://127.0.0.1:8127/v1/
node tests/v1-context.cjs http://127.0.0.1:8127/v1/
```
