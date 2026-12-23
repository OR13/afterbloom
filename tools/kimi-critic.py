#!/usr/bin/env python3
"""Bounded image-only Afterbloom review via Ollama Kimi K3.1 / OpenCode ACP.

Inputs must be actual local game captures (not mockups) and an optional art
reference supplied by the owner. The reference is never committed. This tool
does not change game files, deploy, or approve changes. A caller must check
available included Ollama credits before using the metered model.
"""
import argparse
import base64
import json
import mimetypes
import pathlib
import queue
import re
import subprocess
import tempfile
import threading
import time

MODEL = "afterbloom-critic/kimi-k3.1-pro:cloud"
CONFIG = {
    "$schema": "https://opencode.ai/config.json",
    "providers": {
        "afterbloom-critic": {
            "name": "Afterbloom Ollama reviewer",
            "package": "@ai-sdk/openai-compatible",
            "settings": {"baseURL": "http://127.0.0.1:11434/v1"},
            "models": {
                "kimi-k3.1-pro:cloud": {
                    "name": "Kimi K3.1 Pro (Ollama Cloud visual review)",
                    "limit": {"context": 32768, "output": 1800},
                    "modalities": {"input": ["text", "image"], "output": ["text"]},
                    "body": {"reasoning_effort": "low"},
                    "variants": [{"id": "low", "body": {"reasoning_effort": "low"}}],
                }
            },
        }
    },
}
RUBRIC = """Judge the actual game captures against the reference as a product
art director, not a sympathetic incremental reviewer. The owner rejected the
previous version: it looked too bright and generic, characters intersected
buildings, the map lacked detail, and the buildings and trash were implausible.
The goal is grim, bleak, cyberpunk industrial pixel art: heavy ruined refinery
masses, localized corrosion, broken concrete, corrugated steel, pipes that join,
grounded scavenged garbage (discarded CRTs, drums, tires, twisted metal), black
stormy water, purposeful localized light. Detailed surfaces should read as
constructed objects, not random speckles; shadows and perspective must agree.
The user specifically rejects the ocean/tile seam: natural rock must physically meet the sea at its toe, new pilings meet the same waterline, foam breaks along the actual shore, not disconnected oval islands or green quadrilaterals. The user also wants credible rough ocean, offshore objects in transit, and
irregular worn paths built from scrap rather than a tidy uniform road grid.
Judge the visible shoreline/water and terrain paths, but actual debris motion
is separately verified by deterministic gameplay tests.
Dark atmosphere must retain legibility and the ability to inspect objects.
Do not mistake a different zoom level for detail or a darker filter for art.
The isometric perspective is intentional. Zoomed views show the same actual
game, not concept art. Assess visible intersection/occlusion in a still only;
do not infer absence of movement bugs or other simulation facts.

Score each label 0–10 (10 = meets the reference-quality target in the game):
atmosphere, industrial_silhouettes, material_weathering, shore_ocean_plausibility,
compositional_depth, readability_at_phone_zoom, terrain_detail, salvage_realism.
Use 5 for generic placeholder art, 7 for credible distinct constructed objects
and surfaces, 9 only for highly convincing reference-quality craftsmanship.
Do not call the candidate better if differences are marginal or if it merely
trades one major defect for another. Identify conspicuous unresolved defects:
visible clipping, generic repetitive blocks, unbelievable debris, sparse
terrain, excessive brightness or unreadability. List specific evidence for
both labels including what can be seen in the overview and close-up.
Return only JSON with keys scores (object keyed by A and optionally B, each
having precisely these eight numeric rubric keys), winner ('A','B' or 'TIE';
A for single image), blockers (object with each label mapped to an array of
specific severe visible defects as objects {"dimension":"one of the eight exact rubric keys","description":"concrete visible defect"}, empty only if none), evidence (short array of
strings), improvements (three or fewer concrete strings). Use the top-level shape {"scores":{"A":{...},"B":{...}},"winner":"B","blockers":{"A":[],"B":[]},"evidence":[],"improvements":[]} for two labels. Fill all eight exact rubric keys per label; never put scores in a list or rename labels. No tools, shell, file reads, web browsing, or edits; use only the images in this exact message."""
def image(path):
    data = pathlib.Path(path).read_bytes()
    if len(data) > 4_000_000:
        raise ValueError("review image exceeds four megabytes; resize a derived copy")
    mime = mimetypes.guess_type(str(path))[0]
    if mime not in ("image/png", "image/jpeg", "image/webp"):
        raise ValueError("expected PNG, JPEG or WebP")
    return {"type": "image", "data": base64.b64encode(data).decode(), "mimeType": mime}

def decode_review(response):
    """ACP may restart a streamed answer; accept only one complete final JSON.
    Never synthesize scores or repair an incomplete final object."""
    try:
        return json.loads(response), False
    except json.JSONDecodeError as error:
        starts=[m.start() for m in re.finditer(r'\{\s*"scores"\s*:',response)]
        complete=[]
        decoder=json.JSONDecoder()
        for start in starts:
            try:
                obj, end=decoder.raw_decode(response[start:])
            except json.JSONDecodeError:
                continue
            complete.append((start,end,obj))
        if len(complete)==1:
            start,end,obj=complete[0]
            if starts and starts[0]==0 and start>0 and not response[start+end:].strip():
                return obj, True
        raise error

class ACP:
    def __init__(self, directory, deadline):
        self.p = subprocess.Popen(["opencode", "acp"], cwd=directory,
            stdin=subprocess.PIPE, stdout=subprocess.PIPE,
            stderr=subprocess.DEVNULL, text=True, bufsize=1)
        self.lines = queue.Queue()
        self.deadline = time.monotonic() + deadline
        self.counter = 0
        self.chunks = []
        self.forbidden = []
        def reader():
            try:
                for line in self.p.stdout:
                    self.lines.put(line)
            finally:
                self.lines.put(None)
        threading.Thread(target=reader, daemon=True).start()
    def send(self, obj):
        self.p.stdin.write(json.dumps(obj, separators=(",",":")) + "\n")
        self.p.stdin.flush()
    def call(self, method, params):
        self.counter += 1
        i = self.counter
        self.send({"jsonrpc":"2.0","id":i,"method":method,"params":params})
        while True:
            remaining = self.deadline - time.monotonic()
            if remaining <= 0: raise TimeoutError("ACP deadline")
            try: line = self.lines.get(timeout=remaining)
            except queue.Empty: raise TimeoutError("ACP deadline")
            if line is None: raise RuntimeError("ACP exited before response")
            obj = json.loads(line)
            if obj.get("id") == i and not obj.get("method"):
                if "error" in obj: raise RuntimeError(f"{method}: {obj['error']}")
                return obj.get("result", {})
            if obj.get("method") == "session/update":
                upd = obj.get("params",{}).get("update",{})
                kind = upd.get("sessionUpdate")
                if kind == "agent_message_chunk":
                    content = upd.get("content",{})
                    if content.get("type") == "text": self.chunks.append(content.get("text",""))
                if kind == "tool_call":
                    self.forbidden.append("tool_call")
            elif obj.get("method") and "id" in obj:
                self.forbidden.append(obj["method"])
                if obj["method"] == "session/request_permission":
                    self.send({"jsonrpc":"2.0","id":obj["id"],"result":{"outcome":{"outcome":"cancelled"}}})
                else:
                    self.send({"jsonrpc":"2.0","id":obj["id"],"error":{"code":-32601,"message":"Image-only review; no tools allowed"}})
    def close(self):
        self.p.terminate()
        try:self.p.wait(timeout=3)
        except subprocess.TimeoutExpired:self.p.kill();self.p.wait()

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--reference",type=pathlib.Path)
    parser.add_argument("--a",required=True,type=pathlib.Path)
    parser.add_argument("--b",type=pathlib.Path)
    parser.add_argument("--a-phone",type=pathlib.Path)
    parser.add_argument("--b-phone",type=pathlib.Path)
    parser.add_argument("--a-detail",type=pathlib.Path)
    parser.add_argument("--b-detail",type=pathlib.Path)
    parser.add_argument("--sheet",type=pathlib.Path,help="Single labeled composite containing reference and actual game captures")
    parser.add_argument("--output",required=True,type=pathlib.Path)
    parser.add_argument("--timeout",type=int,default=150)
    a=parser.parse_args()
    with tempfile.TemporaryDirectory(prefix="afterbloom-kimi-") as temp:
        pathlib.Path(temp,"opencode.jsonc").write_text(json.dumps(CONFIG))
        wire=ACP(temp,a.timeout)
        try:
            cap=wire.call("initialize",{"protocolVersion":1,"clientCapabilities":{},"clientInfo":{"name":"afterbloom-critic","version":"1"}})
            if not cap.get("agentCapabilities",{}).get("promptCapabilities",{}).get("image"):
                raise RuntimeError("ACP harness does not advertise images")
            session=wire.call("session/new",{"cwd":temp,"mcpServers":[]})
            sid=session["sessionId"]
            for key,wanted in (("model",MODEL),("effort","low"),("mode","plan")):
                opts=session["configOptions"]
                option=next((o for o in opts if o["id"]==key),None)
                if not option:
                    if key=="effort": continue
                    raise RuntimeError(f"required ACP {key} missing")
                if option["currentValue"] != wanted:
                    if wanted not in [v["value"] for v in option["options"]]:
                        if key=="effort": continue
                        raise RuntimeError(f"required ACP {key} not offered")
                    session=wire.call("session/set_config_option",{"sessionId":sid,"configId":key,"value":wanted})
                    if next(o for o in session["configOptions"] if o["id"]==key)["currentValue"]!=wanted:
                        raise RuntimeError(f"ACP failed to set {key}")
            prompt=[{"type":"text","text":RUBRIC}]
            if a.sheet:
                prompt += [{"type":"text","text":"One contact sheet follows. If present, the top panel is the owner art reference (not a game capture). The game evidence: column A and column B, each overview, zoomed inspection and phone screenshot. Read the labels embedded in this image. If you cannot see it, return {\"error\":\"image unavailable\"}; never invent scores."},image(a.sheet)]
            else:
                if a.reference:
                    prompt += [{"type":"text","text":"Visual style reference (not a game capture):"},image(a.reference)]
                prompt += [{"type":"text","text":"Game screenshot A:"},image(a.a)]
                if a.a_phone: prompt += [{"type":"text","text":"Same A game scene at phone viewport:"},image(a.a_phone)]
                if a.a_detail: prompt += [{"type":"text","text":"Actual A zoomed inspection view:"},image(a.a_detail)]
                if a.b: prompt += [{"type":"text","text":"Game screenshot B:"},image(a.b)]
                if a.b_phone: prompt += [{"type":"text","text":"Same B game scene at phone viewport:"},image(a.b_phone)]
                if a.b_detail: prompt += [{"type":"text","text":"Actual B zoomed inspection view:"},image(a.b_detail)]
            result=wire.call("session/prompt",{"sessionId":sid,"prompt":prompt})
            response="".join(wire.chunks).strip()
            record={"model":MODEL,"session":sid,"stopReason":result.get("stopReason"),"forbidden":wire.forbidden}
            if wire.forbidden: raise RuntimeError("Review attempted a tool; not accepted")
            if response.startswith("```"):
                response=response.split("\n",1)[1].rsplit("```",1)[0].strip()
            # Preserve the actual local response even if schema validation fails.
            # It contains only reviewer output, not reference bytes or credentials.
            failure=a.output.with_suffix(".unvalidated.json")
            failure.write_text(json.dumps({**record,"response":response},indent=2)+"\n")
            record["review"],record["stream_restarted"]=decode_review(response)
            review=record["review"]
            labels=["A","B"] if a.b else ["A"]
            keys={"atmosphere","industrial_silhouettes","material_weathering","shore_ocean_plausibility","compositional_depth","readability_at_phone_zoom","terrain_detail","salvage_realism"}
            if "error" in review: raise ValueError(f"Reviewer could not inspect evidence: {review['error']}")
            if review.get("winner") not in (*labels,"TIE") or not all(k in review.get("scores",{}) for k in labels):
                raise ValueError("review response missing expected scores/winner")
            for k in labels:
                scores=review["scores"][k]
                vals=list(scores.values())
                normalized={name.lower().replace(" ","_").replace("/","_") for name in scores}
                if normalized!=keys or len(vals)!=8 or not all(isinstance(v,(float,int)) and 0<=v<=10 for v in vals):
                    raise ValueError("invalid rubric values")
            blockers=review.get("blockers")
            if not isinstance(blockers,dict) or set(blockers)!=set(labels) or any(not isinstance(v,list) or not all(isinstance(x,dict) and set(x)=={"dimension","description"} and x["dimension"] in keys and isinstance(x["description"],str) for x in v) for v in blockers.values()):
                raise ValueError("review must identify severe defects per label")
            if result.get("stopReason")!="end_turn":
                raise ValueError("review did not finish normally")
            a.output.write_text(json.dumps(record,indent=2)+"\n")
            if not record["stream_restarted"]:
                failure.unlink()
            print(json.dumps(record,indent=2))
        finally:wire.close()
if __name__=="__main__":main()
