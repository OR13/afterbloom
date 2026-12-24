// Verify the real versioned site, query/hash preservation and same-origin
// browser save continuity. Default to a disposable local HTTP server;
// alternatively pass the actual published landing URL.
const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const http = require("node:http");
const fs = require("node:fs/promises");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
(async () => {
  let server;
  let landing=process.argv[2];
  const root=process.cwd();
  const types={".html":"text/html",".js":"text/javascript",".png":"image/png"};
  if (!landing) {
    server=http.createServer(async(req,res)=>{
      try{
        const url=new URL(req.url,"http://localhost");
        let file=path.resolve(root,"."+url.pathname);
        if(file!==root&&!file.startsWith(root+path.sep))throw Error("bad path");
        if((await fs.stat(file)).isDirectory())file=path.join(file,"index.html");
        const bytes=await fs.readFile(file);
        res.setHeader("Content-Type",types[path.extname(file)]||"application/octet-stream");
        res.end(bytes);
      }catch{res.statusCode=404;res.end("Not found")}
    });
    await new Promise((done)=>server.listen(0,"127.0.0.1",done));
    landing="http://127.0.0.1:"+server.address().port+"/";
  }
  const browser=await chromium.launch({channel:"chrome"});
  try{
    for (const width of [1200,390]){
      const page=await browser.newPage({viewport:{width,height:844}});
      const errors=[],failures=[];
      page.on("pageerror",e=>errors.push(e.message));
      page.on("response",r=>{if(r.status()>=400)failures.push([r.status(),r.url()])});
      await page.addInitScript(()=>window.requestAnimationFrame=()=>0);
      const version=new URL("v0/",landing);
      await page.goto(version.href);
      await page.waitForFunction(()=>S?.art&&w);
      const saved=await page.evaluate(()=>{
        start(19);for(let i=0;i<400;i++)update(.025);save();
        return JSON.parse(localStorage.getItem("afterbloom-waste-1"));
      });
      const rootQuery=new URL(landing);
      rootQuery.searchParams.set("from","version-test");
      rootQuery.hash="resume";
      await page.goto(rootQuery.href);
      await page.waitForFunction(()=>S?.art&&w);
      const address=new URL(page.url());
      assert.equal(address.pathname,version.pathname);
      assert.equal(address.searchParams.get("from"),"version-test");
      assert.equal(address.hash,"#resume");
      const seen=await page.evaluate(()=>({
        art:S.art, age:S.age, land:S.land, bots:S.bots, stock:S.stock,
        spriteLoaded:salvageKitEnabled&&industrialKitEnabled
      }));
      for(const field of ["art","age","land","bots","stock"])
        assert.deepEqual(seen[field],saved[field],field+" saved exactly");
      assert.ok(seen.spriteLoaded,"versioned sprite assets loaded");
      assert.deepEqual(errors,[]);
      assert.deepEqual(failures,[]);
      console.log("PASS",width,address.pathname,"same-origin save/query/hash/assets");
      await page.close();
    }
    const disabled=await browser.newPage({javaScriptEnabled:false});
    await disabled.goto(landing);
    await disabled.waitForURL(new URL("v0/",landing).href,{timeout:10000});
    console.log("PASS no-script redirect");
    await disabled.close();
    if (server){
      const local=await browser.newPage();
      await local.addInitScript(()=>window.requestAnimationFrame=()=>0);
      await local.goto(pathToFileURL(path.join(root,"index.html")).href);
      await local.waitForFunction(()=>S?.art&&w);
      assert.ok(local.url().endsWith("/v0/") || local.url().endsWith("/v0/index.html"));
      await local.close();
      console.log("PASS local file launcher");
    }
  }finally{await browser.close();if(server)server.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
