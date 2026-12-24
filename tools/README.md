# Afterbloom evaluation loop

Run each candidate in a clean worktree, never on a player's browser profile.
The root index redirects to the latest version (currently v0); version-local
code/assets live in that directory. The versioning suite checks the redirect,
query/fragment preservation, same-origin saves, and file launch. For a future
major renderer revision copy v0 into a new version directory and update the
root redirect only after the new version is ready. Leave older version URLs intact.
The captures are from the actual browser entry point. `matched` mode migrates
the same synthetic, naturally grown baseline state into the candidate so the
art comparison isn't confused by slower/faster industrial progress. `natural`
mode advances each version independently to expose the actual mechanics.

With Chrome, Playwright, Ahu MCP, OpenCode ACP, and the signed-in Ollama service
available, run:

```sh
export NODE_PATH=/path/to/node_modules
tools/evaluate-candidate.sh BASELINE_WORKTREE CANDIDATE_WORKTREE OUTPUT_DIR [REFERENCE_IMAGE]
```

Use an owner-provided visual reference locally; do not commit it or any private
screenshots. No credential is stored by the scripts. Ahu's read-only
`ahu_budget` reports shared included credits. Kimi is selected explicitly via
ACP as `kimi-k3.1-pro:cloud` against the local Ollama service with bounded
output, low effort and a deadline. It receives only the labeled images and the
rubric. All tools/permissions are denied; a reviewer requesting one invalidates
the review. No alternate paid model or hidden direct API fallback is used.

The evaluation first requires the real browser regression suites to pass,
including the actual seeded sea/fog animation, offshore fade, camera
invariance and non-mutating simulation atmosphere check. The salvage suite
checks finite wreck-component custody from collapse through transport, heap,
recovery and fire destruction. The art suite verifies the real procedural
composite specimen masks, both original modular sprite kits, heap count
changes and contextual wreck/pile alpha picks. Separate wildlife suites
verify real individuals, physical nests, birth/predation/death events,
continuity, save/resume and actual non-mutating raster poses. The quay
test detects screen-aligned black boxes at two scales and pans. The
night-light tests measure lamp/fire locality, opaque compositing and
camera invariance. The seasons suite compares the same actual grown world at
day, dawn, night and storm, verifies rare working lights and moving
world-space fog, and tests pan/zoom on desktop and phone. Fire-response
fixtures verify actual emergency work, structural collapse, finite scrap,
and the visible suppression spray and charred ruin. The fog-hook suite
checks opaque world-edge visibility after all weather, concealed object
picking, expanding/panning world and actual cast/latch/reel animation. Extended collision replays sample
salvage conservation alongside routes. The traffic tests check exact
completed cardinal crossings, save/resume, rainfall decay, blocked edges,
reciprocal worn-strip rendering, wet-ground animation and conservative
cached salvage-alpha rejection against the original raster picker.
It captures matched and natural scene states at desktop and phone viewports,
plus a real zoomed-in inspection view (not an enlarged screenshot).
It also records deterministic early-game frames showing real offshore debris
positions and arrivals, backed by tests/drift.cjs trajectory and accounting
invariants. To capture the actual kit contact sheet for visual review, run
`SALVAGE_SHOT=/tmp/salvage-kit.png node tests/salvage-art.cjs`; no artifacts
are saved to the repository unless explicitly requested.
Two independent visual reviews receive single labeled contact sheets assembled
from the exact same screenshots in swapped order. The provider reported inability
to see the previous multi-block image payload; one sheet makes the evidence
explicit. If the reviewer still cannot see it, refuse the review and record
the response instead of scoring unseen imagery.
Retain both JSON reviews, screenshots, test logs, and credit observations. The
gate requires both reviewers to prefer the candidate, no severe visible blockers in the selected focus and no new severe blockers,
at least 0.75 mean improvement in each order, no dimension regressing by more
than 0.5, and focus dimensions scoring at least 7/10 with improvement of at
least 0.5. Pre-existing unrelated defects in non-focus dimensions are recorded
as remaining work, not falsely claimed solved. An omitted baseline blocker
in a previously low-scoring, non-regressed non-focus dimension calls for
explicit independent comparison of the actual screenshots and user feedback;
it is never auto-approved. This permits an isolated
verified improvement without waiting for unrelated art to be finished. Default focus is atmosphere, silhouette/material, terrain detail shore/ocean plausibility, and
salvage realism; use --focus for separate bounded art passes (or set
AFTERBLOOM_FOCUS to the whitespace-separated rubric keys when running the
full evaluation). A failed gate
means revise rather than ship. Run python3 tools/test-review-gate.py for the
synthetic gate regression cases. This is an advisory signal, not a human
publication approval or proof of quality: inspect the screenshots, consider survival progression and regressions,
and feed the weakest concrete evidence back into the next candidate. The
owner’s reports of clipping and implausible art override prior preference
scores. Motion collision and depth/picking correctness need actual browser
playtests; a still-image reviewer cannot certify these.

If a review is tied, invalid, timed out or disallowed, stop that batch rather
than silently retrying other models. Only verified improvements may be published under owner instructions. A model
review does not by itself authorize a release. The evaluation script never publishes, edits the candidate or buys
credits. Limit any repeating controller to one candidate at a time and a
bounded number of model calls. An accepted publication should be verified on
the actual live site before it is reported to the player.
