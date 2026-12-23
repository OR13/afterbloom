#!/usr/bin/env python3
"""Combine order-swapped visual critiques; a reviewer is advice, never approval."""
import argparse, json, pathlib
p=argparse.ArgumentParser()
p.add_argument("forward",type=pathlib.Path)
p.add_argument("reverse",type=pathlib.Path)
p.add_argument("--output",required=True,type=pathlib.Path)
args=p.parse_args()
f=json.loads(args.forward.read_text())["review"]
r=json.loads(args.reverse.read_text())["review"]
# Forward A=baseline B=candidate; reverse A=candidate B=baseline.
winners=[f["winner"],r["winner"]]
score=lambda review,label:sum(review["scores"][label].values())/6
deltas=[score(f,"B")-score(f,"A"),score(r,"A")-score(r,"B")]
status="preferred" if winners==["B","A"] and min(deltas)>0 else "needs_revision"
result={"status":status,"ordered_winners":winners,"candidate_score_deltas":deltas,"feedback":[*f["improvements"],*r["improvements"]]}
args.output.write_text(json.dumps(result,indent=2)+"\n")
print(json.dumps(result,indent=2))
