#!/usr/bin/env python3
"""Read the configured Ollama included-credit balance through Ahu (no inference)."""
import json, subprocess, threading, queue, time
p=subprocess.Popen(["ahu-mcp"],stdin=subprocess.PIPE,stdout=subprocess.PIPE,stderr=subprocess.DEVNULL,text=True)
lines=queue.Queue()
def reader():
    try:
        for line in p.stdout:lines.put(line)
    finally:lines.put(None)
threading.Thread(target=reader,daemon=True).start()
deadline=time.monotonic()+22
def call(i,method,params):
    p.stdin.write(json.dumps(dict(jsonrpc="2.0",id=i,method=method,params=params))+"\n")
    p.stdin.flush()
    while True:
        line=lines.get(timeout=max(.1,deadline-time.monotonic()))
        if line is None:raise RuntimeError("Ahu MCP exited")
        r=json.loads(line)
        if r.get("id")==i:
            if "error" in r:raise RuntimeError(method+" failed")
            return r.get("result",{})
try:
    call(1,"initialize",{"protocolVersion":"2025-03-26","capabilities":{},"clientInfo":{"name":"afterbloom-budget","version":"1"}})
    p.stdin.write(json.dumps({"jsonrpc":"2.0","method":"notifications/initialized","params":{}})+"\n");p.stdin.flush()
    report=call(2,"tools/call",{"name":"ahu_budget","arguments":{}}).get("structuredContent",{})
    provider=next((x for x in report.get("providers",[]) if x.get("provider")=="ollama_cloud"),None)
    if not provider or provider.get("status")!="observed":raise RuntimeError("Ollama capacity not confirmed")
    monthly=provider.get("monthly",{})
    if monthly.get("kind")!="included_credits" or monthly.get("status")!="observed":raise RuntimeError("included credit balance unknown")
    print(json.dumps({"remaining":monthly["remaining"],"allowance":monthly["allowance"],"period":monthly["period"]}))
finally:
    p.terminate()
    try:p.wait(timeout=3)
    except subprocess.TimeoutExpired:p.kill();p.wait()
