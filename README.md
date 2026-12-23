# Afterbloom

[Watch the colony](https://or13.github.io/afterbloom/)

A robot on a derelict ocean platform wakes up with empty stores. Currents carry metal, plastic and acid past the island. The robot must reach the right stretch of shore before a load slips away. Only cargo brought back to the depot enters inventory.

The colony runs itself. The lower left display shows intelligence, crew, recent events and inventory in metal, plastic, acid order. Press **Restart** twice within 3.5 seconds for a new sector. Ignoring the confirmation keeps the current world.

## Life on the platform

Robots pick building sites and pay for construction from recovered stock. Docks extend cable reach and speed retrieval. Furnaces convert surplus plastic into metal. Signal mills add robots and improve interception predictions. Dormitories speed travel and allow the reverse conversion. Spires accelerate fabrication.

After the first spire, the colony keeps growing. Missed catches, excess plastic and crew size bias the next blueprint. At 56 tiles, the colony starts replacing older duplicate structures. The simulation saves locally in the current browser. Previous garden and manual industrial saves are separate. No offline production.

## Development

Open index.html or run `python3 -m http.server 8080 --bind 127.0.0.1`. GitHub Pages serves main from the repository root.

- src/sim.js contains the seeded simulation, routing, inventory and autonomous construction policy.
- src/game.js renders the platform, currents, workers and bitmap instruments.
- src/train.py fits a small radial-basis image model to original industrial studies. Run from the repository root with Pillow and NumPy to regenerate src/model.js. The model interpolates sprites with WebGL 2 or CPU. Colony behavior is rule-based.
- With Chrome and Playwright installed, run `node tests/play.cjs` or pass the deployed URL. The test accelerates time in an isolated browser and never assigns jobs or grants resources.
