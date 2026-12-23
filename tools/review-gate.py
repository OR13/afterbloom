#!/usr/bin/env python3
"""Conservative evidence gate: relative improvement isn't quality approval."""
import argparse, json, pathlib

p=argparse.ArgumentParser()
p.add_argument("forward",type=pathlib.Path)
p.add_argument("reverse",type=pathlib.Path)
p.add_argument("--output",required=True,type=pathlib.Path)
p.add_argument("--focus",nargs="+",default=["atmosphere","industrial_silhouettes","material_weathering","terrain_detail","salvage_realism"])
args=p.parse_args()
normalize=lambda s:s.lower().replace(" ","_").replace("/","_")
def get_review(path):
    r=json.loads(path.read_text())
    if r.get("forbidden") or r.get("stopReason")!="end_turn": raise ValueError("Invalid review")
    return r["review"]
f,r=map(get_review,(args.forward,args.reverse))
winners=[f["winner"],r["winner"]]
metrics=[]
reasons=[]
for label,review,base,candidate in (("forward",f,"A","B"),("reverse",r,"B","A")):
    a,b=({normalize(k):v for k,v in review["scores"][x].items()} for x in (base,candidate))
    if a.keys()!=b.keys() or len(a)!=8 or not all(k in a for k in args.focus): raise ValueError("Invalid rubric")
    changes={k:round(b[k]-a[k],2) for k in a}
    mean=sum(changes.values())/len(changes)
    defects=review["blockers"][candidate]
    if defects: reasons.append(f"{label}: severe visible defects: {defects}")
    if mean<.75: reasons.append(f"{label}: average improvement below 0.75")
    for k in args.focus:
        if b[k]<7 or changes[k]<.5: reasons.append(f"{label}: {k} did not reach credible level and improve by 0.5")
    for k in a:
        if changes[k]<-0.5: reasons.append(f"{label}: material regression in {k}")
    metrics.append({"order":label,"candidate_mean_delta":mean,"candidate_scores":b,"deltas":changes})
if winners!=["B","A"]: reasons.append("Candidate did not win both order-swapped reviews")
result={"status":"preferred" if not reasons else "needs_revision","ordered_winners":winners,
        "focus":args.focus,"metrics":metrics,"reasons":reasons,"feedback":[*f["improvements"],*r["improvements"]]}
args.output.write_text(json.dumps(result,indent=2)+"\n")
print(json.dumps(result,indent=2))
