# Afterbloom

[Play Afterbloom](https://or13.github.io/afterbloom/) · A tiny pixel-art restoration game for your browser.

Pick a render and place it on a hex. Algae next to water grows a reef. Pair solar salvage with moss for a garden. Look for a golden glint to recover old technology. Restore all 37 habitats, discover both recipes and reach superintelligence. There is no forced reset.

The field guide explains costs and lets you abandon your one local world. Saves belong to this browser and origin. Clearing site data clears the world.

## Development

Open index.html directly or serve the checkout with `python3 -m http.server 8080 --bind 127.0.0.1`. No build or account is needed. GitHub Pages serves main from the repository root.

- src/game.js runs the simulation and draws the scene. Number keys select renders. Press ? for the field guide.
- src/train.py draws original tile studies and fits a small radial-basis network to their premultiplied pixels. Run it from the repository root with NumPy and Pillow installed to rebuild src/model.js.
- src/decoder.js evaluates the learned weights over a circular style coordinate on WebGL 2 or CPU. This is a constrained tile synthesizer with eight habitats, not a text-to-image model.
- With Chrome and Playwright installed, `node tests/play.cjs` exercises a full run in an isolated browser. An optional URL tests a deployment.
