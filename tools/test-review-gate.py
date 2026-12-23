#!/usr/bin/env python3
"""Regression tests for visual approval advice (not model quality)."""
import json, pathlib, subprocess, sys, tempfile
KEYS="atmosphere industrial_silhouettes material_weathering shore_ocean_plausibility compositional_depth readability_at_phone_zoom terrain_detail salvage_realism".split()
def run(baseline, candidate, *, blockers=None, baseline_blockers=None, regression=None, tie=False, focus=None):
    with tempfile.TemporaryDirectory() as tmp:
        d=pathlib.Path(tmp)
        a=dict.fromkeys(KEYS,baseline)
        b=dict.fromkeys(KEYS,candidate)
        if regression: b.update(regression)
        for name,labels,winner,c in (("f",{"A":a,"B":b},"B","B"),("r",{"A":b,"B":a},"A","A")):
            report={"forbidden":[],"stopReason":"end_turn","review":{"scores":labels,"winner":"TIE" if tie else winner,"blockers":{"A":baseline_blockers or [],"B":baseline_blockers or [],c:blockers or []},"improvements":[]}}
            (d/name).write_text(json.dumps(report))
        subprocess.run([sys.executable,str(pathlib.Path(__file__).with_name("review-gate.py")),str(d/"f"),str(d/"r"),"--output",str(d/"o"),*(["--focus",*focus] if focus else [])],check=True,capture_output=True)
        return json.loads((d/"o").read_text())["status"]
assert run(5,8)=="preferred"
assert run(5,6.9)=="needs_revision"
assert run(7.8,8)=="needs_revision"
issue={"dimension":"compositional_depth","description":"robot visibly intersects a tank"}
assert run(5,9,blockers=[issue])=="needs_revision"
# An existing unrelated defect can be queued rather than falsely claimed fixed.
old={"dimension":"industrial_silhouettes","description":"generic massing"}
assert run(5,8,blockers=[old],baseline_blockers=[old],focus=["shore_ocean_plausibility"])=="preferred"
assert run(5,8,blockers=[old],focus=["shore_ocean_plausibility"])=="requires_independent_comparison"
assert run(7,8,blockers=[old],focus=["shore_ocean_plausibility"])=="needs_revision"
assert run(5,8,blockers=[old],baseline_blockers=[old],focus=["industrial_silhouettes"])=="needs_revision"
assert run(6,8,regression={"readability_at_phone_zoom":5})=="needs_revision"
assert run(5,9,tie=True)=="needs_revision"
print("Ten review-gate cases passed: real improvement, low quality, tiny delta, severe defect, regression, tie.")

# Review transport may restart the same generation mid-JSON, never accept
# multiple contradictory complete answers or fabricate an unfinished value.
import importlib.util
spec=importlib.util.spec_from_file_location("critic",pathlib.Path(__file__).with_name("kimi-critic.py"))
critic=importlib.util.module_from_spec(spec);spec.loader.exec_module(critic)
one='{"scores":{"A":5},"winner":"A"}'
assert critic.decode_review(one)==({"scores":{"A":5},"winner":"A"},False)
assert critic.decode_review('{"scores":{"A":5},"winner":"'+one)==({"scores":{"A":5},"winner":"A"},True)
for malformed in (one+one, '{"scores":{"A":5}', '{"scores":{"A":5} '+one+' trailing'):
    try:
        critic.decode_review(malformed)
    except json.JSONDecodeError:
        pass
    else:
        raise AssertionError("must reject ambiguous or incomplete JSON")
print("Review stream decoder: complete, single restarted answer, and three rejection cases passed.")
