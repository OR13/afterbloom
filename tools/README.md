# Afterbloom evaluation loop

Run each candidate in a clean worktree, never on a player's browser profile.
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

The evaluation first requires the real browser regression suites to pass.
It captures matched and natural scene states at desktop and phone viewports.
Two independent visual reviews receive the exact same images in swapped order.
Retain both JSON reviews, screenshots, test logs, and credit observations. The
gate requires both reviewers to prefer the candidate and score it higher.
That is an advisory signal, not a human publication approval or proof of
quality: inspect the screenshots, consider survival progression and regressions,
and feed the weakest concrete evidence back into the next candidate.

If a review is tied, invalid, timed out or disallowed, stop that batch rather
than silently retrying other models. Changes are local until explicitly
approved. The evaluation script never publishes, edits the candidate or buys
credits. Limit any repeating controller to one candidate at a time and a
bounded number of model calls. An accepted publication should be verified on
the actual live site before it is reported to the player.
