#!/usr/bin/env bash
# One bounded, reversible evaluation. Does not edit or publish game code.
set -euo pipefail
if [[ $# -lt 3 || $# -gt 4 ]]; then
  echo "usage: $0 BASELINE_DIR CANDIDATE_DIR OUTPUT_DIR [REFERENCE_IMAGE]" >&2; exit 2
fi
baseline="$(cd "$1" && pwd)"; candidate="$(cd "$2" && pwd)"
mkdir -p "$3"; out="$(cd "$3" && pwd)"
if [[ -n "$(ls -A "$out")" ]]; then echo "Output directory must be empty" >&2; exit 2; fi
cd "$candidate"
# Real entry point; failures block the reviewer and publication.
python3 tools/test-review-gate.py >>"$out/tests.log" 2>&1
for test in versioning roads designs infrastructure survival play wear economy progression collision drift salvage salvage-art traffic traffic-art wildlife wildlife-art quay-art night-light atmosphere seasons fire-art fire-response fog-hooks visuals; do
  node "tests/$test.cjs" >>"$out/tests.log" 2>&1
done
AGE=1800 SEEDS=1,3,11,19,25,42 node tools/observe-survival.cjs "$out/survival-playtests.json"
AFTERBLOOM_SECONDS=${AFTERBLOOM_SECONDS:-1800} node tools/capture-review.cjs "$baseline" "$candidate" "$out/matched" matched
AFTERBLOOM_SECONDS=${AFTERBLOOM_SECONDS:-1800} node tools/capture-review.cjs "$baseline" "$candidate" "$out/natural" natural
node tools/capture-drift.cjs "$out/drift-frames"
python3 tools/ollama-budget.py >"$out/balance-start.json"
# Do not purchase credits or proceed on uncertain balances. Preserve at least
# $5 included capacity and limit the batch to two bounded calls.
python3 - "$out/balance-start.json" <<'PY'
import json,sys
if json.load(open(sys.argv[1]))["remaining"]<5: raise SystemExit("Ollama included budget low; review paused")
PY
# Use one labeled evidence sheet rather than seven image blocks. The provider
# reported missing images with the multi-block input; never accept blind scores.
if [[ $# -eq 4 ]]; then
  node tools/contact-sheet.cjs "$out/matched" "$out/forward-sheet.jpg" forward "$4"
  node tools/contact-sheet.cjs "$out/matched" "$out/reverse-sheet.jpg" reverse "$4"
else
  node tools/contact-sheet.cjs "$out/matched" "$out/forward-sheet.jpg" forward
  node tools/contact-sheet.cjs "$out/matched" "$out/reverse-sheet.jpg" reverse
fi
python3 tools/kimi-critic.py --sheet "$out/forward-sheet.jpg" --a "$out/matched/baseline-1200.png" --b "$out/matched/candidate-1200.png" --output "$out/forward.json"
python3 tools/ollama-budget.py >"$out/balance-mid.json"
python3 - "$out/balance-start.json" "$out/balance-mid.json" <<'PY'
import json,sys
a,b=(json.load(open(x))["remaining"] for x in sys.argv[1:])
if a-b>.50 or b<5: raise SystemExit("Included-balance change exceeded $0.50 or balance low; no second call")
PY
python3 tools/kimi-critic.py --sheet "$out/reverse-sheet.jpg" --a "$out/matched/candidate-1200.png" --b "$out/matched/baseline-1200.png" --output "$out/reverse.json"
python3 tools/ollama-budget.py >"$out/balance-end.json"
if [[ -n "${AFTERBLOOM_FOCUS:-}" ]]; then
  # Explicit whitespace-delimited rubric keys; no shell evaluation.
  read -r -a focus <<< "$AFTERBLOOM_FOCUS"
  python3 tools/review-gate.py "$out/forward.json" "$out/reverse.json" --output "$out/review-gate.json" --focus "${focus[@]}"
else
  python3 tools/review-gate.py "$out/forward.json" "$out/reverse.json" --output "$out/review-gate.json"
fi
python3 - "$out/balance-start.json" "$out/balance-end.json" <<'PYTHON'
import json,sys
a,b=(json.load(open(x))["remaining"] for x in sys.argv[1:])
if a-b>.50 or b<5: raise SystemExit("Included-balance change exceeded $0.50 or balance low; pause further calls")
PYTHON
