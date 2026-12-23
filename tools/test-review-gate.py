#!/usr/bin/env python3
"""Regression tests for visual approval advice (not model quality)."""
import json, pathlib, subprocess, sys, tempfile
KEYS="atmosphere industrial_silhouettes material_weathering shore_ocean_plausibility compositional_depth readability_at_phone_zoom terrain_detail salvage_realism".split()
def run(baseline, candidate, *, blockers=None, regression=None, tie=False):
    with tempfile.TemporaryDirectory() as tmp:
        d=pathlib.Path(tmp)
        a=dict.fromkeys(KEYS,baseline)
        b=dict.fromkeys(KEYS,candidate)
        if regression: b.update(regression)
        for name,labels,winner,c in (("f",{"A":a,"B":b},"B","B"),("r",{"A":b,"B":a},"A","A")):
            report={"forbidden":[],"stopReason":"end_turn","review":{"scores":labels,"winner":"TIE" if tie else winner,"blockers":{"A":[],"B":[],c:blockers or []},"improvements":[]}}
            (d/name).write_text(json.dumps(report))
        subprocess.run([sys.executable,str(pathlib.Path(__file__).with_name("review-gate.py")),str(d/"f"),str(d/"r"),"--output",str(d/"o")],check=True,capture_output=True)
        return json.loads((d/"o").read_text())["status"]
assert run(5,8)=="preferred"
assert run(5,6.9)=="needs_revision"
assert run(7.8,8)=="needs_revision"
assert run(5,9,blockers=["robot visibly intersects a tank"])=="needs_revision"
assert run(6,8,regression={"readability_at_phone_zoom":5})=="needs_revision"
assert run(5,9,tie=True)=="needs_revision"
print("Six review-gate cases passed: real improvement, low quality, tiny delta, severe defect, regression, tie.")
