#!/usr/bin/env python3
"""Conservative evidence gate: relative improvement isn't quality approval."""
import argparse, json, pathlib

p=argparse.ArgumentParser()
p.add_argument("forward",type=pathlib.Path)
p.add_argument("reverse",type=pathlib.Path)
p.add_argument("--output",required=True,type=pathlib.Path)
p.add_argument("--focus",nargs="+",default=["atmosphere","industrial_silhouettes","material_weathering","terrain_detail","salvage_realism","shore_ocean_plausibility"])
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
remaining=[]
unconfirmed=[]
for label,review,base,candidate in (("forward",f,"A","B"),("reverse",r,"B","A")):
    a,b=({normalize(k):v for k,v in review["scores"][x].items()} for x in (base,candidate))
    if a.keys()!=b.keys() or len(a)!=8 or not all(k in a for k in args.focus): raise ValueError("Invalid rubric")
    changes={k:round(b[k]-a[k],2) for k in a}
    mean=sum(changes.values())/len(changes)
    def defects(x):
        items=review["blockers"][x]
        if not all(isinstance(item,dict) and item.get("dimension") in a and isinstance(item.get("description"),str) for item in items):
            raise ValueError("Review blockers must be categorized")
        return items
    old,new=defects(base),defects(candidate)
    old_dims={x["dimension"] for x in old}
    for item in new:
        dim=item["dimension"]
        # Existing problems outside the explicitly chosen focus can remain
        # queued for subsequent work. No new severe defect or target-area
        # blocker is allowed; a mere preference is insufficient.
        if dim in args.focus or dim=="compositional_depth":
            reasons.append(f"{label}: severe target defect: {item}")
        elif dim in old_dims:
            remaining.append({"order":label,**item})
        elif a[dim]<7 and changes[dim]>=0:
            # An omitted baseline blocker is not evidence that a defect was
            # introduced. It must be manually checked against the actual
            # before image and previous owner reports; not auto-approved.
            unconfirmed.append({"order":label,**item})
        else:
            reasons.append(f"{label}: potential new severe defect: {item}")
    if mean<.75: reasons.append(f"{label}: average improvement below 0.75")
    for k in args.focus:
        if b[k]<7 or changes[k]<.5: reasons.append(f"{label}: {k} did not reach credible level and improve by 0.5")
    for k in a:
        if changes[k]<-0.5: reasons.append(f"{label}: material regression in {k}")
    metrics.append({"order":label,"candidate_mean_delta":mean,"candidate_scores":b,"deltas":changes})
if winners!=["B","A"]: reasons.append("Candidate did not win both order-swapped reviews")
result={"status":"needs_revision" if reasons else "requires_independent_comparison" if unconfirmed else "preferred","ordered_winners":winners,
        "focus":args.focus,"metrics":metrics,"reasons":reasons,"remaining_nonfocus_blockers":remaining,"nonfocus_blockers_requiring_comparison":unconfirmed,"feedback":[*f["improvements"],*r["improvements"]]}
args.output.write_text(json.dumps(result,indent=2)+"\n")
print(json.dumps(result,indent=2))
