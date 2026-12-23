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
RUBRIC = """Evaluate the visual evidence, not promises or filenames. The goal is a
grim, dystopian industrial pixel-art scavenging game: derelict asymmetric
refineries, soot, weathered concrete and rusty machinery, washed-up waste,
contaminated ocean, sparse practical light, and credible shore waves. Prioritize
intentional coherent pixel art, not uniform darkness, noisy speckles, clean
repeat boxes or random cyberpunk decorations. Tall machinery, visible robot
work, correctly ordered layers and objects grounded at the shoreline matter.
The game uses isometric perspective: do not penalize it for not matching the
reference's camera angle. Distinguish art problems from simulation differences;
do not invent animation or gameplay facts from a still image.
Score 0–10 (higher better) on atmosphere, industrial silhouettes, material
weathering, shore/ocean plausibility, compositional depth, and readability at
phone zoom. Give at most three actionable changes tied to visible evidence.
Return only JSON with keys scores (object keyed by A and optionally B, each
having these six numeric rubric keys), winner ('A','B' or 'TIE'; A for a single
image), evidence (short array of strings), improvements (three or fewer concrete
strings). Reject a candidate if it introduced serious occlusion or visual
clutter, even if some rubric scores improved. No tools, shell, file reads,
web browsing, or edits; use only the images in this exact message."""
def image(path):
    data = pathlib.Path(path).read_bytes()
    if len(data) > 4_000_000:
        raise ValueError("review image exceeds four megabytes; resize a derived copy")
    mime = mimetypes.guess_type(str(path))[0]
    if mime not in ("image/png", "image/jpeg", "image/webp"):
        raise ValueError("expected PNG, JPEG or WebP")
    return {"type": "image", "data": base64.b64encode(data).decode(), "mimeType": mime}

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
            if a.reference:
                prompt += [{"type":"text","text":"Visual style reference (not a game capture):"},image(a.reference)]
            prompt += [{"type":"text","text":"Game screenshot A:"},image(a.a)]
            if a.a_phone: prompt += [{"type":"text","text":"Same A game scene at phone viewport:"},image(a.a_phone)]
            if a.b: prompt += [{"type":"text","text":"Game screenshot B:"},image(a.b)]
            if a.b_phone: prompt += [{"type":"text","text":"Same B game scene at phone viewport:"},image(a.b_phone)]
            result=wire.call("session/prompt",{"sessionId":sid,"prompt":prompt})
            response="".join(wire.chunks).strip()
            record={"model":MODEL,"session":sid,"stopReason":result.get("stopReason"),"forbidden":wire.forbidden}
            if wire.forbidden: raise RuntimeError("Review attempted a tool; not accepted")
            if response.startswith("```"):
                response=response.split("\n",1)[1].rsplit("```",1)[0].strip()
            record["review"]=json.loads(response)
            review=record["review"]
            labels=["A","B"] if a.b else ["A"]
            keys={"atmosphere","industrial_silhouettes","material_weathering","shore_ocean_plausibility","compositional_depth","readability_at_phone_zoom"}
            if review.get("winner") not in (*labels,"TIE") or not all(k in review.get("scores",{}) for k in labels):
                raise ValueError("review response missing expected scores/winner")
            for k in labels:
                scores=review["scores"][k]
                vals=list(scores.values())
                normalized={name.lower().replace(" ","_").replace("/","_") for name in scores}
                if normalized!=keys or len(vals)!=6 or not all(isinstance(v,(float,int)) and 0<=v<=10 for v in vals):
                    raise ValueError("invalid rubric values")
            a.output.write_text(json.dumps(record,indent=2)+"\n")
            print(json.dumps(record,indent=2))
        finally:wire.close()
if __name__=="__main__":main()
